import { describe, expect, it } from "vitest";
import { can, assertCan, ForbiddenError } from "@/lib/auth/rbac";
import { decryptToken, encryptToken } from "@/lib/security/crypto";
import { decodeCursor, encodeCursor } from "@/lib/security/cursor";
import { signPayload, verifySignature, WEBHOOK_TOLERANCE_SECONDS } from "@/lib/security/hmac";
import { memoryLimit } from "@/lib/security/ratelimit";
import { screenText } from "@/lib/security/safety";
import { signWebhookJwt, verifyWebhookJwt, WEBHOOK_JWT_MAX_AGE_SECONDS } from "@/lib/security/webhook-jwt";

describe("firma de webhooks (HMAC)", () => {
  const secret = "s3cr3t";
  const body = JSON.stringify({ id: "evt_1", type: "CONTENT_APPROVED" });

  it("acepta una firma válida y reciente", () => {
    expect(verifySignature(body, signPayload(body, secret), secret)).toEqual({ ok: true });
  });
  it("rechaza un cuerpo manipulado", () => {
    expect(verifySignature(body + " ", signPayload(body, secret), secret)).toEqual({ ok: false, reason: "mismatch" });
  });
  it("rechaza otro secreto", () => {
    expect(verifySignature(body, signPayload(body, "otro"), secret)).toEqual({ ok: false, reason: "mismatch" });
  });
  it("rechaza repeticiones fuera de la ventana (anti-replay)", () => {
    const old = Math.floor(Date.now() / 1000) - WEBHOOK_TOLERANCE_SECONDS - 5;
    expect(verifySignature(body, signPayload(body, secret, old), secret)).toEqual({ ok: false, reason: "expired" });
  });
  it("rechaza cabeceras ausentes o mal formadas", () => {
    expect(verifySignature(body, null, secret).ok).toBe(false);
    expect(verifySignature(body, "t=abc,v1=zz", secret)).toEqual({ ok: false, reason: "malformed" });
  });
});

describe("autenticación de webhooks con JWT", () => {
  const secret = "un-secreto-de-prueba-de-32-bytes!!";
  const body = JSON.stringify({ id: "evt-1", type: "CONTENT_APPROVED", version: 1, payload: { postId: "p1" } });

  it("acepta un token recién firmado y devuelve el id del evento", async () => {
    expect(await verifyWebhookJwt(await signWebhookJwt(body, secret, "evt-1"), body, secret)).toEqual({ ok: true, jti: "evt-1" });
  });
  it("rechaza un cuerpo distinto al firmado", async () => {
    const token = await signWebhookJwt(body, secret, "evt-1");
    expect(await verifyWebhookJwt(token, body.replace("p1", "p2"), secret)).toEqual({ ok: false, reason: "mismatch" });
  });
  it("rechaza otro secreto", async () => {
    expect(await verifyWebhookJwt(await signWebhookJwt(body, "otro-secreto-de-prueba-de-32-bytes", "evt-1"), body, secret)).toEqual({ ok: false, reason: "mismatch" });
  });
  it("rechaza un token viejo aunque la firma sea buena", async () => {
    const token = await signWebhookJwt(body, secret, "evt-1");
    const later = new Date(Date.now() + (WEBHOOK_JWT_MAX_AGE_SECONDS + 120) * 1000);
    expect((await verifyWebhookJwt(token, body, secret, later)).ok).toBe(false);
  });
  it("rechaza un token sin huella del cuerpo, sin algoritmo o vacío", async () => {
    const { SignJWT } = await import("jose");
    const bare = await new SignJWT({}).setProtectedHeader({ alg: "HS256" }).setIssuedAt().sign(new TextEncoder().encode(secret));
    expect((await verifyWebhookJwt(bare, body, secret)).ok).toBe(false);
    const none = `${Buffer.from('{"alg":"none"}').toString("base64url")}.${Buffer.from('{"bsha":"x"}').toString("base64url")}.`;
    expect((await verifyWebhookJwt(none, body, secret)).ok).toBe(false);
    expect((await verifyWebhookJwt("", body, secret)).ok).toBe(false);
  });
});

describe("cifrado de tokens OAuth", () => {
  it("cifra y descifra", () => {
    const blob = encryptToken("ya29.token", "clave");
    expect(blob).not.toContain("ya29");
    expect(decryptToken(blob, "clave")).toBe("ya29.token");
  });
  it("no descifra con otra clave ni si se altera", () => {
    const blob = encryptToken("x", "clave");
    expect(() => decryptToken(blob, "otra")).toThrow();
    const parts = blob.split(".");
    parts[3] = Buffer.from("alterado").toString("base64url");
    expect(() => decryptToken(parts.join("."), "clave")).toThrow();
  });
  it("usa un IV distinto en cada cifrado", () => {
    expect(encryptToken("x", "k")).not.toBe(encryptToken("x", "k"));
  });
});

