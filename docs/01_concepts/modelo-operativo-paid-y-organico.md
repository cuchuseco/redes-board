---
id: DOC-CONCEPT-002
title: "Modelo operativo — Paid Media y Redes Orgánicas"
type: concept
status: canonical
owner: cuchu
created: 2026-12-24
updated: 2026-12-24
tags:
  - redes-board
  - concept
  - domain-model
  - paid-media
  - social-organic
domain:
  - product
  - marketing
summary: "Define las entidades de negocio de redes-board, las convergencias y diferencias entre Paid Media y Redes Sociales Orgánicas, los ciclos de estado/salud y las invariantes que protegen la trazabilidad."
related:
  - DOC-OV-012
  - DOC-ARCH-003
  - DOC-REF-024
  - DOC-REF-025
  - DOC-GLOSS-001
keywords:
  - initiative
  - vertical
  - change log
  - next step
  - staleness
  - append-only
  - attribution
priority: high
intended_audience:
  - engineers
  - ai-agents
source_of_truth: true
review_cycle_days: 90
---

# Modelo operativo — Paid Media y Redes Orgánicas

## Summary

`redes-board` modela el trabajo de Paid Media y Redes Sociales Orgánicas bajo un mismo concepto núcleo: la **iniciativa (`Initiative`)**. Ambas verticales comparten responsable, colaboradores, estado, salud, bitácora append-only de cambios (`Change`) y próximos pasos (`NextStep`), mientras conservan bloques específicos para sus datos propios (presupuesto/vigencia en Paid; canales/grilla de Google Sheets en Orgánico).

## Purpose

Establecer el modelo mental y las reglas de negocio invariantes antes de escribir código, para que backend, MCP, interfaz web y skills de agentes compartan exactamente la misma semántica.

## Scope

**Cubre:**
- Definición de negocio de las 5 entidades núcleo.
- Qué comparten y en qué difieren `paid_media` y `social_organic`.
- Estados (`status`), señales de salud (`health`) y alerta de `staleness`.
- Invariantes obligatorias de trazabilidad, seguridad y relación con `hub-reportes`.

**No cubre:**
- Tipos exactos de Firestore, índices ni Security Rules (ver `DOC-REF-024`).
- Flujos de skills paso a paso (ver `DOC-GUIDE-010`).

## Entidades núcleo

| Entidad | Qué representa | Relación |
|---------|----------------|----------|
| **Member** | Persona del equipo autorizada a usar el tablero web y/o el MCP remoto (3 a 10 miembros). | Es `owner` o `collaborator` de iniciativas y autor verificado de cambios. |
| **Client** | Cliente o cuenta gestionada (ej. `alpi-emae`). | Agrupa una o más iniciativas de Paid y/o Orgánico. |
| **Initiative** | Unidad operativa rastreable en el tablero: una campaña de Paid Media o una cuenta/período de Redes Orgánicas. | Pertenece a un `Client` y a una `vertical`. |
| **Change** | Hecho registrado en la línea de tiempo (modificación de brief, ajuste en Meta Ads, cambio de grilla, análisis o decisión). | Subcolección estrictamente append-only de una `Initiative`. |
| **NextStep** | Acción futura pendiente, ya sea propuesta por IA o creada por una persona. | Subcolección de una `Initiative` con ciclo de aprobación y cierre. |

## Convergencia y diferencias entre verticales

El equipo comparte un único tablero porque los coordinadores y analistas necesitan ver el estado completo por cliente sin saltar entre sistemas. Sin embargo, forzar exactamente los mismos campos en ambas verticales degradaría la experiencia.

| Dimensión | Núcleo compartido | `paid_media` | `social_organic` |
|-----------|-------------------|--------------|------------------|
| **Unidad típica** | `Initiative` con `clientId` + `slug` | Campaña con inicio/fin o `always-on` | Cuenta/ciclo mensual (ej. `2026-12`) |
| **Fuente operativa principal** | Conversación con agente + web | `brief.md`, `analisis.md`, `revisar-config`, Ads MCPs | **Grilla en Google Sheets** + notas de equipo |
| **Bloque específico** | `currentStateSummary`, `links[]` | Plataformas, presupuesto, moneda, vigencia, cuentas/IDs de campaña, resumen de auditoría | Canales (IG, TikTok, LinkedIn, etc.), período, URL de grilla, pilares de contenido, cadencia, aprobaciones pendientes |
| **Alerta típica** | `staleness` (> 7 días sin movimiento) | Hallazgos bloqueantes/altos de `revisar-config` o presupuesto vencido | Piezas pendientes de aprobación o grilla sin actualizar |

## Estados, salud y staleness

