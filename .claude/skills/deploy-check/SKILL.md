---
name: deploy-check
description: Comprueba un despliegue de AFRODITAS (vista previa o producción) desde fuera: salud, cabeceras, puertas de acceso, integraciones y humo de E2E. Úsalo después de cada despliegue en Vercel o cuando alguien pregunte si el entorno está bien.
---

# Comprobación de despliegue

Entrada: la URL del despliegue. Empieza por `APP_URL=<url> npm run doctor`: cubre los puntos 1 a 4 y el estado de n8n; lo demás, a mano. No despliegues tú a producción sin autorización expresa.

1. **Salud:** `GET /api/health` → `{"status":"ok","database":"postgres","simulation":false}`. Si dice `simulation: true` en producción, falta `DATABASE_URL`: detente y avisa.
2. **Cabeceras:** `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Strict-Transport-Security`, `Rating` (RTA).
3. **Puertas:** `/feed` sin sesión redirige a `/entrar`; `/api/feed` responde 401; `POST /api/events/n8n` sin firma responde 401.
4. **Demostración apagada en producción:** `POST /api/auth/demo` responde 404. Si responde otra cosa, `ALLOW_DEMO_LOGIN` está activo: avisa.
5. **Migraciones:** `npm run db:migrate -- --status` contra la base del entorno: cero pendientes.
6. **Integraciones:** entra como administración y revisa `/admin`: qué está conectada, en simulación o deshabilitada, y si coincide con lo esperado.
7. **Eventos:** en la base, `SELECT status, count(*) FROM events_outbox GROUP BY 1`. Filas `dead` o `failed` que crecen indican que n8n no recibe o que el secreto no coincide.
8. **Humo de E2E** solo en vista previa con datos ficticios (`ALLOW_DEMO_LOGIN=true` y seed): `BASE_URL=<url> npm run e2e`. Nunca contra producción: crea datos.
9. **n8n:** `npm run n8n:deploy -- --verify` (con `--relay` desde una sesión en la nube) debe dar 6 PASS. Si el evento firmado da 403, el secreto de n8n no es el de Vercel.
10. **Google:** inicia sesión con una cuenta de prueba y confirma que llega a `/bienvenida`.

Informe: tabla de comprobaciones con resultado y evidencia (código HTTP, valor de cabecera, recuento). Lo que no se pudo comprobar, dilo.
