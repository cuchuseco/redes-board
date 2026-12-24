---
id: DOC-REF-026
title: "Contrato UI — Dashboard web de redes-board"
type: reference
status: canonical
owner: cuchu
created: 2026-12-24
updated: 2026-12-24
tags:
  - redes-board
  - ui
  - frontend
  - dashboard
  - react
domain:
  - frontend
  - ux
summary: "Define las rutas, pantallas, filtros, acciones rápidas sin IDE, estados vacíos/error y criterios de diseño del dashboard web en Vite + React."
related:
  - DOC-OV-012
  - DOC-CONCEPT-002
  - DOC-REF-024
  - DOC-REF-025
  - DOC-DESIGN-002
  - DOC-REF-005
keywords:
  - routes
  - board
  - initiative detail
  - settings mcp
  - pat
  - stale filter
priority: high
intended_audience:
  - engineers
  - ai-agents
source_of_truth: true
review_cycle_days: 90
---

# Contrato UI — Dashboard web de redes-board

## Summary

El dashboard web (`apps/web`, Vite + React) permite a cualquier miembro del equipo visualizar sus iniciativas y las de todo el equipo en tiempo real, ejecutar acciones rápidas sin abrir un IDE (editar estado, completar próximos pasos, registrar cambios manuales) y gestionar su Personal Access Token (PAT) para conectar Claude Code, Cursor o Antigravity.

## Scope

**Cubre:** rutas, estructura funcional por pantalla, interacciones mínimas, estados de carga/vacío/error y requisitos transversales de diseño.  
**No cubre:** paleta de colores definitiva, tipografías ni mockups (se definirán con la ficha de marca `DOC-DESIGN-002` / Atelier antes de la Etapa 3).

## Rutas y pantallas

| Ruta | Acceso | Propósito principal |
|------|--------|---------------------|
| `/login` | Público | Google Sign-In y mensajes de cuenta no autorizada/inactiva. |
| `/` | `member` activo | Board principal con vista propia vs equipo y filtros. |
| `/initiatives/:id` | `member` activo | Ficha de iniciativa, próximo pasos y bitácora de cambios. |
| `/clients` | `member` activo | Directorio de clientes con conteo de iniciativas activas y alta rápida. |
| `/settings/mcp` | `member` activo | Emisión/revocación de PAT y snippets de conexión por IDE. |
| `/settings/team` | `admin` | Alta, edición de rol y desactivación de miembros. |

## Detalle funcional por pantalla

### `/login`

- Botón único de ingreso con Google (Firebase Auth).
- Si el usuario autentica en Google pero **no existe** en `members/{uid}`, no cumple el dominio configurado o tiene `active: false`, mostrar mensaje explícito explicando cómo pedir acceso al administrador y botón de cerrar sesión (sin exponer datos del tablero).

### `/` — Board principal

- **Toggle principal:** `"Mis iniciativas"` (default si el usuario tiene ≥ 1 asignada) vs `"Todo el equipo"`.
- **Barra de filtros combinables:**
  - `Vertical`: Todas · Paid Media · Orgánico.
  - `Cliente`: selector con búsqueda.
  - `Estado`: `briefing`, `active`, `paused`, `review`, `closed` (por defecto oculta `closed` salvo selección explícita).
  - `Salud`: `on_track`, `attention`, `blocked`.
  - `Responsable`: selector de miembro.
  - Switch `"Solo sin movimiento (> 7 días)"` (`staleness`).
- **Resumen superior (opcional/compacto):** contadores clicables de *Bloqueadas*, *En atención*, *Sin movimiento > 7d* y *Sugerencias IA pendientes*.
- **Columnas / campos de cada fila o card:** Cliente + Título, badge de vertical (`Paid` / `Orgánico`), responsable, `status` + `health`, último cambio (`summary`, autor y antigüedad relativa; badge visual si > 7 días), contador de próximos pasos abiertos (destacando cuántos son `suggested`), y enlaces rápidos directos (grilla Google Sheets, plan de pauta, reporte Hub).
- **Acción primaria:** botón `"Nueva iniciativa"` para alta directa sin IDE (elegir cliente, vertical, título y campos mínimos).

### `/initiatives/:id` — Detalle de iniciativa

