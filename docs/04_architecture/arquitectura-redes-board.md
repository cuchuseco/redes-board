---
id: DOC-ARCH-003
title: "Arquitectura de redes-board (Firebase + MCP remoto)"
type: architecture
status: canonical
owner: cuchu
created: 2026-12-24
updated: 2026-12-24
tags:
  - redes-board
  - architecture
  - firebase
  - mcp
  - security
domain:
  - architecture
  - backend
  - frontend
summary: "Describe los componentes de redes-board, la topología en Firebase, la estructura del monorepo, las fronteras de autenticación/autorización, el aislamiento frente a fuentes externas y los modos de fallo."
related:
  - DOC-OV-012
  - DOC-CONCEPT-002
  - DOC-REF-024
  - DOC-REF-025
  - DOC-REF-026
  - DOC-DEC-008
  - DOC-REF-005
keywords:
  - monorepo
  - cloud functions v2
  - streamable http
  - firestore
  - firebase auth
  - firebase hosting
  - pat
priority: high
intended_audience:
  - engineers
  - ai-agents
source_of_truth: true
review_cycle_days: 90
---

# Arquitectura de redes-board (Firebase + MCP remoto)

## Summary

`redes-board` sigue el stack canónico del DT (`DOC-REF-005`): una aplicación SPA en **Vite + React** servida por **Firebase Hosting**, un backend serverless en **Cloud Functions v2** que expone el servidor **MCP remoto (`Streamable HTTP`)** y la gestión de tokens personales, y **Firestore** como única fuente de verdad operativa. Ninguna fuente externa (Meta Ads, Google Ads, GA4, Google Sheets) se consulta desde el backend en v1.

## Purpose

Definir los límites entre componentes, la estructura de carpetas del monorepo y las fronteras de seguridad para guiar el desarrollo y las revisiones técnicas.

## Scope

**Cubre:**
- Diagrama de componentes y flujo de datos.
- Estructura del monorepo `redes-board`.
- Fronteras de autenticación (Google Sign-In y PAT) y autorización (Security Rules).
- Frontera con herramientas externas e IDEs.
- Resiliencia, concurrencia y entorno de emuladores locales.

**No cubre:**
- Definición campo por campo de Firestore (`DOC-REF-024`).
- Firma exacta de cada tool MCP (`DOC-REF-025`).
- Detalle de rutas/componentes UI (`DOC-REF-026`).

## Diagrama de componentes

```text
  [ Claude Code ]   [ Antigravity ]   [ Cursor ]         [ Navegador Web ]
         |                 |               |                     |
         +--------+--------+---------------+                     |
                  |  HTTPS POST /mcp                             |  HTTPS (SPA)
                  |  Authorization: Bearer rb_<token>            |  Firebase JS SDK
                  v                                              v
   +-----------------------------------+          +------------------------------+
   | Cloud Functions v2 (Node.js LTS)  |          | Firebase Hosting             |
   |  • mcp (Streamable HTTP MCP)      |          |  • apps/web (Vite + React)   |
   |  • createPersonalToken (callable) |          +--------------+---------------+
   |  • revokePersonalToken (callable) |                         |
   |  • listMyTokens (callable)        |                         | Auth ID Token
   +-----------------+-----------------+                         v
                     | Admin SDK                  +------------------------------+
                     |                            | Firebase Auth (Google)       |
                     v                            +--------------+---------------+
   +-------------------------------------------------------------+---------------+
   |                     Cloud Firestore (fuente de verdad)                      |
   |  members · api_tokens (solo backend) · clients · initiatives                |
   |    └─ subcolecciones: changes (append-only) · next_steps                    |
   +-----------------------------------------------------------------------------+
```

Nota: `createPersonalToken`, `revokePersonalToken` y `listMyTokens` son invocadas por `apps/web` usando el ID Token de Firebase Auth. El servidor MCP (`mcp`) usa exclusivamente `Authorization: Bearer <PAT>` y escribe con Admin SDK tras resolver el `MemberContext` verificado.

## Estructura propuesta del monorepo

```text
redes-board/
  apps/
    web/                  # SPA Vite + React + Firebase JS SDK v9+
  functions/              # Cloud Functions v2 (TypeScript): MCP + callables PAT
  packages/
    shared/               # Tipos TS, esquemas Zod, enums, utilidades de dedupe/slug
  skills-pack/            # Skills portables (Markdown) para distribuir a equipos
    sync-board/
    organico-alta/
    organico-revisar/
  firebase.json           # Hosting, Functions, Firestore y Emulators
  firestore.rules         # Reglas de acceso para cliente web
  firestore.indexes.json  # Índices compuestos
```

