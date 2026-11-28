# Estrategia de Pruebas (`testing-strategy.md`)

## 1. Pirámide de Pruebas
1. **Pruebas Unitarias (Dominio y Aplicación):**
   - Sin I/O real; repositorios mockeados por interfaz.
   - Cubren: invariantes de mascotas/turnos, cálculo FEFO de lotes, alertas de stock/vencimiento, cálculo de totales/pagos parciales de ventas, arqueo de caja, RBAC y validación de esquemas Zod.
2. **Pruebas de Integración (API + R2 + Durable Object):**
   - Ejecutadas con Vitest + adaptador en memoria de R2/Miniflare que simule exactamente `ETag` / `onlyIf: { etagMatches }` y fallos inyectados.
   - Cubren: flujos HTTP completos, códigos `401/403/400/409`, idempotencia ante reintentos, contención concurrente y compensación del WAL ante fallo en escritura parcial.
3. **Pruebas de Frontend (Componentes y Flujos Críticos):**
   - Vitest + React Testing Library para formularios críticos (venta, consulta, apertura/cierre de caja), manejo de errores API y verificación de layout responsive.

## 2. Criterios de Validación (Fase 5)
Ninguna tarea se considera finalizada sin:
- `npm run typecheck` (`tsc --noEmit` en todos los workspaces) sin errores.
- `npm run lint` (ESLint) sin errores.
- `npm run test` (todas las suites ejecutadas tras el último cambio y pasando al 100%).
- Verificación manual/visual en viewport móvil (`360x800`) y escritorio (`1280x800`).
