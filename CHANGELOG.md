# Changelog

## [0.1.0] — 2026-11-28
### Agregado
- Especificaciones completas SDD en `/specs/` y planificación en `/implementation/`.
- Monorepo con workspaces `packages/shared`, `apps/api` (Cloudflare Workers + R2 + Durable Object) y `apps/web` (React PWA Mobile-First).
- Módulo Transversal `administration`: Auth (PBKDF2 + JWT + Refresh rotation en cookie `HttpOnly`), RBAC, Usuarios, Roles, Configuración, Auditoría *append-only*, Dashboard y Backups verificables con SHA-256.
- Módulo A `veterinary`: Clientes, Mascotas, Ficha Clínica, Consultas (con peso automático), Tratamientos, Vacunas, Desparasitaciones, Procedimientos, Adjuntos privados en R2 y Agenda de Turnos.
- Módulo B `inventory`: Catálogo, Categorías, Proveedores, Compras con lotes/vencimientos, Ajustes, Movimientos inmutables, FEFO y Alertas.
- Módulo C `cash` & `sales`: Apertura/cierre/movimientos de caja, Ventas integradas con `CommerceCoordinatorDO` + WAL + Idempotency Keys, pagos parciales, cuentas pendientes, comprobantes internos y puerto opcional ARCA (`NoopFiscalAdapter`).