Regla de reutilización: `packages/shared` es la única definición de esquemas de validación (Zod) y tipos TypeScript compartidos entre `functions/` y `apps/web/`. Ninguna capa duplica enums o validaciones de negocio.

## Fronteras de autenticación y autorización

| Canal | Mecanismo de identidad | Qué valida | Alcance |
|-------|------------------------|------------|---------|
| **Dashboard Web** | Firebase Auth (Google Sign-In) | ID Token válido + `members/{uid}.active == true` (+ dominio/allowlist configurada). | Lee todo el tablero; muta según matriz de Security Rules (`DOC-REF-024`). |
| **MCP Remoto (`/mcp`)** | Personal Access Token (`Authorization: Bearer rb_<random>`) | `sha256(token)` existe en `api_tokens/`, `revokedAt == null`, `expiresAt` no vencido (si aplica) y `members/{ownerUid}.active == true`. | Ejecuta las 9 tools actuando estrictamente como `ownerUid`. |
| **Gestión de PATs** | Firebase Auth (callable Functions) | Usuario autenticado y activo en `members/{uid}`; solo administra tokens propios (`admin` puede revocar tokens de terceros). | `api_tokens` no tiene lectura ni escritura directa desde cliente web. |

Propiedades de seguridad clave:
- El valor en claro del PAT (`rb_<random>`) se genera con entropía criptográfica (`crypto.randomBytes`), se devuelve **una sola vez** al crearlo y en Firestore se persiste únicamente su hash SHA-256 + un prefijo corto para identificación visual (ej. `rb_a1b2…`).
- Los errores de autenticación en `/mcp` responden sin filtrar si el token existe o pertenece a un usuario inactivo.

## Frontera con fuentes externas

En v1, `redes-board` **no** almacena credenciales OAuth ni API keys de Meta Ads, Google Ads, GA4 ni Google Sheets. Esas fuentes se consultan directamente desde el **IDE de cada persona** mediante sus propios conectores/MCPs; el agente extrae únicamente el resumen operativo, cambios y métricas agregadas (sin PII) y los envía a `redes-board-mcp`.

Ventajas de esta frontera:
- Menor superficie de seguridad (cero secretos de clientes en `redes-board`).
- Menor costo y mantenimiento (no hay sync jobs ni manejo de cuotas/refresh tokens por cliente).
- Reutiliza directamente las integraciones que `paid-media-manager2` y los usuarios de Sheets ya tienen configuradas.

## Modos de fallo y resiliencia

- **Token revocado o miembro desactivado:** el MCP responde `UNAUTHENTICATED` en el siguiente request; no hay caché larga de sesión (si se usa caché en memoria de instancia, TTL máximo 60 segundos).
- **Escrituras concurrentes entre miembros/agentes:**
  - `changes` usa documentos nuevos (`add`/`create`) en transacción que actualiza `lastChange*` en la iniciativa padre solo si la fecha `occurredAt` es más reciente o igual.
  - `upsert_initiative` usa ID determinístico `<clientId>__<slug>` para evitar duplicados ante reintentos.
  - `sync_next_steps` usa `dedupeKey` determinístico dentro de la iniciativa y **nunca** sobreescribe pasos ya marcados como `done` o `dismissed`.
- **Entorno local aislado:** todo desarrollo y prueba automatizada de `functions/`, Rules y `apps/web/` corre primero contra **Firebase Emulator Suite** (`auth`, `firestore`, `functions`, `hosting`).

## Related docs

- [redes-board — Visión general y roadmap](../00_overview/redes-board-overview.md) (`DOC-OV-012`)
- [Modelo de datos Firestore](../03_reference/modelo-datos-firestore.md) (`DOC-REF-024`)
- [Contrato MCP de redes-board](../03_reference/contrato-mcp-redes-board.md) (`DOC-REF-025`)
- [ADR-008: Firebase y MCP remoto sin acoplamiento Git](../05_decisions/adr-008-firebase-y-mcp-remoto-sin-acoplamiento-git.md) (`DOC-DEC-008`)
- [Stack web canónico del DT](../03_reference/web-stack-default.md) (`DOC-REF-005`)
