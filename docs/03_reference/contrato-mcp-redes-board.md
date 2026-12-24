---
id: DOC-REF-025
title: "Contrato MCP — redes-board-mcp"
type: reference
status: canonical
owner: cuchu
created: 2026-12-24
updated: 2026-12-24
tags:
  - redes-board
  - mcp
  - api-contract
  - streamable-http
domain:
  - backend
  - integrations
summary: "Especificación técnica completa del servidor MCP remoto redes-board-mcp: transporte, autenticación PAT, catálogo de 9 tools, códigos de error, snippets multi-IDE y guardrails para agentes."
related:
  - DOC-OV-012
  - DOC-ARCH-003
  - DOC-REF-024
  - DOC-GUIDE-010
  - DOC-DEC-008
keywords:
  - mcp
  - whoami
  - list_initiatives
  - get_initiative
  - upsert_initiative
  - log_change
  - sync_next_steps
  - update_next_step
priority: high
intended_audience:
  - engineers
  - ai-agents
source_of_truth: true
review_cycle_days: 90
---

# Contrato MCP — redes-board-mcp

## Summary

`redes-board-mcp` es el servidor MCP remoto expuesto por HTTPS (`POST /mcp`, transporte **Streamable HTTP**) en Cloud Functions v2. Provee **9 tools** idempotentes y acotadas para que agentes IA en Claude Code, Cursor, Antigravity u otro cliente MCP lean y actualicen el estado operativo del tablero con atribución verificada.

## Scope

**Cubre:** transporte, autenticación, parámetros/salidas de las 9 tools, errores estándar, configuración de clientes IDE y guardrails de uso para agentes.  
**No cubre:** implementación interna de Firestore (`DOC-REF-024`) ni prompts de skills (`DOC-GUIDE-010`).

## Transporte y autenticación

- **Endpoint:** `POST https://<MCP_BASE_URL>/mcp` (protocolo MCP **Streamable HTTP**).
- **Header obligatorio:** `Authorization: Bearer <REDES_BOARD_TOKEN>` (PAT con prefijo `rb_`).
- **Resolución de identidad:** el servidor calcula `sha256(token)`, busca `api_tokens/{tokenHash}`, valida `revokedAt == null`, `expiresAt` vigente (si existe) y `members/{ownerUid}.active == true`. Con eso construye `MemberContext { uid, name, email, role }`.
- **Regla estricta:** ninguna tool acepta `actorId` ni `actorName` como parámetro de entrada. El autor de toda mutación sale exclusivamente de `MemberContext`.

## Catálogo de tools

### 1. `whoami`

Valida la conexión y devuelve la identidad del miembro autenticado.

| Parámetro | Tipo | Requerido | Descripción |
|-----------|------|-----------|-------------|
| *(ninguno)* | — | — | — |

- **Output:** `{ uid, name, email, role, tokenLabel }`.
- **Idempotencia:** solo lectura.

### 2. `list_clients`

Lista los clientes registrados en el tablero.

| Parámetro | Tipo | Requerido | Descripción |
|-----------|------|-----------|-------------|
| `search` | string | No | Filtro parcial insensible a mayúsculas por `clientId` o `name`. |

- **Output:** `{ clients: ClientSummary[] }` (incluye `clientId`, `name`, `hubClientId`, `driveUrl`).
- **Idempotencia:** solo lectura.

### 3. `upsert_client`

Crea o actualiza un cliente por `clientId` normalizado.

| Parámetro | Tipo | Requerido | Descripción |
|-----------|------|-----------|-------------|
| `clientId` | string | Sí | Slug `^[a-z0-9-]+$`. |
| `name` | string | Sí | Nombre visible del cliente. |
| `hubClientId` | string \| null | No | ID en `hub-reportes`. |
| `driveUrl` | string \| null | No | URL `https://` de Drive. |
| `notes` | string \| null | No | Contexto breve sin PII. |

- **Output:** `{ client, created: boolean }`.
- **Idempotencia:** sí, por `clientId`.

### 4. `list_initiatives`

Lista iniciativas con filtros combinables (permite ver las propias y las del equipo).

| Parámetro | Tipo | Requerido | Descripción |
|-----------|------|-----------|-------------|
| `mine` | boolean | No | Si es `true`, filtra `ownerId == me` o `collaboratorIds` contiene `me`. |
| `ownerId` | string | No | Filtra por responsable específico. |
| `clientId` | string | No | Filtra por cliente. |
| `vertical` | string | No | `paid_media \| social_organic`. |
| `status` | string | No | `briefing \| active \| paused \| review \| closed`. |
| `health` | string | No | `on_track \| attention \| blocked`. |
| `staleDays` | number | No | Si se envía (ej. `7`), devuelve solo abiertas sin cambios hace ≥ `staleDays` días. |
| `limit` | number | No | Default `50`, máximo `100`. |

