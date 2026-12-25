---
id: DOC-DESIGN-003
title: "redes-board — Ficha de marca"
type: reference
status: draft
owner: cuchu
created: 2026-12-25
updated: 2026-12-25
tags:
  - brand
  - redes-board
  - design
summary: "Identidad visual base (modo Operate, sobria y legible) para el dashboard operativo redes-board; tokens CSS en apps/web/src/styles/tokens.css."
related:
  - DOC-DESIGN-002
  - DOC-REF-026
  - DOC-OV-012
keywords:
  - marca
  - paleta
  - tipografia
  - tokens
  - redes-board
priority: high
intended_audience:
  - engineers
  - ai-agents
source_of_truth: true
review_cycle_days: 90
---

# redes-board — Ficha de marca

Estado de la ficha: `draft`. Pasá a `active` cuando el equipo confirme que con estos valores se puede defender la marca.

Fuente: propuesta inicial para Etapa 3 (`DOC-REF-026`), modo **Operate** (tablero operativo interno de uso diario). Los valores ejecutables viven centralizados en `apps/web/src/styles/tokens.css`.

## Identidad

| Campo | Valor |
|-------|-------|
| Nombre | `redes-board` |
| Promesa | Un único tablero operativo para Paid Media y Redes Orgánicas, actualizado desde cualquier IDE o la web. |
| Para quién | Equipo interno de 3–10 personas (analistas Paid Media, equipo Orgánico y coordinación). |
| Tono | Directo, operativo, claro, sin jerga innecesaria ni adornos. Siempre español rioplatense neutro consistente con el proyecto. |
| Tagline | pendiente |

## Color

Paleta contenida (`Restrained` Operate mode) con contraste mínimo AA (≥ 4.5:1) en texto y badges. Todo estado semántico acompaña color con texto e ícono.

| Rol | Valor | Uso |
|-----|-------|-----|
| Primario (acento) | `#1D4ED8` (hover `#1E40AF`, soft `#EFF6FF`, ink `#1E3A8A`) | Acciones primarias, foco, selección activa, vertical Paid Media |
| Fondo / Canvas | `#F5F7FA` | Fondo principal del área de contenido |
| Sidebar / Superficie secundaria | `#EEF1F6` | Navegación lateral y barras de contexto |
| Superficie / Panel | `#FFFFFF` (sutil `#F8FAFC`) | Tablas, paneles y diálogos |
| Neutros de texto | Primario `#0F172A` · Secundario `#475569` · Muted `#64748B` | Jerarquía tipográfica y metadatos |
| Vertical Orgánico | `#0F766E` / fondo `#F0FDFA` | Badge y diferenciación de `social_organic` |
| Salud `on_track` | `#047857` / fondo `#ECFDF5` | Estado operativo normal |
| Salud `attention` | `#B45309` / fondo `#FFFBEB` | Requiere seguimiento |
| Salud `blocked` | `#B91C1C` / fondo `#FEF2F2` | Detenido / crítico |
| Sugerido por IA | `#6D28D9` / fondo `#F5F3FF` | Próximos pasos con `origin: "ai_suggested"` |
| Sin movimiento (> 7d) | `#C2410C` / fondo `#FFF7ED` | Alerta preventiva de `staleness` |
| Prohibidos | Gradientes decorativos, halos de color, badges sin texto/ícono, bordes laterales de color > 1px | Consistencia Operate mode |

## Tipografía

| Uso | Fuente |
|-----|--------|
| Display / UI / Body | `Inter` (400, 500, 600, 700), fallback `system-ui, -apple-system, sans-serif`. Escala fija en `rem` (ratio ~1.125–1.2). |
| Código / Datos técnicos | `JetBrains Mono` (400, 500), fallback `ui-monospace, monospace`. Solo para slugs, prefijos PAT, IDs de campaña/cliente y snippets MCP. |
| Dónde vive | Cargada con `display=swap` en `apps/web/index.html` y referenciada en `apps/web/src/styles/tokens.css`. |

## Assets

Guardalos en `docs/03_reference/marca/` y enlazá el path.

| Asset | Path |
|-------|------|
| Logo | pendiente (provisional: isotipo SVG geométrico minimalista en `apps/web/src/components/Icons.tsx`) |
| Brandbook | pendiente |
| Otros | pendiente |

## Prohibiciones

- No usar solo color para comunicar `health`, `status`, `staleness` o `Sugerido por IA`.
- No mezclar emojis ni glyphs unicode como sistema de íconos; usar `Icons.tsx`.
- No usar `border-left` / `border-right` de color > 1px en cards, filas o callouts.
- No aplicar fuentes display o fluid typography (`clamp`) en tablas, controles o formularios.

## Pendiente

- Confirmación de logo definitivo y tagline si el equipo decide adoptarlos.
- Revisión del estado de la ficha (`draft` → `active`) tras feedback visual sobre el tablero funcionando.
