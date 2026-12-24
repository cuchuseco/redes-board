---
id: DOC-REF-024
title: "Modelo de datos Firestore — redes-board"
type: reference
status: canonical
owner: cuchu
created: 2026-12-24
updated: 2026-12-24
tags:
  - redes-board
  - firestore
  - schema
  - security-rules
  - indexes
domain:
  - backend
  - database
summary: "Referencia técnica exacta de colecciones, campos, campos denormalizados, índices compuestos, matriz de Security Rules y ejemplos JSON válidos para Firestore."
related:
  - DOC-OV-012
  - DOC-CONCEPT-002
  - DOC-ARCH-003
  - DOC-REF-025
  - DOC-REF-026
keywords:
  - firestore
  - schema
  - api_tokens
  - initiatives
  - changes
  - next_steps
  - indexes
priority: high
intended_audience:
  - engineers
  - ai-agents
source_of_truth: true
review_cycle_days: 90
---

# Modelo de datos Firestore — redes-board

## Summary

Especificación canónica del esquema de Cloud Firestore para `redes-board`: 4 colecciones raíz (`members`, `api_tokens`, `clients`, `initiatives`) y 2 subcolecciones bajo cada iniciativa (`changes`, `next_steps`). Sirve como contrato directo para generar `packages/shared`, `firestore.rules` y `firestore.indexes.json`.

## Scope

**Cubre:** rutas, tipos, restricciones/enums, campos denormalizados, índices compuestos, matriz de permisos de Security Rules y ejemplos JSON sintéticos.  
**No cubre:** lógica de transporte MCP (`DOC-REF-025`) ni diseño de pantallas (`DOC-REF-026`).

## Mapa de colecciones

| Ruta Firestore | ID del documento | Propósito |
|----------------|------------------|-----------|
| `members/{uid}` | UID de Firebase Auth | Miembros autorizados del equipo (3–10 personas). |
| `api_tokens/{tokenHash}` | SHA-256 hex del PAT | Credenciales MCP revocables (solo backend Admin SDK). |
| `clients/{clientId}` | Slug `^[a-z0-9-]+$` | Directorio de clientes/marcas. |
| `initiatives/{initiativeId}` | `<clientId>__<slug>` | Campañas Paid Media o cuentas/períodos de Redes Orgánicas. |
| `initiatives/{initiativeId}/changes/{changeId}` | Auto-ID de Firestore | Bitácora histórica estrictamente append-only. |
| `initiatives/{initiativeId}/next_steps/{stepId}` | Slug/hash de `dedupeKey` | Próximos pasos sugeridos o confirmados. |

Convenciones globales: todas las fechas/horas de auditoría usan `Timestamp` de Firestore; fechas calendario puras (ej. `startDate`, `endDate`, `dueDate`) usan string ISO `YYYY-MM-DD`; períodos mensuales usan `YYYY-MM`.

## Esquema por colección

### `members/{uid}`

| Campo | Tipo | Requerido | Restricciones / Enums | Descripción |
|-------|------|-----------|-----------------------|-------------|
| `uid` | string | Sí | Igual al doc ID | UID de Firebase Auth. |
| `name` | string | Sí | 1–80 chars | Nombre visible en tablero y bitácora. |
| `email` | string | Sí | Email válido en minúsculas | Correo asociado a Google Sign-In. |
| `role` | string | Sí | `admin \| paid \| organic` | Rol operativo y permisos de administración. |
| `active` | boolean | Sí | — | Si es `false`, bloquea web y tokens MCP. |
| `createdAt` | Timestamp | Sí | — | Alta del miembro. |
| `updatedAt` | Timestamp | Sí | — | Última modificación. |

### `api_tokens/{tokenHash}`