- **Output:** `{ initiatives: InitiativeListItem[], totalReturned }`.
- **Idempotencia:** solo lectura.

### 5. `get_initiative`

Obtiene el detalle completo de una iniciativa para dar contexto al agente al iniciar una charla.

| Parámetro | Tipo | Requerido | Descripción |
|-----------|------|-----------|-------------|
| `initiativeId` | string | Condicional | `<clientId>__<slug>`. Requerido si no se pasan `clientId` + `slug`. |
| `clientId` | string | Condicional | Junto con `slug`. |
| `slug` | string | Condicional | Junto con `clientId`. |
| `changesLimit` | number | No | Cantidad de cambios recientes. Default `15`, máximo `50`. |
| `includeClosedSteps` | boolean | No | Default `false` (solo `suggested` y `accepted`). |

- **Output:** `{ initiative, changes: Change[], nextSteps: NextStep[] }`.
- **Idempotencia:** solo lectura.

### 6. `upsert_initiative`

Crea o actualiza la ficha principal de una iniciativa. No modifica `changes` ni `next_steps`.

| Parámetro | Tipo | Requerido | Descripción |
|-----------|------|-----------|-------------|
| `clientId` | string | Sí | Debe existir en `clients/` (si no, `NOT_FOUND`). |
| `slug` | string | Sí | `^[a-z0-9-]+$`. |
| `vertical` | string | Sí | `paid_media \| social_organic`. |
| `title` | string | Sí | 1–120 chars. |
| `ownerId` | string | No | En alta, default al `uid` autenticado. |
| `collaboratorIds` | string[] | No | Lista de UIDs. |
| `status` | string | No | Default `briefing` en alta. |
| `health` | string | No | Default `on_track` en alta. |
| `currentStateSummary` | string | Sí | Resumen operativo actual sin PII. |
| `links` | LinkItem[] | No | Reemplaza o fusiona por `url` (default merge por `url`). |
| `paid` | PaidMeta | Condicional | Solo si `vertical == "paid_media"`. |
| `organic` | OrganicMeta | Condicional | Solo si `vertical == "social_organic"`. |

- **Output:** `{ initiative, created: boolean }`.
- **Idempotencia:** sí, por ID determinístico `<clientId>__<slug>`.

### 7. `log_change`

Agrega una entrada inmutable a `changes/` y actualiza `lastChange*` en la iniciativa padre.

| Parámetro | Tipo | Requerido | Descripción |
|-----------|------|-----------|-------------|
| `initiativeId` | string | Sí | `<clientId>__<slug>`. |
| `category` | string | Sí | `brief \| config \| budget \| creative \| grid \| analysis \| decision \| status`. |
| `summary` | string | Sí | 1–240 chars. |
| `details` | string \| null | No | ≤ 4000 chars, sin PII. |
| `source` | string | No | `mcp_agent` (default) o `platform_audit`. |
| `ide` | string | No | `claude-code \| cursor \| antigravity \| other` (default `other`). |
| `platformActorName` | string \| null | No | Solo cuando `source == "platform_audit"` (ej. actor en historial de Meta). |
| `occurredAt` | string | No | ISO-8601; default hora del servidor. |

- **Output:** `{ changeId, initiativeId, occurredAt, actorName }`.
- **Idempotencia:** append-only (no deduplica silenciosamente; si el agente reintenta por timeout, debe evitar duplicar mostrando el resultado).

### 8. `sync_next_steps`

Inserta nuevos próximos pasos sugeridos o actualiza pasos abiertos sin pisar los ya cerrados (`done` / `dismissed`).

| Parámetro | Tipo | Requerido | Descripción |
|-----------|------|-----------|-------------|
| `initiativeId` | string | Sí | `<clientId>__<slug>`. |
| `steps` | StepInput[] | Sí | 1–20 ítems con `{ dedupeKey?, title, rationale?, priority, origin?, assigneeId?, dueDate? }`. |

- **Regla de `dedupeKey`:** si se omite, el servidor la deriva normalizando `title` a slug. Si el documento existente ya está en `done` o `dismissed`, **no** se reactiva ni modifica y se informa en `skippedClosed`.
- **Default de `origin`:** `"ai_suggested"` y `status: "suggested"` en altas desde MCP.
- **Output:** `{ created: string[], updated: string[], skippedClosed: string[], openNextStepsCount }`.
- **Idempotencia:** sí, por `dedupeKey`.