describe("cursor de paginación", () => {
  it("ida y vuelta", () => {
    const c = { t: "2026-12-05T10:00:00.000000Z", id: "00000000-0000-4000-8000-000000002001" };
    expect(decodeCursor(encodeCursor(c))).toEqual(c);
  });
  it("descarta cursores manipulados", () => {
    expect(decodeCursor("no-es-base64-json")).toBeNull();
    expect(decodeCursor(Buffer.from(JSON.stringify({ t: "x", id: "1; DROP TABLE posts" })).toString("base64url"))).toBeNull();
    expect(decodeCursor(null)).toBeNull();
  });
});

describe("RBAC", () => {
  it("separa los tres perfiles", () => {
    expect(can("member", "contact.request")).toBe(true);
    expect(can("professional", "contact.request")).toBe(false);
    expect(can("professional", "studio.view")).toBe(true);
    expect(can("member", "studio.view")).toBe(false);
    expect(can("member", "post.create")).toBe(false);
    expect(can("professional", "moderation.act")).toBe(false);
    expect(can("admin", "moderation.act")).toBe(true);
    expect(can(null, "post.react")).toBe(false);
  });
  it("assertCan lanza ForbiddenError", () => {
    expect(() => assertCan("member", "admin.view")).toThrow(ForbiddenError);
  });
});

describe("límite de frecuencia en memoria", () => {
  it("corta al superar el límite y se reinicia al vencer la ventana", () => {
    const key = `t:${Math.random()}`;
    const t0 = 1_000_000;
    expect(memoryLimit(key, 2, 10, t0).allowed).toBe(true);
    expect(memoryLimit(key, 2, 10, t0 + 1).allowed).toBe(true);
    expect(memoryLimit(key, 2, 10, t0 + 2).allowed).toBe(false);
    expect(memoryLimit(key, 2, 10, t0 + 10_001).allowed).toBe(true);
  });
});

describe("filtro de tolerancia cero", () => {
  it("no bloquea texto adulto corriente", () => {
    for (const ok of ["Seda roja, luz baja. Esta noche atiendo hasta las 2.", "Tengo 8 años de experiencia como acompañante", "Se trata de una cena elegante", "Mujer de 28 años en Madrid", "al menor precio", "¡Qué chulo el vestido!"]) {
      expect(screenText(ok), ok).toEqual({ allowed: true });
    }
  });
  it("bloquea referencias a menores", () => {
    for (const bad of ["parece una colegiala", "chica de 16 años", "tiene 17 años", "teen recién llegada", "fotos de una menor", "barely legal"]) {
      expect(screenText(bad), bad).toEqual({ allowed: false, reason: "minor" });
    }
  });
  it("bloquea coacción y contenido no consentido", () => {
    expect(screenText("la traen obligada a trabajar")).toEqual({ allowed: false, reason: "coercion" });
    expect(screenText("su proxeneta decide")).toEqual({ allowed: false, reason: "coercion" });
    expect(screenText("grabada con cámara oculta")).toEqual({ allowed: false, reason: "non_consensual" });
    expect(screenText("vídeo sin su consentimiento")).toEqual({ allowed: false, reason: "non_consensual" });
  });
});

describe("acceso con Google", () => {
  it("queda apagado en simulación aunque existan las claves: en la demo no entra ninguna cuenta real", async () => {
    const before = { id: process.env.GOOGLE_CLIENT_ID, secret: process.env.GOOGLE_CLIENT_SECRET, db: process.env.DATABASE_URL };
    process.env.GOOGLE_CLIENT_ID = "cliente-de-prueba.apps.googleusercontent.com";
    process.env.GOOGLE_CLIENT_SECRET = "valor-de-prueba";
    delete process.env.DATABASE_URL;
    const { vi } = await import("vitest");
    vi.resetModules();
    try {
      const { isSimulation } = await import("@/lib/env");
      const { googleConfigured } = await import("@/lib/auth/google");
      expect(isSimulation).toBe(true);
      expect(googleConfigured()).toBe(false);
    } finally {
      for (const [key, value] of [["GOOGLE_CLIENT_ID", before.id], ["GOOGLE_CLIENT_SECRET", before.secret], ["DATABASE_URL", before.db]] as const) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
      vi.resetModules();
    }
  });
});