| Campo | Tipo | Requerido | Restricciones / Enums | Descripción |
|-------|------|-----------|-----------------------|-------------|
| `tokenHash` | string | Sí | SHA-256 hex (64 chars) | Hash del PAT; nunca se guarda el token en claro. |
| `ownerUid` | string | Sí | Referencia a `members/{uid}` | Miembro al que pertenece el token. |
| `label` | string | Sí | 1–60 chars | Etiqueta descriptiva (ej. `"Cursor notebook"`). |
| `prefix` | string | Sí | Ej. `"rb_a1b2c3"` | Primeros caracteres para identificar en UI. |
| `createdAt` | Timestamp | Sí | — | Fecha de emisión. |
| `expiresAt` | Timestamp \| null | No | `null` = sin vencimiento | Vencimiento opcional. |
| `lastUsedAt` | Timestamp \| null | No | — | Actualizado al autenticar en `/mcp` (throttleado). |
| `revokedAt` | Timestamp \| null | No | — | Si no es `null`, el token queda inválido. |
| `revokedBy` | string \| null | No | UID | Quién revocó el token. |

### `clients/{clientId}`

| Campo | Tipo | Requerido | Restricciones / Enums | Descripción |
|-------|------|-----------|-----------------------|-------------|
| `clientId` | string | Sí | `^[a-z0-9-]+$` | Slug único (ej. `cliente-ejemplo`). |
| `name` | string | Sí | 1–80 chars | Nombre visible del cliente. |
| `hubClientId` | string \| null | No | — | ID equivalente en `hub-reportes`, si existe. |
| `driveUrl` | string \| null | No | URL `https://` | Carpeta/espacio del cliente en Drive. |
| `notes` | string \| null | No | ≤ 1000 chars | Contexto breve sin PII ni secretos. |
| `createdBy` | string | Sí | UID | Autor del alta. |
| `createdAt` | Timestamp | Sí | — | — |
| `updatedAt` | Timestamp | Sí | — | — |

### `initiatives/{initiativeId}`

| Campo | Tipo | Requerido | Restricciones / Enums | Descripción |
|-------|------|-----------|-----------------------|-------------|
| `initiativeId` | string | Sí | `<clientId>__<slug>` | ID determinístico para idempotencia. |
| `clientId` | string | Sí | Referencia a `clients/` | Cliente dueño de la iniciativa. |
| `slug` | string | Sí | `^[a-z0-9-]+$` | Identificador dentro del cliente (ej. `2026-10-lanzamiento`). |
| `vertical` | string | Sí | `paid_media \| social_organic` | Vertical operativa. |
| `title` | string | Sí | 1–120 chars | Título legible en el tablero. |
| `ownerId` | string | Sí | Referencia a `members/{uid}` | Responsable principal. |
| `collaboratorIds` | string[] | Sí | Default `[]` | Otros miembros que participan. |
| `status` | string | Sí | `briefing \| active \| paused \| review \| closed` | Etapa del ciclo de vida. |
| `health` | string | Sí | `on_track \| attention \| blocked` | Semáforo operativo. |
| `currentStateSummary` | string | Sí | ≤ 2000 chars | Síntesis actual (sin PII) mostrada arriba en la ficha. |
| `links` | LinkItem[] | Sí | Default `[]` | Enlaces rápidos (`{ label, url, kind }`). |
| `paid` | PaidMeta \| null | Condicional | Requerido si `vertical == "paid_media"` | Bloque específico de Paid Media. |
| `organic` | OrganicMeta \| null | Condicional | Requerido si `vertical == "social_organic"` | Bloque específico de Redes Orgánicas. |
| `lastChangeAt` | Timestamp \| null | Sí | Denormalizado | Fecha del último `Change`. Base para `staleness`. |
| `lastChangeById` | string \| null | Sí | Denormalizado | `actorId` del último cambio. |
| `lastChangeByName` | string \| null | Sí | Denormalizado | Nombre visible del último autor. |
| `lastChangeSummary` | string \| null | Sí | Denormalizado (≤ 200 chars) | Resumen corto para la tabla principal. |
| `openNextStepsCount` | number | Sí | Denormalizado (≥ 0) | Cantidad en `suggested` + `accepted`. |
| `suggestedNextStepsCount` | number | Sí | Denormalizado (≥ 0) | Cantidad en `suggested` (pendientes de revisión). |
| `highPriorityStepsCount` | number | Sí | Denormalizado (≥ 0) | Abiertos con `priority == "high"`. |
| `updatedAt` | Timestamp | Sí | — | Última actualización de la ficha o contadores. |
| `createdAt` | Timestamp | Sí | — | Alta inicial. |