- **Cabecera:** cliente, título, badge de vertical, enlaces rápidos y controles inline para editar `status`, `health`, `ownerId` y `collaboratorIds`.
- **Resumen actual:** muestra `currentStateSummary` editable desde web (con confirmación antes de guardar) y metadatos de última actualización.
- **Bloque específico por vertical:**
  - Si `paid_media`: plataformas, presupuesto + moneda, vigencia (`startDate`–`endDate`), objetivo/KPI, IDs de cuenta y resumen de hallazgos de `revisar-config` (bloqueantes/altas/medias).
  - Si `social_organic`: canales, período (`YYYY-MM`), botón prominente **"Abrir grilla en Google Sheets"**, pilares de contenido, cadencia y contador de aprobaciones pendientes.
- **Panel de Próximos Pasos (`next_steps`):**
  - Diferencia visual obligatoria entre badge **`Sugerido por IA`** (`origin == "ai_suggested"`) y **`Confirmado / Humano`**.
  - Acciones de 1 clic: `Aceptar`, `Completar`, `Descartar`, cambiar `prioridad`, `responsable` o `fecha`.
  - Formulario compacto `"Agregar paso manual"` (`origin: "human"`, `status: "accepted"`).
  - Filtro colapsable para ver pasos ya cerrados (`done` / `dismissed`).
- **Timeline de Cambios (`changes`):**
  - Lista cronológica descendente con fecha/hora, `actorName` (y `platformActorName` si `source == "platform_audit"`), badge de origen (`mcp_agent` + IDE, `web_ui`, `platform_audit`), categoría, `summary` y `details` desplegable.
  - Filtros por categoría y origen.
  - Formulario `"Registrar cambio manual"` (`source: "web_ui"`, `ide: "web"`).

### `/clients` — Directorio de clientes

- Listado con nombre, `clientId`, link a Drive, link/ID de `hub-reportes` y cantidad de iniciativas activas por vertical.
- Alta y edición rápida de clientes desde modal/drawer.

### `/settings/mcp` — Conexión con IDEs y PAT

- Listado de tokens activos del usuario (`label`, `prefix`, `createdAt`, `lastUsedAt`, `expiresAt`) con botón **Revocar**.
- Formulario `"Generar nuevo token"` (etiqueta + vencimiento opcional): muestra el PAT **una sola vez** con botón copiar y advertencia de que no volverá a mostrarse.
- Pestañas con snippets listos para copiar para **Claude Code**, **Cursor** y **Antigravity** (referenciados a `DOC-REF-025`).

### `/settings/team` (solo `admin`)

- Lista de `members` con rol (`admin`, `paid`, `organic`) y estado (`active`).
- Alta por UID/email y desactivación inmediata (nunca borrado duro, para conservar el historial de cambios).

## Estados vacíos, carga y errores

- **Carga inicial:** skeletons en tabla/ficha sin parpadeo de layout.
- **"Mis iniciativas" vacío:** mostrar mensaje útil con botón `"Ver todo el equipo"` y `"Nueva iniciativa"`.
- **Filtros sin resultados:** botón `"Limpiar filtros"`.
- **Error de red o permiso:** mensaje claro en español con acción de reintentar (nunca pantallas en blanco ni stack traces).

## Requisitos de diseño y accesibilidad

- Antes de implementar el sistema visual en Etapa 3, crear la ficha de marca siguiendo `DOC-DESIGN-002` (`marca-proyecto.md`) y definir tokens de diseño consistentes.
- Navegación por teclado y contraste mínimo AA en badges de `health`, `status`, `staleness` y `Sugerido por IA`.
- Nunca depender solo del color para distinguir `on_track` / `attention` / `blocked` (siempre acompañar con texto/ícono).

## Related docs

- [redes-board — Visión general y roadmap](../00_overview/redes-board-overview.md) (`DOC-OV-012`)
- [Modelo de datos Firestore](modelo-datos-firestore.md) (`DOC-REF-024`)
- [Contrato MCP de redes-board](contrato-mcp-redes-board.md) (`DOC-REF-025`)
- [Ficha de marca del proyecto](marca-proyecto.md) (`DOC-DESIGN-002`)
