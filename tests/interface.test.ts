import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import nextConfig from "../next.config";
import { Fold, ShineTitle, shineClass, toneForRole } from "@/components/diamond";
import { AffinityList, chosenTitle, Constellation, countChosen, gemState, ownGemState } from "@/components/experiences/constellation";
import { SecurityNotice } from "@/components/shell/security-notice";
import { EXPERIENCES, UNIVERSE_META, UNIVERSE_ORDER } from "@/lib/experiences/catalog";
import { screenText } from "@/lib/security/safety";

const count = (html: string, needle: string) => html.split(needle).length - 1;

describe("nombres nuevos de las 33 experiencias", () => {
  it("son 33 títulos distintos y los identificadores no han cambiado", () => {
    expect(new Set(EXPERIENCES.map((x) => x.name)).size).toBe(33);
    expect(EXPERIENCES.map((x) => x.id)).toEqual([
      "primer-cafe", "convivium", "termas", "saturnalia", "mascaras", "ars-amatoria", "floralia", "villa",
      "uncion", "canto-arpa", "danza-hathor", "leche-miel", "espejo", "pintura-piel", "poemas-nilo", "fiesta-embriaguez", "loto-azul",
      "siete-puertas", "matrimonio-sagrado", "senora-batalla", "lazos", "tablilla", "disciplina", "adorno", "jardines", "arcilla",
      "simposio", "hetaira", "safo", "tres-gracias", "tiaso", "palestra", "cenidor",
    ]);
  });

  it("cada identificador lleva el título acordado", () => {
    const name = (id: string) => EXPERIENCES.find((x) => x.id === id)?.name;
    expect(name("primer-cafe")).toBe("Café con Chispa");
    expect(name("convivium")).toBe("Cena sin Reloj");
    expect(name("siete-puertas")).toBe("Siete Prendas, Siete Deseos");
    expect(name("hetaira")).toBe("Tu +1 de Gala");
    expect(name("cenidor")).toBe("Novia por una Tarde");
  });

  it("el término antiguo ya no es el título: queda solo como origen en la raíz histórica", () => {
    const old = [
      "El Primer Café", "Convivium", "Termas", "Saturnalia", "Máscaras", "Ars Amatoria", "Floralia", "La Villa",
      "La Unción", "El Canto del Arpa", "Danza de Hathor", "Leche y Miel", "El Espejo", "Pintura sobre Piel", "Poemas del Nilo", "Fiesta de la Embriaguez", "Loto Azul",
      "Las Siete Puertas", "Matrimonio Sagrado", "Señora de la Batalla", "Lazos de Lapislázuli", "La Tablilla", "Disciplina de Ishtar", "El Adorno", "Jardines Colgantes", "Arcilla",
      "Simposio", "Hetaira", "Safo", "Las Tres Gracias", "Tíaso", "Palestra", "El Ceñidor de Afrodita",
    ];
    expect(old).toHaveLength(33);
    const names = EXPERIENCES.map((x) => x.name);
    for (const o of old) expect(names).not.toContain(o);
    expect(EXPERIENCES.find((x) => x.id === "convivium")!.root).toContain("convivium");
  });
});

describe("Las Diosas: textos de cada espacio", () => {
  it("las cuatro tienen historia, hechos, leyenda y gancho, y todo pasa el filtro", () => {
    expect(UNIVERSE_ORDER).toEqual(["venus", "hathor", "ishtar", "aphrodite"]);
    for (const u of UNIVERSE_ORDER) {
      const m = UNIVERSE_META[u];
      for (const text of [m.epithet, m.mood, m.tale, m.documented, m.legend, m.hook]) {
        expect(text.length, `${u}: texto vacío`).toBeGreaterThan(10);
        expect(screenText(text), `${u}: «${text.slice(0, 50)}»`).toEqual({ allowed: true });
      }
    }
  });

  it("la leyenda se dice como leyenda y lo documentado no se presenta como rumor", () => {
    for (const u of UNIVERSE_ORDER) {
      const m = UNIVERSE_META[u];
      expect(m.legend, `${u}: leyenda sin marca`).toMatch(/^(Cuentan|Dicen) que /);
      expect(m.documented, `${u}: hecho contado como rumor`).not.toMatch(/\b(cuentan|dicen) que\b/i);
    }
  });
});