**Estructura de `LinkItem`:** `{ label: string, url: string (https), kind: "plan_sheet" | "grid_sheet" | "hub_report" | "drive" | "ad_account" | "other" }`.

**Estructura de `PaidMeta`:**

| Campo | Tipo | Requerido | Descripción |
|-------|------|-----------|-------------|
| `platforms` | string[] | Sí | Ej. `["meta_ads", "google_ads", "google_analytics"]`. |
| `budget` | number \| null | No | Presupuesto total o del período. |
| `currency` | string \| null | No | Código ISO (ej. `"ARS"`, `"USD"`). |
| `startDate` | string \| null | No | `YYYY-MM-DD`. |
| `endDate` | string \| null | No | `YYYY-MM-DD` (`null` si always-on). |
| `objective` | string \| null | No | Ej. `"leads"`, `"tickets"`, `"alcance"`. |
| `kpiTarget` | string \| null | No | Ej. `"CPL <= ARS 700"` o `"sin objetivo"`. |
| `adAccountIds` | string[] | Sí | IDs de cuentas (ej. `["act_000000000"]`). |
| `externalCampaignIds` | string[] | Sí | IDs de campañas en plataforma. |
| `auditSummary` | object \| null | No | `{ lastAuditedAt: Timestamp, blockers: number, highs: number, mediums: number }`. |

**Estructura de `OrganicMeta`:**

| Campo | Tipo | Requerido | Descripción |
|-------|------|-----------|-------------|
| `channels` | string[] | Sí | Ej. `["instagram", "tiktok", "linkedin"]`. |
| `period` | string | Sí | Ciclo mensual `YYYY-MM` (o `"always-on"`). |
| `gridSheetUrl` | string \| null | No | URL de la grilla de Google Sheets. |
| `gridSheetId` | string \| null | No | ID de la planilla Google Sheets. |
| `contentPillars` | string[] | Sí | Pilares editoriales (default `[]`). |
| `cadence` | string \| null | No | Ej. `"3 posts + 5 stories / semana"`. |
| `pendingApprovalsCount` | number \| null | No | Piezas pendientes de OK del cliente/equipo. |

### `initiatives/{initiativeId}/changes/{changeId}` (append-only)

| Campo | Tipo | Requerido | Restricciones / Enums | Descripción |
|-------|------|-----------|-----------------------|-------------|
| `occurredAt` | Timestamp | Sí | Default serverTimestamp | Cuándo ocurrió el hecho (puede diferir de `createdAt` en auditorías). |
| `createdAt` | Timestamp | Sí | Server timestamp | Cuándo se registró en Firestore. |
| `actorId` | string | Sí | UID verificado | Siempre resuelto en servidor/token. |
| `actorName` | string | Sí | Snapshot del nombre | Evita joins en timeline. |
| `platformActorName` | string \| null | No | — | Quién tocó la plataforma según historial (ej. Meta Ads), si aplica. |
| `source` | string | Sí | `mcp_agent \| web_ui \| platform_audit` | Canal que originó el registro. |
| `ide` | string | Sí | `claude-code \| cursor \| antigravity \| other \| web` | Herramienta del operador. |
| `category` | string | Sí | `brief \| config \| budget \| creative \| grid \| analysis \| decision \| status` | Tipo de cambio. |
| `summary` | string | Sí | 1–240 chars | Línea titular para timeline y tabla. |
| `details` | string \| null | No | ≤ 4000 chars | Detalle estructurado (Markdown breve, sin PII). |

### `initiatives/{initiativeId}/next_steps/{stepId}`

