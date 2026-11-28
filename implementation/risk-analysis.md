# Análisis de Riesgos de Implementación

| Riesgo de Proyecto / Ejecución | Impacto | Probabilidad | Plan de Contingencia |
| :--- | :--- | :--- | :--- |
| **Complejidad excesiva en el WAL de `CommerceCoordinatorDO`** | Alto | Media | Mantener la máquina de estados del WAL acotada a 3 pasos deterministas (Stock → Venta → Caja) y cubrirla con pruebas de inyección de fallos antes de construir la UI. |
| **Fricción en pruebas locales de Cloudflare R2 / DO en Windows** | Medio | Media | Diseñar `R2JsonStore` tras una interfaz `ObjectStoragePort` con un adaptador in-memory fiel a `ETag`/`etagMatches` para tests rápidos en Vitest, además de pruebas con `wrangler dev`. |
| **Sobrecarga de UI en pantallas móviles de 360px** | Medio | Media | Diseñar primero los formularios y listados en formato tarjeta/columna única para móvil (`360px`) y expandir a tablas/grid en desktop (`>= 768px`). |
| **Desvíos de alcance (ej. intentar implementar ARCA real sin credenciales)** | Medio | Baja | Mantener `FiscalIntegrationPort` con `NoopFiscalAdapter` y dejar documentado el contrato para futura habilitación. |
