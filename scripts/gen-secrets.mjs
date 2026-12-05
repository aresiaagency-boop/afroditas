#!/usr/bin/env node
/**
 * Genera los tres secretos propios de AFRODITAS en TU terminal. No los guarda en ningún archivo.
 * Cópialos directamente a su destino y cierra la terminal:
 *   AUTH_SECRET             → Vercel
 *   TOKEN_ENCRYPTION_KEY    → Vercel
 *   WEBHOOK_SIGNING_SECRET  → Vercel, worker de EasyPanel y credencial «JWT Auth» de n8n (el mismo valor en los tres)
 */
import { randomBytes } from "node:crypto";

if (!process.stdout.isTTY && !process.argv.includes("--force")) {
  console.error("Ejecuta esto en una terminal interactiva (no lo redirijas a un archivo ni a un log). Usa --force si sabes lo que haces.");
  process.exit(2);
}
console.log("Copia cada valor a su destino. No los pegues en chats, issues ni archivos del repositorio.\n");
console.log(`AUTH_SECRET=${randomBytes(32).toString("hex")}`);
console.log(`TOKEN_ENCRYPTION_KEY=${randomBytes(32).toString("base64")}`);
console.log(`WEBHOOK_SIGNING_SECRET=${randomBytes(32).toString("hex")}`);
