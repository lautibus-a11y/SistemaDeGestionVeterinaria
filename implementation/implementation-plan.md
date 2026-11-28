# Plan de Implementación Detallado

Cada tarea es pequeña, independiente, verificable y sigue el orden de dependencias.

## Fase 4.0 — Setup y Kernel (Hito 0)
- **T0.1:** Inicializar `package.json` raíz (npm workspaces), `tsconfig.base.json`, ESLint y Vitest.
- **T0.2:** Crear `packages/shared` con tipos base (`BaseEntity`, `PaginatedResult`, `ApiError`, permisos RBAC y esquemas Zod compartidos).
- **T0.3:** Crear `apps/api` con `wrangler.toml`, `R2JsonStore` (lectura/escritura condicional `etagMatches` + reintento OCC) y pruebas unitarias con R2 mock en memoria.
- **T0.4:** Implementar `CommerceCoordinatorDO` con cola serializada, store de idempotencia y motor WAL (`PENDING` → `COMMITTED` / `COMPENSATED`) + pruebas de fallo parcial simulado.
- **T0.5:** Crear `apps/web` (Vite + React + TS + React Router + CSS Modules + `manifest.webmanifest` + Service Worker + layout responsive bottom-nav/sidebar + cliente API tipado).

## Fase 4.1 — Administración y Auth (Hito 1)
- **T1.1:** Dominio e infraestructura de `administration` (hashing PBKDF2, JWT/Refresh rotation, `users.json`, `roles.json`, `settings.json`, `audit/{YYYY-MM}.json`).
- **T1.2:** Endpoints `/api/auth/*` y `/api/admin/{users,roles,settings,audit}` + middleware `requirePermission` + pruebas de integración.
- **T1.3:** Vistas frontend: Login, Bootstrap inicial, Gestión de Usuarios/Roles, Configuración y Visor de Auditoría.

## Fase 4.2 — Gestión Veterinaria (Hito 2)
- **T2.1:** Repositorios R2 de `veterinary` (`clients-index.json`, `pets-index.json`, fichas, historia clínica anualizada, agenda mensual, media privada).
- **T2.2:** Casos de uso y endpoints `/api/veterinary/*` + pruebas unitarias y de integración (incluyendo peso automático en consulta y transición de turnos).
- **T2.3:** Vistas frontend: Buscador de clientes/mascotas, Ficha clínica móvil-first, Formularios clínicos, Adjuntos y Agenda de turnos.

## Fase 4.3 — Inventario y Stock (Hito 3)
- **T3.1:** Dominio de `inventory` (FEFO para lotes, cálculo de alertas de stock mínimo y vencimiento) + repositorios R2.
- **T3.2:** Casos de uso vía `CommerceCoordinatorDO` (`RegisterPurchase`, `AdjustStock`, `CommitSaleDeduction`) y endpoints `/api/inventory/*` + pruebas.
- **T3.3:** Vistas frontend: Catálogo, Categorías/Proveedores, Compras, Ajustes, Movimientos y Panel de Alertas.

## Fase 4.4 — Caja y Ventas (Hito 4)
- **T4.1:** Dominio y repositorios de `cash` (`current-session.json`, `sessions/{YYYY-MM}.json`) + endpoints `/api/cash/*` vía DO + pruebas.
- **T4.2:** Dominio y repositorios de `sales` (`sales/{YYYY-MM}.json`, `receivables.json`, `receipts/{saleId}.json`, `FiscalIntegrationPort`) + orquestación Saga en DO + pruebas de concurrencia/compensación.
- **T4.3:** Vistas frontend: Apertura/Cierre/Movimientos de Caja, POS de Venta, Cobro de Cuentas Pendientes y Comprobante Interno imprimible.

## Fase 4.5 — Transversales Finales y Cierre (Hito 5)
- **T5.1:** Endpoints y vistas de Dashboard operativo y Reportes (económico, clínico, inventario).
- **T5.2:** Módulo de Backups en R2 (`CreateBackupSnapshot`, `VerifyBackupIntegrity`) y vista de administración.
- **T5.3:** Documentación (`ARCHITECTURE.md`, `CHANGELOG.md`, `CONTRIBUTING.md`, `docs/technical-debt.md`) y validación completa Fase 5 (`typecheck`, `lint`, `test`, responsive check).
