---
id: DOC-GUIDE-010
title: "Integración de agentes — Paid Media y Redes Orgánicas"
type: guide
status: canonical
owner: cuchu
created: 2026-12-24
updated: 2026-12-24
tags:
  - redes-board
  - guide
  - paid-media
  - social-organic
  - skills
  - google-sheets
domain:
  - operations
  - integrations
summary: "Guía operativa para conectar conversaciones de Paid Media (paid-media-manager2) y grillas en Google Sheets de Redes Orgánicas con redes-board-mcp desde cualquier IDE."
related:
  - DOC-OV-012
  - DOC-CONCEPT-002
  - DOC-REF-024
  - DOC-REF-025
  - DOC-REF-026
keywords:
  - sync-board
  - organico-alta
  - organico-revisar
  - paid-media-manager2
  - revisar-config
  - google sheets
priority: high
intended_audience:
  - engineers
  - analysts
  - ai-agents
source_of_truth: true
review_cycle_days: 90
---

# Integración de agentes — Paid Media y Redes Orgánicas

## Summary

Esta guía explica cómo los agentes de IA en Claude Code, Cursor o Antigravity alimentan `redes-board` a través de `redes-board-mcp`: para **Paid Media** reutilizando los artefactos de `paid-media-manager2` y para **Redes Sociales Orgánicas** leyendo las grillas de **Google Sheets** del equipo.

## Purpose

Permitir la implementación del paquete `skills-pack/` (Etapa 4) y el onboarding del equipo con reglas consistentes y sin fricción.

## Scope

**Cubre:** mapeo de datos desde `paid-media-manager2` y Google Sheets hacia las tools MCP, diseño de los 3 skills portables iniciales, estrategia de importación inicial (seed) y errores frecuentes.  
**No cubre:** implementación del servidor MCP (`DOC-REF-025`) ni pasos de despliegue de Firebase.

## Prerequisitos

1. Tener cuenta activa en `members/{uid}` y acceso al dashboard web de `redes-board`.
2. Generar un PAT en `/settings/mcp` y configurar el servidor `redes-board` en el IDE según `DOC-REF-025`.
3. Validar la conexión ejecutando `whoami` desde el agente.
4. Para Redes Orgánicas: tener conectado el lector de Google Sheets en el IDE del operador.

## Flujo 1 — Paid Media (`paid-media-manager2` → `redes-board-mcp`)

El flujo existente de `paid-media-manager2` **no** se reemplaza: `cliente.yaml`, `brief.md`, `analisis.md` y `auditoria-AAAA-MM-DD.md` siguen viviendo en el entorno del analista. Al cerrar una sesión relevante, el agente sincroniza un resumen estructurado hacia el tablero.

| Artefacto origen en `paid-media-manager2` | Tool MCP destino | Mapeo clave |
|-------------------------------------------|------------------|-------------|
| `clientes/<slug>/cliente.yaml` | `upsert_client` | `clientId = <slug>`, `name = nombre`, `hubClientId = hub.client_id`. |
| `campanas/<AAAA-MM-slug>/brief.md` | `upsert_initiative` | `vertical = "paid_media"`, `slug = <AAAA-MM-slug>`, `paid.platforms`, `paid.budget`, `paid.currency`, `paid.startDate`/`endDate`, `paid.adAccountIds`, `paid.externalCampaignIds`, `links` (planillas y Hub). |
| `analisis.md` o cierre de período | `log_change` + `sync_next_steps` | `category = "analysis"`, `summary` con hallazgo principal (sin PII), próximos pasos con `origin = "ai_suggested"`. |
| `auditoria-AAAA-MM-DD.md` (`revisar-config`) | `upsert_initiative` + `log_change` | Actualiza `paid.auditSummary` (bloqueantes/altas/medias); cada cambio detectado en plataforma (ej. regla `E04`) entra como `Change` con `source = "platform_audit"` y `platformActorName`. |

**Secuencia del skill compartido `/sync-board`:**