describe("Constellation", () => {
  const mine = ["primer-cafe", "uncion", "villa"];
  const theirs = ["uncion", "simposio", "primer-cafe"];

  it("comparando: late lo que coincide y conserva role y etiqueta «N coincidencias de 33»", () => {
    const html = renderToStaticMarkup(createElement(Constellation, { mine, theirs }));
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="2 coincidencias de 33"');
    expect(count(html, 'class="ld-gem"')).toBe(33);
    expect(count(html, 'data-state="shared"')).toBe(2);
    expect(count(html, 'data-state="theirs"')).toBe(1);
    expect(count(html, 'data-state="mine"')).toBe(1);
    expect(html).not.toContain('data-state="chosen"');
    expect(html).not.toContain('data-state="calling"');
  });

  it("mis elecciones: título, etiqueta, gemas elegidas en rosa y el resto llamando, con leyenda en llano", () => {
    const html = renderToStaticMarkup(createElement(Constellation, { own: mine, tone: "amado", titleAs: "h2" }));
    expect(html).toContain('aria-label="Has escogido 3 de 33 experiencias"');
    expect(html).toMatch(/<h2[^>]*>.*Has escogido 3 de 33 experiencias/);
    expect(html).toContain("shine shine-amado");
    // 33 gemas en la tira y 2 de muestra en la leyenda.
    expect(count(html, 'data-state="chosen"')).toBe(3 + 1);
    expect(count(html, 'data-state="calling"')).toBe(30 + 1);
    expect(html).not.toContain('data-state="shared"');
    expect(html).not.toContain("coincidencias de 33");
    expect(html).toContain("Rosa que gira: ya son tuyas");
    expect(html).toContain("Rojo que late: te están llamando");
  });

  it("el título cuenta solo experiencias que existen y concuerda con una sola", () => {
    expect(countChosen(["uncion", "inventada", "uncion"])).toBe(1);
    expect(chosenTitle(1)).toBe("Has escogido 1 de 33 experiencias");
    expect(chosenTitle(0)).toBe("Has escogido 0 de 33 experiencias");
    const html = renderToStaticMarkup(createElement(Constellation, { own: [], tone: "diosa" }));
    expect(html).toContain('aria-label="Has escogido 0 de 33 experiencias"');
    expect(html).toContain("shine shine-diosa");
  });

  it("los dos modos no mezclan estados", () => {
    const a = new Set(mine);
    const b = new Set(theirs);
    expect(gemState("uncion", a, b)).toBe("shared");
    expect(gemState("villa", a, b)).toBe("mine");
    expect(gemState("simposio", a, b)).toBe("theirs");
    expect(gemState("safo", a, b)).toBe("none");
    expect(ownGemState("uncion", a)).toBe("chosen");
    expect(ownGemState("safo", a)).toBe("calling");
  });

  it("quien no es un Amado comparando no ve nada latiendo ni la leyenda de coincidencias", () => {
    const html = renderToStaticMarkup(createElement(AffinityList, { mine, theirs, mineLabel: "Solo tú", theirsLabel: "Ella ofrece", view: "theirs" }));
    expect(html).not.toContain('data-state="shared"');
    expect(html).not.toContain("Coincidís");
    expect(html).toContain("Cena sin Reloj");
  });
});