### 9. `update_next_step`

Actualiza estado, prioridad, fecha o responsable de un paso existente.

| Parámetro | Tipo | Requerido | Descripción |
|-----------|------|-----------|-------------|
| `initiativeId` | string | Sí | `<clientId>__<slug>`. |
| `stepId` | string | Sí | ID del paso (`dedupeKey`). |
| `status` | string | No | `suggested \| accepted \| done \| dismissed`. |
| `priority` | string | No | `high \| medium \| low`. |
| `assigneeId` | string \| null | No | UID del nuevo responsable. |
| `dueDate` | string \| null | No | `YYYY-MM-DD` o `null`. |

- **Output:** `{ step, openNextStepsCount }`.
- **Idempotencia:** sí.

## Códigos de error estándar

| Código | Causa típica | Acción esperada del cliente/agente |
|--------|--------------|-------------------------------------|
| `UNAUTHENTICATED` | Token ausente, inválido, revocado, vencido o miembro inactivo. | Pedir al usuario que verifique o regenere su PAT en `/settings/mcp`. |
| `FORBIDDEN` | Acción no permitida para el rol actual. | Informar el límite sin reintentar. |
| `NOT_FOUND` | `clientId`, `initiativeId` o `stepId` inexistente. | Verificar con `list_clients` / `list_initiatives` antes de reintentar. |
| `INVALID_ARGUMENT` | Esquema Zod inválido, URL no HTTPS o bloque `paid`/`organic` cruzado. | Corregir el payload según el mensaje de validación. |
| `CONFLICT` | Intento de cambiar `vertical` de una iniciativa ya creada. | Crear una nueva iniciativa o corregir el `slug`. |
| `INTERNAL` | Error inesperado de Firestore o Cloud Functions. | Reportar y sugerir reintento único. |

## Snippets de configuración por IDE

Reemplazar `<MCP_BASE_URL>` por la URL desplegada y `<REDES_BOARD_TOKEN>` por el PAT personal generado en `/settings/mcp` (preferir variable de entorno; nunca commitear tokens reales).

**Claude Code (`.mcp.json` o CLI):**

```json
{
  "mcpServers": {
    "redes-board": {
      "type": "http",
      "url": "https://<MCP_BASE_URL>/mcp",
      "headers": {
        "Authorization": "Bearer ${REDES_BOARD_TOKEN}"
      }
    }
  }
}
```

**Cursor (`.cursor/mcp.json`):**

```json
{
  "mcpServers": {
    "redes-board": {
      "url": "https://<MCP_BASE_URL>/mcp",
      "headers": {
        "Authorization": "Bearer ${env:REDES_BOARD_TOKEN}"
      }
    }
  }
}
```

**Antigravity (configuración MCP):**

```json
{
  "mcpServers": {
    "redes-board": {
      "serverUrl": "https://<MCP_BASE_URL>/mcp",
      "headers": {
        "Authorization": "Bearer <REDES_BOARD_TOKEN>"
      }
    }
  }
}
```

*(Verificar el nombre exacto de la clave de transporte HTTP en la versión vigente de cada IDE al distribuir el snippet en `/settings/mcp`.)*

## Guardrails obligatorios para agentes

1. **Confirmar antes de mutar:** antes de llamar `upsert_initiative`, `log_change`, `sync_next_steps` o `update_next_step`, mostrar un resumen breve del cambio y esperar OK explícito de la persona.
2. **Marcar sugerencias como IA:** todo próximo paso derivado de un análisis conversacional usa `origin: "ai_suggested"`. Nunca marcar `done` un paso sin confirmación humana.
3. **Cero PII y cero secretos:** no enviar nombres/emails/teléfonos de leads, filas de planillas de contactos ni credenciales.
4. **No suplantar cambios de plataforma:** si un cambio salió de un historial de Meta/Google Ads, usar `source: "platform_audit"` y completar `platformActorName`.

## Related docs

- [Modelo de datos Firestore](modelo-datos-firestore.md) (`DOC-REF-024`)
- [Arquitectura de redes-board](../04_architecture/arquitectura-redes-board.md) (`DOC-ARCH-003`)
- [Integración de agentes — Paid Media y Orgánico](../02_guides/integracion-agentes-paid-y-organico.md) (`DOC-GUIDE-010`)
- [ADR-008: Firebase y MCP remoto](../05_decisions/adr-008-firebase-y-mcp-remoto-sin-acoplamiento-git.md) (`DOC-DEC-008`)