1. **Leer estado actual:** llamar `get_initiative` (si ya existe) para conocer `status`, `health`, último cambio y `next_steps` vigentes.
2. **Armar propuesta (diff):** resumir en 5–8 líneas qué campos de la ficha cambian, qué entrada(s) se agregarán a `changes` y qué `next_steps` se proponen.
3. **Pedir confirmación humana (1 línea):** no ejecutar ninguna mutación hasta que la persona confirme.
4. **Persistir y reportar:** ejecutar `upsert_client` (si aplica), `upsert_initiative`, `log_change` y `sync_next_steps`, y devolver el link directo a `/initiatives/<initiativeId>` en el dashboard.

**Importación inicial (seed):** correr una única vez un inventario guiado de las campañas activas en `paid-media-manager2` para poblar `clients/` e `initiatives/` iniciales, revisando con el operador cuáles están `active` y cuáles ya pasaron a `closed` (sin importar filas de planillas de contactos ni `datos/`).

## Flujo 2 — Redes Sociales Orgánicas (Google Sheets → `redes-board-mcp`)

El equipo de Orgánico mantiene sus grillas en Google Sheets. La integración con agentes replica la lógica de Paid Media, adaptada al ciclo mensual de contenido:

| Skill portable | Cuándo se usa | Qué hace el agente | Tools MCP que invoca |
|----------------|---------------|--------------------|----------------------|
| **`/organico-alta`** | Al dar de alta un cliente o abrir un nuevo ciclo mensual (ej. `org-2026-12`). | Pide cliente, canales (IG, TikTok, LinkedIn, etc.), período, URL de la grilla de Google Sheets, pilares editoriales y cadencia; verifica lectura de la planilla y propone la ficha. | `upsert_client`, `upsert_initiative` (`vertical: "social_organic"`), `log_change` (`category: "brief"`). |
| **`/organico-revisar`** | En la revisión semanal de grilla o cierre mensual. | Lee la grilla de Google Sheets (estado de piezas, aprobaciones pendientes, fechas próximas) sin copiar datos personales; resume avances/bloqueos con la persona y propone próximos pasos. | `get_initiative` + `/sync-board` al final (`log_change` con `category: "grid"` o `"analysis"`, `sync_next_steps`). |
| **`/sync-board`** | Al cerrar cualquier conversación de Paid u Orgánico. | Igual que en Paid Media: diff → OK humano → persistir. | `upsert_initiative`, `log_change`, `sync_next_steps`. |

**Adopción gradual recomendada para Orgánico:**
- Arrancar con 1–2 personas piloto usando el IDE + `/organico-alta` + `/organico-revisar`.
- El resto del equipo de Orgánico puede usar directamente el dashboard web para consultar estado, marcar próximos pasos como completados y registrar cambios manuales mientras se familiariza con el IDE.

## Validación y errores comunes

| Síntoma | Causa probable | Solución |
|---------|----------------|----------|
| `UNAUTHENTICATED` al correr `whoami` | PAT mal copiado, revocado o variable de entorno no cargada en el IDE. | Regenerar PAT en `/settings/mcp` y reiniciar el IDE tras actualizar la config. |
| `NOT_FOUND` en `upsert_initiative` | El `clientId` todavía no fue creado en `clients/`. | Ejecutar primero `upsert_client`. |
| `CONFLICT` al actualizar una iniciativa | Se intentó cambiar `vertical` de una iniciativa existente. | Verificar el `slug` (usar prefijo `org-` para Orgánico si el cliente también tiene Paid). |
| Un próximo paso cerrado no aparece actualizado | Ya está en `done` o `dismissed` (protección de `sync_next_steps`). | Crear un paso nuevo con un `dedupeKey` distinto si corresponde volver a trabajarlo. |
| Riesgo de filtrar PII desde Sheets | Una pestaña de la planilla contiene leads/contactos o comentarios privados. | Leer solo columnas de planificación/métricas agregadas y aplicar `DOC-CONCEPT-002` regla 5 antes de enviar al MCP. |

## Related docs

- [redes-board — Visión general y roadmap](../00_overview/redes-board-overview.md) (`DOC-OV-012`)
- [Modelo operativo Paid Media y Orgánico](../01_concepts/modelo-operativo-paid-y-organico.md) (`DOC-CONCEPT-002`)
- [Contrato MCP de redes-board](../03_reference/contrato-mcp-redes-board.md) (`DOC-REF-025`)
- [Contrato UI del Dashboard](../03_reference/contrato-ui-dashboard.md) (`DOC-REF-026`)
