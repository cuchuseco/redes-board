# redes-board

**v0.2.0**

Proyecto gestionado con el framework **El DT** (`framework_version: 2.2.2`, modo `consumer`, postura `team`, uso `app`).

## Arranque rápido

- Puerta de entrada para agentes IA: [AGENTS.md](AGENTS.md)
- Brief del proyecto: [vitals/charter/proyecto.md](vitals/charter/proyecto.md)
- Equipo y agentes: [vitals/config/roster.yaml](vitals/config/roster.yaml)
- Documentación: [docs/README.md](docs/README.md)

## Documentación del proyecto

- Visión general y roadmap: [docs/00_overview/redes-board-overview.md](docs/00_overview/redes-board-overview.md) (`DOC-OV-012`)
- Arquitectura (Firebase + MCP remoto): [docs/04_architecture/arquitectura-redes-board.md](docs/04_architecture/arquitectura-redes-board.md) (`DOC-ARCH-003`)
- Modelo de datos Firestore: [docs/03_reference/modelo-datos-firestore.md](docs/03_reference/modelo-datos-firestore.md) (`DOC-REF-024`)
- Contrato MCP (`redes-board-mcp`): [docs/03_reference/contrato-mcp-redes-board.md](docs/03_reference/contrato-mcp-redes-board.md) (`DOC-REF-025`)

## Qué trae

- **v0.2.0:** monorepo npm (`packages/shared`, `functions`, `apps/web`, `skills-pack`), esquemas Zod/TS compartidos, Firestore Rules e índices compuestos, servidor MCP remoto Streamable HTTP (`POST /mcp` con 9 tools) y auth por PAT revocable — todo verificado contra emulador local. Historial completo en [CHANGELOG.md](CHANGELOG.md).

## Ritual diario

`/actualizar` → `/yo` → trabajar → `/guardar`

- Actualizaciones del framework DT: `/actualizar-dt` (remoto `dt-upstream`).
- Propuestas de aprendizaje y mejoras: `vitals/memory/inbox/` (se aprueban antes de editar protocolos).
