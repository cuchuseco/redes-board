---
id: DOC-OV-012
title: "redes-board — Visión general y roadmap"
type: overview
status: canonical
owner: cuchu
created: 2026-12-24
updated: 2026-12-24
tags:
  - redes-board
  - overview
  - roadmap
  - paid-media
  - social-organic
domain:
  - overview
  - product
summary: "Puerta de entrada para humanos y agentes IA de redes-board: problema, alcance, mapa de lectura por tarea, plan de implementación en cuatro etapas con Definition of Done y decisiones abiertas antes de codear."
related:
  - DOC-CONCEPT-002
  - DOC-ARCH-003
  - DOC-REF-024
  - DOC-REF-025
  - DOC-REF-026
  - DOC-GUIDE-010
  - DOC-DEC-008
  - DOC-GLOSS-001
  - DOC-REF-005
keywords:
  - redes-board
  - dashboard
  - mcp remoto
  - firebase
  - paid media
  - redes organicas
  - roadmap
priority: high
intended_audience:
  - engineers
  - ai-agents
source_of_truth: true
review_cycle_days: 90
---

# redes-board — Visión general y roadmap

## Summary

`redes-board` es un tablero operativo interno respaldado por **Firebase** (Auth, Firestore, Hosting, Cloud Functions v2) y un **servidor MCP remoto** (Streamable HTTP) que unifica el seguimiento de campañas de **Paid Media** y cuentas/ciclos de **Redes Sociales Orgánicas**. Cada miembro del equipo actualiza el tablero desde su IDE preferido (Claude Code, Cursor, Antigravity) o desde la web, sin depender de repositorios Git compartidos.

## Purpose

Ofrecer una única puerta de entrada para que cualquier desarrollador humano o agente de IA entienda qué es `redes-board`, dónde vive cada contrato técnico canónico y en qué orden se implementa el sistema.

## Scope

**Cubre:**
- Visión de producto, problema resuelto y alcance funcional de v1.
- Mapa de navegación documental orientado a tareas.
- Plan de implementación en cuatro etapas con criterios verificables (`Definition of Done`).
- Decisiones de configuración pendientes antes de iniciar la Etapa 1.

**No cubre:**
- Detalles de esquema Firestore (`DOC-REF-024`), firmas de tools MCP (`DOC-REF-025`) ni pantallas UI (`DOC-REF-026`).
- Reportes externos hacia clientes (ese rol lo cumple `hub-reportes`).
- Ejecución de cambios automáticos en plataformas publicitarias o redes sociales.

## Problema y propuesta de valor

Hoy el estado operativo de las campañas de Paid Media vive distribuido en conversaciones locales y archivos Markdown (por ejemplo en `paid-media-manager2`). En Redes Sociales Orgánicas, la información se concentra en grillas de Google Sheets. Esto genera tres fricciones concretas para un equipo de 3 a 10 personas:

1. **Baja visibilidad cruzada:** cuesta ver de un vistazo en qué estado están las campañas propias y las del resto del equipo, qué cambió recientemente y quién lo hizo.
2. **Acoplamiento a herramientas locales:** exigir un único IDE o sincronizar repositorios Git frena la adopción, especialmente en perfiles de Orgánico.
3. **Pérdida de trazabilidad entre hechos y sugerencias:** en chats largos se mezclan cambios confirmados (en plataforma o brief) con próximos pasos sugeridos por la IA.

`redes-board` resuelve esto separando la **fuente de verdad operativa** (Firestore) de la **herramienta de trabajo** (cualquier IDE con MCP o el navegador web).

## Mapa de lectura por tarea

