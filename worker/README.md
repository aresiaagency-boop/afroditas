# Worker de AFRODITAS (EasyPanel)

Proceso largo que Vercel no puede alojar. Hace dos cosas, cada 5 segundos:

1. **Outbox → n8n.** Reentrega los eventos `failed` o `pending` con espera creciente
   (30 s, 1 min, 2 min… tope 1 h). Tras 8 intentos el evento pasa a `dead` para revisión.
2. **Higgsfield.** Consulta el estado de los trabajos en curso y los cierra aunque nadie tenga
   abierto el estudio. Un trabajo con más de 45 minutos pasa a `failed`.

Redis da el bloqueo de líder (`afroditas:worker:leader`): con varias réplicas trabaja una sola.

## Desplegar en EasyPanel

- Servicio tipo *App* desde este repositorio, carpeta de build `worker/`, Dockerfile incluido.
- Secrets: `DATABASE_URL`, `REDIS_URL`, `N8N_WEBHOOK_BASE_URL`, `WEBHOOK_SIGNING_SECRET`,
  `HIGGSFIELD_API_KEY` (y opcionales `HIGGSFIELD_API_BASE_URL`, `WORKER_INTERVAL_MS`, `PGSSL_CA`).
- Sin puertos públicos: el worker no escucha, solo sale hacia PostgreSQL, Redis, n8n y Higgsfield.

## Probar

```bash
npm test
```

```bash
cd worker && npm install && DATABASE_URL=postgres://… node index.mjs --once
```

`--once` da una sola vuelta y termina.

## Estado

Probado en local el 2026-12-05 contra PostgreSQL 16, Redis y n8n 2.50.7 (entregó 3 eventos
fallidos con firma válida). La imagen Docker se construyó y arrancó en local (usuario sin privilegios; sin `DATABASE_URL`
termina con un mensaje claro). El sondeo de Higgsfield solo está probado con respuestas simuladas
del proveedor.
