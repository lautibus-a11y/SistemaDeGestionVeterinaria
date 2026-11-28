# Roadmap de Implementación

## Hito 0 — Fundación Técnica y Núcleo Compartido
- Inicialización de repositorio Git y workspaces (`packages/shared`, `apps/api`, `apps/web`).
- Configuración estricta de TypeScript, ESLint, Vitest y `wrangler.toml` (R2 + Durable Object).
- Implementación del Kernel compartido: `R2JsonStore` (con ETag/OCC), `CommerceCoordinatorDO` (con WAL e idempotencia), `AppError`, middleware CORS/Auth/RBAC y shell PWA responsive (layout móvil/escritorio + Service Worker).

## Hito 1 — Módulo Transversal: Administración y Seguridad
- Autenticación (`login`, `refresh`, `logout`, `bootstrap` inicial).
- Gestión de usuarios, roles y permisos, configuración de clínica y auditoría *append-only*.
- Vistas PWA de Login, Usuarios/Roles y Configuración.

## Hito 2 — Módulo A: Gestión Veterinaria
- CRUD de clientes y mascotas (con índices rápidos y relación N:M).
- Historia clínica completa: consultas, diagnósticos, tratamientos, vacunas, desparasitaciones, peso, procedimientos y adjuntos privados en R2.
- Agenda de consultas y turnos.
- Vistas PWA mobile-first de pacientes, ficha clínica y agenda.

## Hito 3 — Módulo B: Inventario y Stock
- Catálogo de productos, categorías y proveedores.
- Compras a proveedores, lotes con vencimiento, ajustes manuales y movimientos inmutables.
- Alertas de stock mínimo y vencimientos.
- Vistas PWA de inventario, compras y alertas.

## Hito 4 — Módulo C: Caja y Ventas
- Apertura, movimientos manuales, cierre/arqueo de caja.
- Registro de ventas (productos + servicios), pagos combinados/parciales, cuentas pendientes, anulación con reversión y comprobante interno.
- Puerto opcional `FiscalIntegrationPort` (ARCA) con adaptador noop por defecto.
- Vistas PWA de punto de venta, caja y cuentas corrientes.

## Hito 5 — Dashboard, Reportes, Backups y Validación Final
- Dashboard operativo consolidado y reportes económicos/clínicos/inventario.
- Backups verificables en R2 con checksum SHA-256.
- Documentación operativa (`ARCHITECTURE.md`, `CHANGELOG.md`, `CONTRIBUTING.md`, `docs/technical-debt.md`) y validación integral Fase 5.
