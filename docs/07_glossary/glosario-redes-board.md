---
id: DOC-GLOSS-001
title: "Glosario y taxonomía de redes-board"
type: glossary
status: canonical
owner: cuchu
created: 2026-12-24
updated: 2026-12-24
tags:
  - redes-board
  - glossary
  - taxonomy
domain:
  - glossary
summary: "Define los términos oficiales, enums de dominio y alias permitidos de redes-board para evitar ambigüedad entre humanos, documentación y agentes IA."
related:
  - DOC-OV-012
  - DOC-CONCEPT-002
  - DOC-REF-024
  - DOC-REF-025
keywords:
  - glosario
  - initiative
  - vertical
  - staleness
  - pat
  - hub-reportes
  - grilla
priority: medium
intended_audience:
  - engineers
  - ai-agents
source_of_truth: true
review_cycle_days: 90
---

# Glosario y taxonomía de redes-board

## Summary

Este glosario fija el vocabulario canónico de `redes-board`. Cuando existan sinónimos coloquiales (por ejemplo "campaña" o "cuenta orgánica"), la documentación técnica y el código deben usar el identificador oficial de la primera columna.

## Términos

| Término | Definición | Alias / notas |
|---------|------------|---------------|
| **`Initiative`** | Unidad operativa rastreable en el tablero. Puede ser una campaña de Paid Media o una cuenta/período de Redes Sociales Orgánicas. | Alias coloquial: campaña (Paid), cuenta/mes (Orgánico). ID determinístico: `<clientId>__<slug>`. |
| **`Vertical`** | Disciplina a la que pertenece una `Initiative`. Valores válidos: `paid_media` o `social_organic`. | Determina qué bloque específico (`paid` u `organic`) aplica. |
| **`Client`** | Marca, artista o institución para la que trabaja el equipo. Identificado por `clientId` en slug (`^[a-z0-9-]+$`). | Puede coincidir con la carpeta de `clientes/<slug>/` en `paid-media-manager2`. |
| **`Member`** | Persona del equipo autorizada en `members/{uid}` para acceder al dashboard web y emitir tokens MCP. | Roles: `admin`, `paid`, `organic`. |
| **`Change`** | Entrada inmutable (append-only) en la bitácora de una `Initiative` que registra un hecho confirmado, análisis o auditoría. | Siempre incluye autor verificado (`actorId`, `actorName`) y origen (`source`). |
| **`NextStep`** | Acción futura vinculada a una `Initiative`, con prioridad y estado (`suggested`, `accepted`, `done`, `dismissed`). | Distingue `origin: "ai_suggested"` de `origin: "human"`. |
| **`Health`** | Semáforo operativo de una iniciativa: `on_track`, `attention` o `blocked`. | Independiente de `status` (etapa del ciclo de vida). |
| **`Staleness`** | Señal preventiva que marca iniciativas abiertas (`briefing`, `active`, `review`) sin cambios hace más de `N` días (default: 7). | Se expresa en UI como *"sin movimiento"*. No altera `health`. |
| **Grilla** | Planilla de Google Sheets donde el equipo de Redes Orgánicas planifica, revisa y aprueba piezas de contenido. | Se vincula en `organic.gridSheetUrl` y en `links[]` (`kind: "grid_sheet"`). |
| **`PAT`** | Personal Access Token (`rb_<random>`) emitido desde `/settings/mcp` para autenticar un IDE contra el MCP remoto. | En Firestore solo se persiste su hash SHA-256 (`api_tokens/{tokenHash}`). |
| **MCP remoto (`Streamable HTTP`)** | Servidor `redes-board-mcp` expuesto por HTTPS (`POST /mcp`) en Cloud Functions v2 para clientes MCP compatibles. | No confundir con servidores MCP locales por `stdio`. |
| **Hub de Reportes (`hub-reportes`)** | Sistema externo existente usado para publicar reportes hacia clientes finales. | Distinto de `redes-board` (tablero operativo **interno**). Se enlaza por `hubClientId` y `links[]`. |
| **`revisar-config`** | Skill y motor de auditoría de configuración de `paid-media-manager2` que detecta desvíos y cambios directos en plataformas publicitarias. | Alimenta entradas `Change` con `source: "platform_audit"` y `platformActorName`. |

## Related docs

- [redes-board — Visión general y roadmap](../00_overview/redes-board-overview.md) (`DOC-OV-012`)
- [Modelo operativo Paid Media y Orgánico](../01_concepts/modelo-operativo-paid-y-organico.md) (`DOC-CONCEPT-002`)
- [Modelo de datos Firestore](../03_reference/modelo-datos-firestore.md) (`DOC-REF-024`)
- [Contrato MCP de redes-board](../03_reference/contrato-mcp-redes-board.md) (`DOC-REF-025`)
