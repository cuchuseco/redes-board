---
id: DOC-DEC-008
title: "ADR-008: Firebase + MCP remoto con PAT sin acoplamiento a repos Git"
type: decision
status: canonical
owner: cuchu
created: 2026-12-24
updated: 2026-12-24
tags:
  - adr
  - redes-board
  - firebase
  - mcp
  - auth
domain:
  - architecture
  - decisions
summary: "Registra la decisión de construir redes-board sobre Firebase + MCP remoto Streamable HTTP autenticado con Personal Access Tokens revocables, manteniendo las fuentes externas en el IDE del usuario en v1."
related:
  - DOC-OV-012
  - DOC-ARCH-003
  - DOC-REF-024
  - DOC-REF-025
  - DOC-REF-005
keywords:
  - adr
  - firebase
  - streamable http
  - pat
  - git
  - multi-ide
priority: high
intended_audience:
  - engineers
  - ai-agents
source_of_truth: true
review_cycle_days: 90
---

# ADR-008: Firebase + MCP remoto con PAT sin acoplamiento a repos Git

## Summary

Para soportar un equipo de 3 a 10 personas (Paid Media + Redes Orgánicas) trabajando en múltiples IDEs sin depender de repositorios Git compartidos, `redes-board` adopta **Firebase** como plataforma central, un **MCP Server remoto (Streamable HTTP)** en Cloud Functions v2, **Personal Access Tokens (PAT)** revocables para autenticar agentes en v1, y consumo de fuentes externas (Meta/Google Ads/Sheets) del lado del IDE del usuario.

## Contexto

- El equipo de Paid Media ya opera con `paid-media-manager2` y múltiples IDEs (Claude Code, Cursor, Antigravity).
- El equipo de Redes Sociales Orgánicas (que hoy gestiona grillas en Google Sheets) no usa actualmente IDE ni Git, pero puede adoptar agentes IA de forma gradual y requiere además acciones rápidas en un navegador.
- El usuario confirmó explícitamente evitar dependencias entre repositorios del equipo y alinear la infraestructura a Firebase + MCP propio (`DOC-REF-005`).

## Decisión

1. **Plataforma central en Firebase:** Firebase Auth (Google Sign-In), Cloud Firestore, Firebase Hosting y Cloud Functions v2 (Node.js LTS).
2. **Integración multi-IDE vía MCP remoto (Streamable HTTP):** endpoint HTTPS único (`/mcp`) que funciona de forma idéntica en Claude Code, Cursor, Antigravity u otros clientes MCP compatibles, sin instalación local ni repos que mantener.
3. **Autenticación MCP v1 con Personal Access Tokens (PAT):** cada miembro genera su propio token desde `/settings/mcp`; en Firestore se guarda únicamente su hash SHA-256 (`api_tokens/{tokenHash}`) y se puede revocar al instante.
4. **Fuentes externas consumidas desde el IDE en v1:** los conectores de Meta Ads, Google Ads, GA4 y Google Sheets viven en la sesión del IDE de cada operador. `redes-board` recibe estado, bitácora y próximos pasos sin almacenar credenciales OAuth de terceros.

## Alternativas consideradas

| Alternativa | Por qué se descartó |
|-------------|---------------------|
| **A. Estado en Git (`estado.yaml` + dashboard estático)** | Genera conflictos de merge entre miembros, no es en tiempo real y impone alta fricción técnica (Git/PR) al equipo de Redes Orgánicas. |
| **B. MCP local (`stdio`) distribuido por paquete/repo** | Obliga a instalar Node/binarios, actualizar versiones en cada máquina y mantener configuración distinta en Windows/macOS. |
| **C. OAuth 2.1 completo para MCP en v1** | Añade complejidad significativa (authorization server, dynamic client registration, refresh flows) desproporcionada para un equipo interno de 3–10 personas. Queda como evolución posible si escala. |
| **D. Ingesta server-side directa de APIs sociales orgánicas (Meta Graph, TikTok, LinkedIn)** | Permisos restringidos/pagos y gestión pesada de secretos por cliente que retrasarían el MVP. El equipo ya trabaja con grillas en Google Sheets. |

## Consecuencias

**Positivas:**
- Cero conflictos de merge y visibilidad compartida en tiempo real para Paid y Orgánico.
- Onboarding rápido a cualquier IDE: pegar URL + PAT.
- Superficie de seguridad reducida: sin tokens de Meta/Google de clientes en el backend.
- Alineación total con el stack default del DT (`DOC-REF-005`).

**Trade-offs y mitigaciones:**
- *Costo/gestión mínima de infraestructura Firebase:* bajo para 3–10 usuarios (cae mayormente en capas gratuitas / Blaze mínimo).
- *Riesgo de filtración de un PAT:* mitigado mostrando el token una sola vez, guardando solo SHA-256, habilitando revocación inmediata desde `/settings/mcp` y soportando `expiresAt` opcional.
- *Dependencia de que el operador confirme la sincronización en el IDE:* mitigada con el skill `/sync-board` de 1 confirmación, edición rápida en web y alertas de `staleness`.

## Fecha

2026-12-24

## Related docs

- [redes-board — Visión general y roadmap](../00_overview/redes-board-overview.md) (`DOC-OV-012`)
- [Arquitectura de redes-board](../04_architecture/arquitectura-redes-board.md) (`DOC-ARCH-003`)
- [Contrato MCP de redes-board](../03_reference/contrato-mcp-redes-board.md) (`DOC-REF-025`)
- [Stack web canónico del DT](../03_reference/web-stack-default.md) (`DOC-REF-005`)
