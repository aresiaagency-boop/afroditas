# Hoja de ruta

## Hecho

**Base (V4.0)**
- Red social: feed con cursor, historias, perfiles, seguir, suscribirse, comentarios, colecciones, búsqueda, mensajes directos, notificaciones.
- Tres roles con permisos en servidor. Google OIDC y acceso de demostración.
- Panel de control de Diosas (`/studio`) en tiempo real: mensajes, solicitudes, agenda, ganancias, público.
- Cinco agentes de IA con propuestas marcadas y tope de gasto. Estudio de contenido con cola de medios.
- Outbox de eventos, webhooks firmados, worker de reintentos, dos flujos n8n versionados.
- Administración: moderación, auditoría, estado de integraciones. Las Diosas (`/diosas`).
- Sistema de diseño Liquid Diamond y emblema de Ishtar.

**Amantes y Amados (V4.1)**
- Bienvenida tras Google: Amante o Amado, alias, permisos.
- Las 33 experiencias repartidas entre cuatro diosas, con raíz histórica, relato para el Amado y guía para la Amante.
- Constelación de coincidencias con latido Ferrari. Llamas, match y conversación.
- Chispas de Hermes en el chat. Memoria de encuentros con nota privada por lado.
- Reservado: piezas que la Amante abre a quien quiere y hasta cuando quiere.
- Toda la interfaz plegable (`Fold`), el Panel de control de Diosas incluido.

**Voz y luz (V4.2)**
- Nombres llanos para las 33 experiencias; el término antiguo queda en la raíz histórica.
- Textos explicativos reescritos para quien llega de nuevas. «Las Diosas» y «Panel de control de Diosas».
- Títulos con luz por rol, tira de mis elecciones, aviso de seguridad, botones diamante y rosa, texto un 12,5 % mayor.

## Siguiente: poner en marcha lo real

Depende de credenciales y decisiones de la dueña del producto.

0. Guía completa: `docs/DEPLOY_RUNBOOK.md`. Diagnóstico: `npm run doctor`.
1. Variables en Vercel y EasyPanel; migraciones con `MIGRATE_ON_BUILD=true` o `npm run db:migrate`.
2. Google OAuth en vivo y prueba del alta completa.
3. Importar y publicar los flujos n8n; crear la credencial JWT.
4. Desplegar el worker en EasyPanel (construir y probar la imagen).
5. Despliegue de vista previa en Vercel, E2E contra ella, y solo entonces producción con autorización.

## Después: medios y confianza

6. Almacenamiento de medios aprobado; subida de fotos y vídeos en feed y reservado con URLs firmadas.
7. Verificación de edad e identidad de Amantes con proveedor externo; insignia real.
8. Moderación de imagen antes de publicar. Cola de revisión humana.
9. Retirada de consentimientos y exportación completa desde Ajustes.
10. Revisión legal por país; condiciones, privacidad y canal de denuncias.

## Más adelante: profundizar el concepto

11. **Experiencias compuestas:** itinerarios de varias de las 33 experiencias (de «Café con Chispa» a «Finde a Puerta Cerrada») que la Amante diseña y propone a un match.
12. **Aptitudes de la Amante:** canto, danza, poesía, teatro, pintura como ficha propia en el perfil, con muestras en el reservado.
13. **Relatos con voz:** narración en audio del relato para el Amado (requiere proveedor de voz aprobado).
14. **Memoria viva:** aniversarios de encuentros como chispas sugeridas, siempre editables.
15. **Musa para las 33 experiencias:** que el agente proponga a la Amante cómo personalizar la guía de cada experiencia. Propuesta, nunca publicación directa.
16. **Afinidad por intensidad y familia**, además de por experiencia.
17. **Suscripciones y propinas reales** con un proveedor de pagos que admita contenido adulto.
18. **Aplicación instalable** (PWA) con notificaciones.

## Automatización del propio desarrollo

Rutinas propuestas, sin programar todavía:

| Disparador | Rutina |
|---|---|
| CI falla en una rama | Skill `ci-triage`: leer el log, clasificar, proponer arreglo |
| Se abre un PR | Skill `pr-review` con las reglas de `CLAUDE.md` |
| Cambia `src/components` o `globals.css` | Skill `design-qa`: capturas y revisión |
| Tras cada despliegue | Skill `deploy-check`: salud, cabeceras, login, E2E de humo |
| Cada mañana | Resumen: CI, PRs abiertos, eventos `dead` del outbox, casos de moderación |

## No se hará

- Fijar precios, cobrar o reservar encuentros desde la plataforma.
- Mensajes automáticos entre personas o captación masiva.
- Generar imágenes de personas reales sin su permiso.
- Scraping de redes o de vidIQ.
