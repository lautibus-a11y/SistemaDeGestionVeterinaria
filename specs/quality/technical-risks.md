# Riesgos Técnicos y Mitigaciones

| ID | Riesgo | Probabilidad | Impacto | Estrategia de Mitigación |
| :--- | :--- | :--- | :--- | :--- |
| **RT-01** | Fallo parcial en R2 durante venta (stock descontado pero falla escritura de venta o caja) | Media | Crítico | `CommerceCoordinatorDO` + WAL persistente (`data/system/wal/`) + compensación automática al fallar y al reiniciar el DO. |
| **RT-02** | Condición de carrera por escrituras simultáneas sobre el mismo JSON en R2 | Media | Alto | `onlyIf: { etagMatches }` en todo `R2.put` + serialización en DO para inventario/ventas/caja + reintento OCC en fichas clínicas. |
| **RT-03** | Crecimiento excesivo de archivos JSON mensuales o índices | Baja-Media | Medio | Particionado `YYYY-MM.json`, índices con proyección mínima de campos y paginación en backend. |
| **RT-04** | Exposición accidental de datos clínicos o multimedia | Baja | Crítico | Bucket R2 estrictamente privado; endpoints autenticados con RBAC; validación de MIME/tamaño; sin URLs públicas. |
| **RT-05** | Operación offline en PWA generando ventas con stock desactualizado | Media | Alto | Service Worker cachea únicamente *App Shell*; operaciones de escritura muestran aviso de red requerida y bloquean envío offline para evitar conflictos silenciosos. |
| **RT-06** | Límites de CPU/subrequests en Workers durante backups grandes | Baja | Medio | Copias por lotes y verificación incremental de checksums. |