| Campo | Tipo | Requerido | Restricciones / Enums | Descripción |
|-------|------|-----------|-----------------------|-------------|
| `dedupeKey` | string | Sí | Normalizado `^[a-z0-9-]+$` | Clave lógica para upsert idempotente en `sync_next_steps`. |
| `title` | string | Sí | 1–200 chars | Acción concreta sugerida o acordada. |
| `rationale` | string \| null | No | ≤ 1000 chars | Por qué se sugiere esta acción. |
| `priority` | string | Sí | `high \| medium \| low` | Urgencia operativa. |
| `status` | string | Sí | `suggested \| accepted \| done \| dismissed` | Estado del paso. |
| `origin` | string | Sí | `ai_suggested \| human` | Distingue propuesta de IA vs paso humano. |
| `assigneeId` | string \| null | No | UID | Miembro responsable de ejecutarlo. |
| `dueDate` | string \| null | No | `YYYY-MM-DD` | Fecha objetivo opcional. |
| `createdBy` | string | Sí | UID | Quién creó el registro. |
| `createdAt` | Timestamp | Sí | — | — |
| `updatedAt` | Timestamp | Sí | — | — |
| `completedBy` | string \| null | No | UID | Quién marcó `done` o `dismissed`. |
| `completedAt` | Timestamp \| null | No | — | Momento del cierre. |

## Campos denormalizados e índices compuestos

Los campos `lastChange*`, `openNextStepsCount`, `suggestedNextStepsCount` y `highPriorityStepsCount` en `initiatives/{initiativeId}` evitan lecturas N+1 en la vista principal. Se actualizan de forma transaccional en el backend MCP (`log_change`, `sync_next_steps`, `update_next_step`) y/o mediante triggers Firestore (`onDocumentCreated` / `onDocumentWritten`) para cubrir también ediciones desde la web.

**Índices compuestos requeridos (`firestore.indexes.json`):**

| Colección | Campos y dirección | Consulta que soporta |
|-----------|--------------------|----------------------|
| `initiatives` | `ownerId ASC`, `updatedAt DESC` | Vista "Mis iniciativas". |
| `initiatives` | `collaboratorIds CONTAINS`, `updatedAt DESC` | Mis iniciativas como colaborador. |
| `initiatives` | `vertical ASC`, `status ASC`, `updatedAt DESC` | Filtro por vertical + estado. |
| `initiatives` | `clientId ASC`, `updatedAt DESC` | Iniciativas por cliente (`/clients`). |
| `initiatives` | `health ASC`, `status ASC`, `updatedAt DESC` | Filtro de iniciativas bloqueadas o en atención. |
| `initiatives` | `status ASC`, `lastChangeAt ASC` | Detección de `staleness` (> 7 días). |

## Contrato de Security Rules

| Colección | Leer (web) | Crear (web) | Actualizar (web) | Borrar (web) |
|-----------|------------|-------------|------------------|--------------|
| `members/{uid}` | Todo `member` activo | Solo `admin` | Solo `admin` | Prohibido (usar `active: false`) |
| `api_tokens/{hash}` | **Prohibido** | **Prohibido** | **Prohibido** | **Prohibido** (solo Callables) |
| `clients/{clientId}` | Todo `member` activo | Todo `member` activo | Todo `member` activo | Solo `admin` |
| `initiatives/{id}` | Todo `member` activo | Todo `member` activo | Todo `member` activo (solo campos operativos) | Solo `admin` |
| `initiatives/{id}/changes/{cid}` | Todo `member` activo | Todo `member` activo con `actorId == request.auth.uid` y `source == "web_ui"` | **Prohibido** (append-only) | **Prohibido** |
| `initiatives/{id}/next_steps/{sid}` | Todo `member` activo | Todo `member` activo | Todo `member` activo | Solo `admin` (usar `dismissed`) |

Todas las reglas requieren `request.auth != null` y que exista `members/$(request.auth.uid)` con `active == true`.

## Ejemplos JSON mínimos válidos

*(Datos sintéticos sin información de clientes reales ni PII.)*

**Iniciativa `paid_media`:**

