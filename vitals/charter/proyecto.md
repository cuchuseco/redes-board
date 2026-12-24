# Brief del proyecto

_Última actualización: 2026-12-24_

## Qué es

Tablero operativo compartido (`redes-board`) + servidor MCP remoto sobre Firebase para centralizar el estado actual, la bitácora de cambios (con autor y origen) y los próximos pasos sugeridos de campañas de Paid Media y cuentas/ciclos de Redes Sociales Orgánicas. Se alimenta desde conversaciones con agentes IA en cualquier IDE (Claude Code, Cursor, Antigravity) y desde la interfaz web.

## Para quién

Equipo interno de 3 a 10 personas: analistas de Paid Media, equipo de Redes Sociales Orgánicas y coordinación/dirección.

## Objetivo (30 / 90 días)

- **30 días:** MVP funcional de Firebase (Auth + Firestore + Hosting + Cloud Functions v2) + MCP remoto (`redes-board-mcp`) + dashboard web + integración con `paid-media-manager2` en piloto con 2–3 miembros usando IDEs distintos.
- **90 días:** Adopción completa del equipo (Paid Media + Redes Orgánicas con flujo basado en grillas de Google Sheets), alertas de iniciativas sin actualización (`staleness`) y vínculos directos a reportes en `hub-reportes` y Drive.

## Fuera de alcance

- Escritura o edición automática en Meta Ads, Google Ads o APIs de redes sociales (v1 solo registra estado y hallazgos).
- Reemplazo de `hub-reportes` (el canal de reportes hacia clientes; `redes-board` es el tablero operativo interno).
- Almacenamiento de PII de leads o credenciales/tokens de clientes en claro.
- Sincronización acoplada a repositorios Git del equipo.

## Restricciones

- Stack canónico Firebase + Node.js LTS + Vite/React (`DOC-REF-005`).
- Autenticación obligatoria para todo acceso al tablero web y al MCP remoto.
- Cero PII y cero secretos en Firestore, logs o documentación.
- Independencia de IDE y de repositorio local.

## Uso del checkout

uso: app