describe("títulos con luz propia", () => {
  it("el tono sale del rol de quien mira", () => {
    expect(toneForRole("professional")).toBe("diosa");
    expect(toneForRole("member")).toBe("amado");
    expect(toneForRole("admin")).toBe("plasma");
    expect(shineClass("safe")).toBe("shine shine-safe");
    // El rojo fuego no sale de ningún rol: solo lo lleva el nombre de El Portal Rojo.
    expect(shineClass("fuego")).toBe("shine shine-fuego");
    // El rosa diamante es de las salas del palacio: tampoco sale de ningún rol.
    expect(shineClass("diamante")).toBe("shine shine-diamante");
    for (const role of ["professional", "member", "admin"] as const) expect(toneForRole(role)).not.toBe("diamante");
    for (const role of ["professional", "member", "admin"] as const) expect(toneForRole(role)).not.toBe("fuego");
  });

  it("solo el tono del Amado lleva la estrella polar, y es decorativa", () => {
    const amado = renderToStaticMarkup(ShineTitle({ tone: "amado", children: "Llamas" }));
    expect(amado).toMatch(/^<h1 class="display"><span class="shine shine-amado">Llamas<\/span><svg class="polaris"/);
    expect(amado).toContain('aria-hidden="true"');
    const diosa = renderToStaticMarkup(ShineTitle({ tone: "diosa", as: "h2", children: "Llamas" }));
    expect(diosa).toBe('<h2 class="display"><span class="shine shine-diosa">Llamas</span></h2>');
  });

  it("Fold ilumina el título solo si se le pide", () => {
    const plain = renderToStaticMarkup(Fold({ title: "Agenda", children: "x" }));
    expect(plain).not.toContain("shine");
    const lit = renderToStaticMarkup(Fold({ title: "Lo que os une", shine: "safe", children: "x" }));
    expect(lit).toContain('data-shine="safe"');
    expect(lit).toContain('<span class="shine shine-safe">Lo que os une</span>');
  });
});

describe("aviso importante de seguridad", () => {
  const html = renderToStaticMarkup(createElement(SecurityNotice, {}));

  it("lleva el rótulo, el título y los cuatro puntos literales", () => {
    expect(html).toContain("Aviso importante de seguridad");
    expect(html).toContain('<span class="shine shine-safe">Tu cuenta solo la abres tú.</span>');
    expect(count(html, "<li>")).toBe(4);
    expect(html).toContain("<strong>Entras con tu propia cuenta de Google.</strong> No hay otra puerta.");
    expect(html).toContain("<strong>Es personal e intransferible.</strong> No se presta, no se comparte y no se vende.");
    expect(html).toContain("<strong>AFRODITAS nunca ve ni guarda tu contraseña.</strong>");
    expect(html).toContain("<strong>La seguridad de la entrada la pone Google, no nosotros.</strong>");
  });

  it("en simulación no contradice la entrada de demostración", () => {
    // Los tests corren sin DATABASE_URL: modo simulación, con acceso de demostración.
    expect(html).toContain("En esta demostración se entra con perfiles de ejemplo; en la plataforma real, solo con Google.");
  });

  it("la variante compacta es el mismo aviso, más pequeño", () => {
    const compact = renderToStaticMarkup(createElement(SecurityNotice, { compact: true }));
    expect(compact).toContain('data-compact="true"');
    expect(count(compact, "<li>")).toBe(4);
  });
});

describe("lo que la interfaz no promete", () => {
  const root = fileURLToPath(new URL("../src", import.meta.url));
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (/\.(tsx?|css)$/.test(name)) files.push(full);
    }
  };
  walk(root);

  it("ningún texto dice que la plataforma no se puede hackear", () => {
    expect(files.length).toBeGreaterThan(50);
    for (const f of files) {
      expect(readFileSync(f, "utf8"), f).not.toMatch(/inhackeable|imposible de hackear|no se puede hackear|100\s?% segur|totalmente segur/i);
    }
  });

  it("no quedan los nombres antiguos de la interfaz", () => {
    for (const f of files) {
      const text = readFileSync(f, "utf8");
      expect(text, f).not.toMatch(/Mission Control/);
      expect(text, f).not.toMatch(/>\s*Heritage\s*<|"Heritage"|href="\/heritage"/);
      // «Las 33» a secas: siempre «Las 33 experiencias» o, en Redoor, «Las 33 Redside» (un salto de línea del código no cuenta).
      expect(text.replace(/\s+/g, " "), f).not.toMatch(/\b(las|tus|mis|sus) 33(?! experiencias| Redside)(?=[ .,:<"»·]|$)/i);
    }
  });
});

describe("rutas", () => {
  it("/heritage redirige de forma permanente a /diosas", async () => {
    const redirects = await nextConfig.redirects!();
    expect(redirects).toContainEqual({ source: "/heritage", destination: "/diosas", permanent: true });
    expect(redirects).toContainEqual({ source: "/redoor/:path*", destination: "/portal-rojo/:path*", permanent: true });
  });
});