| Si necesitás… | Documento canónico | ID |
|---------------|--------------------|----|
| Entender entidades, ciclos de vida e invariantes de negocio | [modelo-operativo-paid-y-organico.md](../01_concepts/modelo-operativo-paid-y-organico.md) | `DOC-CONCEPT-002` |
| Ver topología Firebase, monorepo y fronteras de seguridad | [arquitectura-redes-board.md](../04_architecture/arquitectura-redes-board.md) | `DOC-ARCH-003` |
| Implementar tipos compartidos, colecciones, índices y Rules | [modelo-datos-firestore.md](../03_reference/modelo-datos-firestore.md) | `DOC-REF-024` |
| Construir o consumir las 9 tools de `redes-board-mcp` | [contrato-mcp-redes-board.md](../03_reference/contrato-mcp-redes-board.md) | `DOC-REF-025` |
| Construir pantallas, filtros y estados del dashboard web | [contrato-ui-dashboard.md](../03_reference/contrato-ui-dashboard.md) | `DOC-REF-026` |
| Conectar agentes de Paid (`paid-media-manager2`) y Orgánico (Sheets) | [integracion-agentes-paid-y-organico.md](../02_guides/integracion-agentes-paid-y-organico.md) | `DOC-GUIDE-010` |
| Entender por qué se eligió Firebase + MCP remoto + PAT | [adr-008-firebase-y-mcp-remoto-sin-acoplamiento-git.md](../05_decisions/adr-008-firebase-y-mcp-remoto-sin-acoplamiento-git.md) | `DOC-DEC-008` |
| Verificar términos exactos y evitar alias ambiguos | [glosario-redes-board.md](../07_glossary/glosario-redes-board.md) | `DOC-GLOSS-001` |
| Confirmar el stack web base del framework | [web-stack-default.md](../03_reference/web-stack-default.md) | `DOC-REF-005` |

## Plan de implementación por etapas

| Etapa | Entregables principales | Definition of Done (DoD) |
|-------|------------------------|--------------------------|
| **Etapa 1 — Base y contrato** | Scaffolding del monorepo (`packages/shared`, `functions`, `apps/web`, `skills-pack`), `firebase.json`, emuladores locales, esquemas Zod/TS de `DOC-REF-024`, `firestore.rules` e índices compuestos. | Emulador de Firebase levanta limpio; tests unitarios validan esquemas Zod y reglas de seguridad (lectura solo `members` activos, `api_tokens` bloqueado desde cliente). |
| **Etapa 2 — MCP remoto y auth** | Cloud Functions v2 con endpoint `POST /mcp` (Streamable HTTP), callables `createPersonalToken` y `revokePersonalToken`, y las 9 tools de `DOC-REF-025`. | Suite de integración contra emulador prueba las 9 tools, rechazo de tokens inválidos/revocados, append-only en `changes` e idempotencia en `upsert_initiative` y `sync_next_steps`. |
| **Etapa 3 — Dashboard web** | SPA React + Vite (`apps/web`) con Google Sign-In, rutas `/`, `/initiatives/:id`, `/clients`, `/settings/mcp` y `/settings/team` según `DOC-REF-026`. | Build de producción limpio; flujo completo verificado en emulador/staging: login, toggle "Mis iniciativas" / "Todo el equipo", alertas de `staleness`, acciones 1 clic en `next_steps` y emisión/revocación de PAT con snippets multi-IDE. |
| **Etapa 4 — Adopción y skills** | Skills portables en `skills-pack/` (`/sync-board`, `/organico-alta`, `/organico-revisar`) según `DOC-GUIDE-010`, integración piloto en `paid-media-manager2` y script opcional de seed inicial. | Piloto operativo con 2–3 miembros en al menos 2 IDEs distintos (ej. Claude Code + Antigravity/Cursor) y al menos 1 iniciativa `paid_media` y 1 `social_organic` cargadas de punta a punta. |

## Decisiones abiertas antes de codear

Antes de iniciar la Etapa 1 deben confirmarse tres datos operativos (no bloquean esta documentación, pero sí el deploy inicial):

1. **Project ID de Firebase:** definir `<FIREBASE_PROJECT_ID>` (proyecto nuevo dedicado o existente).
2. **Política de acceso en Google Sign-In:** restringir por dominio de Google Workspace (`<DOMINIO_EQUIPO>`) más allowlist en `members/{uid}`, o usar solo allowlist explícita de emails (por si algún miembro accede con cuenta personal).
3. **Dominio / URL pública y región de Functions:** definir región (ej. `southamerica-east1` o `us-central1`) y si el tablero usará subdominio propio o la URL default de Firebase Hosting.

## Related docs

- [Brief del proyecto](../../vitals/charter/proyecto.md)
- [Modelo operativo Paid Media y Orgánico](../01_concepts/modelo-operativo-paid-y-organico.md) (`DOC-CONCEPT-002`)
- [Arquitectura de redes-board](../04_architecture/arquitectura-redes-board.md) (`DOC-ARCH-003`)
- [ADR-008: Firebase y MCP remoto sin acoplamiento Git](../05_decisions/adr-008-firebase-y-mcp-remoto-sin-acoplamiento-git.md) (`DOC-DEC-008`)
- [Stack web canónico del DT](../03_reference/web-stack-default.md) (`DOC-REF-005`)
