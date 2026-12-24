---
version: 1
mode: consumer
framework_version: "2.2.2"
source:
  remote: dt-upstream
  ref: main
preserve_paths: []
---

# Upstream El DT

- **`mode: consumer`** — proyecto propio que recibe avisos de release en `/actualizar` y se actualiza con `/actualizar-dt`.
- **`framework_version`** — semver del framework DT incorporado (`2.2.2`). No es la versión de la app: `/guardar` nunca la copia a `VERSION` ni a `package.json`.
- **`preserve_paths`** — rutas extra que `/actualizar-dt` no debe pisar (docs de producto, etc.).
