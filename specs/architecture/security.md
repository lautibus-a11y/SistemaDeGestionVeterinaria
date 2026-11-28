# Especificación de Seguridad

## 1. Autenticación y Sesiones
- **Hashing de contraseñas:** PBKDF2 con SHA-256, 100.000+ iteraciones y salt aleatorio de 16 bytes por usuario usando `crypto.subtle` (Web Crypto API).
- **Tokens:**
  - `Access Token`: JWT (HMAC-SHA256) de vida corta (15 minutos), validado en cada request.
  - `Refresh Token`: Token opaco aleatorio (32 bytes) almacenado como hash SHA-256 en `data/admin/sessions/{sessionId}.json`, enviado en cookie `HttpOnly; Secure; SameSite=Lax; Path=/api/auth`.
  - **Rotación:** Cada `/api/auth/refresh` invalida el refresh token anterior y emite uno nuevo; la reutilización de un token ya rotado revoca toda la sesión.

## 2. Autorización (RBAC)
Permisos granulares agrupados en roles configurables:
- `ADMIN`: Acceso total (`*`), gestión de usuarios/roles, backups, auditoría, configuración, anulación de ventas.
- `VETERINARIAN`: `veterinary:*`, `inventory:read`, `sales:read`, `dashboard:read`.
- `RECEPTIONIST`: `veterinary:clients:write`, `veterinary:pets:write`, `veterinary:appointments:*`, `inventory:read`, `sales:create`, `sales:collect`, `cash:operate`, `dashboard:read`.

Todo endpoint declara explícitamente el permiso requerido en un middleware declarativo `requirePermission('...')`.

## 3. Protección de Datos Confidenciales y Multimedia
- El bucket R2 **no tiene acceso público** (sin R2.dev ni dominio público directo).
- Las imágenes y adjuntos clínicos se suben con validación estricta de MIME type (`image/jpeg`, `image/png`, `image/webp`, `application/pdf`) y tamaño máximo (ej. 10 MB).
- La descarga pasa por `GET /api/veterinary/attachments/:id` verificando sesión y permiso `veterinary:clinical:read`.

## 4. Endurecimiento de API
- Validación de todo body/query/params con `zod` antes de invocar casos de uso.
- CORS configurado con origen explícito (`ALLOWED_ORIGIN`), `credentials: true` solo para el frontend autorizado.
- Headers de seguridad: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`.
- Secretos (`JWT_SECRET`, `REFRESH_SECRET`, futuros secretos ARCA) gestionados vía `wrangler secret`.
- Registro obligatorio en `AuditLog` para: login fallido/exitoso, cambios de usuario/rol, ajustes de stock, apertura/cierre de caja, anulación de ventas y backups/restauraciones.