```json
{
  "initiativeId": "cliente-ejemplo__2026-11-lanzamiento",
  "clientId": "cliente-ejemplo",
  "slug": "2026-11-lanzamiento",
  "vertical": "paid_media",
  "title": "Lanzamiento Curso Noviembre",
  "ownerId": "uid_analista_1",
  "collaboratorIds": ["uid_coord_1"],
  "status": "active",
  "health": "attention",
  "currentStateSummary": "CPL subió 12% en la última semana. Pendiente reemplazar creatividad A.",
  "links": [
    { "label": "Plan de pauta", "url": "https://docs.google.com/spreadsheets/d/EXAMPLE_PLAN", "kind": "plan_sheet" },
    { "label": "Reporte Hub", "url": "https://hub.example.com/r/EXAMPLE", "kind": "hub_report" }
  ],
  "paid": {
    "platforms": ["meta_ads", "google_sheets"],
    "budget": 200000,
    "currency": "ARS",
    "startDate": "2026-11-01",
    "endDate": "2026-11-30",
    "objective": "leads",
    "kpiTarget": "CPL <= ARS 700",
    "adAccountIds": ["act_000000000000"],
    "externalCampaignIds": ["120000000000000000"],
    "auditSummary": { "blockers": 0, "highs": 0, "mediums": 1 }
  },
  "organic": null,
  "openNextStepsCount": 2,
  "suggestedNextStepsCount": 1,
  "highPriorityStepsCount": 1
}
```

**Iniciativa `social_organic`:**

```json
{
  "initiativeId": "cliente-ejemplo__org-2026-12",
  "clientId": "cliente-ejemplo",
  "slug": "org-2026-12",
  "vertical": "social_organic",
  "title": "Redes Orgánicas Diciembre 2026",
  "ownerId": "uid_cm_1",
  "collaboratorIds": [],
  "status": "active",
  "health": "on_track",
  "currentStateSummary": "Grilla aprobada hasta el 20/12. Faltan copies de cierre de año.",
  "links": [
    { "label": "Grilla Diciembre", "url": "https://docs.google.com/spreadsheets/d/EXAMPLE_GRID", "kind": "grid_sheet" }
  ],
  "paid": null,
  "organic": {
    "channels": ["instagram", "linkedin"],
    "period": "2026-12",
    "gridSheetUrl": "https://docs.google.com/spreadsheets/d/EXAMPLE_GRID",
    "gridSheetId": "EXAMPLE_GRID",
    "contentPillars": ["educativo", "novedades", "comunidad"],
    "cadence": "3 posts + 4 stories / semana",
    "pendingApprovalsCount": 2
  },
  "openNextStepsCount": 1,
  "suggestedNextStepsCount": 1,
  "highPriorityStepsCount": 0
}
```

**Documento `change`:**

```json
{
  "actorId": "uid_analista_1",
  "actorName": "Ana Analista",
  "platformActorName": "Operador Plataforma",
  "source": "platform_audit",
  "ide": "claude-code",
  "category": "config",
  "summary": "Se extendió fecha de fin de campaña al 30/11 en Meta Ads.",
  "details": "Detectado por revisar-config (regla E04). Confirmado con coordinación."
}
```

**Documento `next_step`:**

```json
{
  "dedupeKey": "pausar-creatividad-a-y-probar-variante-b",
  "title": "Pausar creatividad A y probar variante B en Instagram",
  "rationale": "CTR cayó durante 7 días consecutivos; la variante nueva no recibe entrega en convivencia.",
  "priority": "high",
  "status": "suggested",
  "origin": "ai_suggested",
  "assigneeId": "uid_analista_1",
  "dueDate": "2026-12-28",
  "createdBy": "uid_analista_1",
  "completedBy": null,
  "completedAt": null
}
```

## Related docs

- [Modelo operativo Paid Media y Orgánico](../01_concepts/modelo-operativo-paid-y-organico.md) (`DOC-CONCEPT-002`)
- [Arquitectura de redes-board](../04_architecture/arquitectura-redes-board.md) (`DOC-ARCH-003`)
- [Contrato MCP de redes-board](contrato-mcp-redes-board.md) (`DOC-REF-025`)
- [Contrato UI del Dashboard](contrato-ui-dashboard.md) (`DOC-REF-026`)