Cada `Initiative` separa **etapa del ciclo de vida (`status`)** de **situación operativa (`health`)**:

- **`status`:**
  - `briefing`: en definición de objetivos, cuentas o grilla inicial.
  - `active`: en curso / pautando / publicando.
  - `paused`: detenida temporalmente por decisión interna o del cliente.
  - `review`: en cierre, auditoría o esperando definición/aprobación externa.
  - `closed`: finalizada; permanece visible para consulta histórica.
- **`health`:**
  - `on_track`: avanza según plan, sin bloqueos conocidos.
  - `attention`: requiere seguimiento cercano (ej. desvío de costo, advertencias medias, aprobaciones atrasadas).
  - `blocked`: detenida por dependencia crítica (ej. anuncio rechazado sin reemplazo, acceso caído, grilla sin aprobar).

**Regla de `staleness`:** una iniciativa con `status` en `active`, `briefing` o `review` cuyo `lastChangeAt` tenga más de **7 días** (configurable como parámetro de filtro en UI/MCP) se marca visualmente como *"sin movimiento"*. No bloquea ninguna operación ni cambia automáticamente el `health`; es una señal preventiva contra el tablero desactualizado.

## Invariantes y reglas de negocio

1. **Bitácora `changes` estrictamente append-only:** una vez registrado un cambio, no se edita ni se elimina. Si hubo un error, se agrega una nueva entrada aclaratoria. Esto preserva la confianza histórica del equipo.
2. **Atribución verificada del actor:** `actorId` y `actorName` se resuelven siempre del lado servidor a partir de la sesión autenticada (Google Sign-In en web o Personal Access Token en MCP). Ningún cliente puede declarar que actuó en nombre de otro miembro. Cuando un cambio proviene de una auditoría de plataforma (`source: "platform_audit"`, ej. historial de Meta Ads detectado por `revisar-config`), `actorId` identifica al miembro que ejecutó la auditoría y `platformActorName` guarda el nombre reportado por la plataforma.
3. **Separación explícita entre hecho y sugerencia de IA:** un análisis conversacional puede proponer acciones que el equipo aún no aprobó. Por eso `NextStep` distingue su origen (`ai_suggested` vs `human`) y su estado (`suggested` → `accepted` → `done` o `dismissed`). Ningún agente debe marcar un paso como `done` sin confirmación humana.
4. **Convivencia con `hub-reportes` y Drive:** `redes-board` es el tablero **operativo interno** (estado, cambios, responsables, próximos pasos). `hub-reportes` sigue siendo la herramienta de **reportes hacia clientes**. Se vinculan mediante `Client.hubClientId` y `Initiative.links[]` con `kind: "hub_report"` o `"drive"`.
5. **Política cero PII y cero secretos:** nunca se almacenan datos personales de leads/contactos (nombres, teléfonos, emails, filas de formularios), contraseñas ni tokens de plataformas publicitarias. Solo métricas agregadas, resúmenes operativos y enlaces.

## Conceptos asociados

- `Initiative`, `Vertical`, `Change`, `NextStep`, `Staleness`, `Hub de Reportes` (ver `DOC-GLOSS-001`).

## FAQs y edge cases

- **¿Qué pasa si una campaña de Paid se extiende sin crear carpeta nueva en `paid-media-manager2`?**
  Se mantiene la misma `Initiative` (mismo `clientId + slug`), se actualiza `paid.endDate`, `paid.budget` y `currentStateSummary`, y se registra un `Change` con `category: "config"` o `"budget"` documentando la extensión.
- **¿Cómo se registra un cambio hecho directo en Meta Ads o en la grilla sin pasar por el chat?**
  En Paid, cuando alguien corre `/revisar-config` y luego sincroniza, se registra con `source: "platform_audit"` y `platformActorName`. En Orgánico (o Paid manual), cualquier miembro puede usar "Registrar cambio manual" en la web (`source: "web_ui"`).
- **¿Qué ocurre si un miembro deja el equipo?**
  Se desactiva (`members/{uid}.active = false`) y se revocan sus tokens MCP. Sus registros históricos en `changes` permanecen intactos con su `actorName`; sus iniciativas abiertas pueden reasignarse desde la web a otro `ownerId`.

## Related docs

- [redes-board — Visión general y roadmap](../00_overview/redes-board-overview.md) (`DOC-OV-012`)
- [Modelo de datos Firestore](../03_reference/modelo-datos-firestore.md) (`DOC-REF-024`)
- [Contrato MCP de redes-board](../03_reference/contrato-mcp-redes-board.md) (`DOC-REF-025`)
- [Glosario de redes-board](../07_glossary/glosario-redes-board.md) (`DOC-GLOSS-001`)
