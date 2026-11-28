# Especificación de Módulo Transversal: Administración (`administration`)

## 1. Responsabilidades
Autenticación, usuarios, roles y permisos (RBAC), configuración general, dashboard consolidado, auditoría, reportes transversales y copias de seguridad verificables en R2.

## 2. Casos de Uso Principales
- **Auth:** `Login`, `RefreshToken`, `Logout`, `GetCurrentUser`
- **Usuarios y Roles:** `CreateUser`, `UpdateUser`, `ToggleUserStatus`, `ListRoles`, `UpdateRolePermissions`
- **Configuración:** `GetClinicSettings`, `UpdateClinicSettings`
- **Dashboard y Reportes:** `GetDashboardOverview` (turnos del día, estado de caja, ventas del día, alertas de stock/vencimiento), `GetClinicalReport`, `GetInventoryValuationReport`
- **Auditoría:** `RecordAuditEvent`, `ListAuditLogs`
- **Backups:** `CreateBackupSnapshot`, `ListBackups`, `VerifyBackupIntegrity`, `DownloadBackupArchive`

## 3. Reglas de Negocio
- **RA-01:** El primer arranque sin usuarios permite ejecutar un *bootstrap* único (`POST /api/auth/bootstrap` o script seed protegido) para crear el primer usuario `ADMIN`; luego queda permanentemente deshabilitado.
- **RA-02:** No se puede desactivar el último usuario `ADMIN` activo del sistema.
- **RA-03:** Los eventos de `AuditLog` son *append-only*; no existen endpoints para editarlos ni borrarlos.
- **RA-04:** Cada backup copia el prefijo `data/` hacia `backups/{timestamp}/` y genera `manifest.json` con SHA-256 por archivo y hash global.

## 4. Contratos HTTP (`/api/auth`, `/api/admin`)
- `POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/logout`, `GET /api/auth/me`
- `GET/POST /api/admin/users`, `PATCH /api/admin/users/:id`
- `GET /api/admin/roles`, `PATCH /api/admin/roles/:id`
- `GET/PATCH /api/admin/settings`
- `GET /api/admin/dashboard`
- `GET /api/admin/audit`
- `GET/POST /api/admin/backups`, `POST /api/admin/backups/:id/verify`
