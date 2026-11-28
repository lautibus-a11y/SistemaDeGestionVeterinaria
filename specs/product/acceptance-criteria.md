# Criterios de Aceptación — Sistema Integral de Gestión Veterinaria

## 1. Criterios Generales (Transversales)
- **CA-GEN-01:** Toda petición a endpoints protegidos sin sesión válida responde `401 Unauthorized`.
- **CA-GEN-02:** Toda petición de un usuario sin el permiso requerido responde `403 Forbidden`.
- **CA-GEN-03:** Todo payload inválido en backend responde `400 Bad Request` con detalle estructurado por campo.
- **CA-GEN-04:** La UI en viewport de `360px` no presenta desbordamiento horizontal, muestra navegación inferior/adaptable y formularios utilizables con el pulgar.
- **CA-GEN-05:** Todas las acciones destructivas (anular venta, desactivar cliente/producto, cerrar caja, restaurar backup) requieren confirmación explícita en UI.

## 2. Módulo A — Gestión Veterinaria
- **CA-VET-01:** No se puede crear una mascota sin al menos un cliente responsable válido existente.
- **CA-VET-02:** Al registrar una consulta con peso > 0, se agrega automáticamente una entrada en la evolución de peso de la mascota.
- **CA-VET-03:** Los archivos adjuntos clínicos solo se sirven mediante endpoint autenticado tras validar permisos; la URL directa de R2 no es accesible públicamente.
- **CA-VET-04:** Un turno cancelado o completado no puede volver a estado `IN_PROGRESS` directamente sin regla explícita; se registra usuario y timestamp de cada cambio de estado.

## 3. Módulo B — Inventario y Stock
- **CA-INV-01:** No se permite stock negativo en ventas o salidas salvo que exista configuración explícita; por defecto, si `stockActual < cantidadSolicitada`, la operación se rechaza con `409 Conflict`.
- **CA-INV-02:** Cada compra o ajuste genera exactamente un `StockMovement` con `idempotencyKey` y referencia al documento origen.
- **CA-INV-03:** Un producto con `stockActual <= stockMinimo` aparece en el listado de alertas de reposición inmediatamente después de confirmarse el movimiento.
- **CA-INV-04:** Un lote con fecha de vencimiento dentro de la ventana configurada (ej. 30 días) o vencido aparece en alertas de vencimiento.

## 4. Módulo C — Ventas y Caja
- **CA-SAL-01:** Confirmar una venta con ítems de producto requiere caja abierta si hay cobro en efectivo/movimiento de caja inmediato (o permite cuenta pendiente según estado `PENDING` si está habilitado), y ejecuta atómicamente vía `CommerceCoordinatorDO`: descuento de stock + registro de venta + movimiento de caja (o cuenta pendiente).
- **CA-SAL-02:** Reenviar la misma petición de venta con idéntico `Idempotency-Key` devuelve la venta ya creada (`200`/`201`) sin descontar stock ni registrar caja por segunda vez.
- **CA-SAL-03:** Si falla la escritura de venta o caja tras descontar stock, el WAL ejecuta la compensación restaurando el stock y registrando el incidente.
- **CA-SAL-04:** El comprobante interno indica explícitamente `"Comprobante interno — No válido como factura fiscal"`.
- **CA-CSH-01:** No se puede abrir una segunda sesión de caja si ya existe una en estado `OPEN` (responde `409 Conflict`).
- **CA-CSH-02:** No se puede registrar un movimiento de caja manual ni un cobro en caja sin una sesión `OPEN`.
- **CA-CSH-03:** Al cerrar caja, el sistema calcula `expectedAmount = openingAmount + totalIncomes - totalExpenses` y registra `difference = countedAmount - expectedAmount`.

## 5. Administración y Backups
- **CA-ADM-01:** El usuario `ADMIN` puede crear usuarios y asignar roles; ningún usuario puede eliminarse ni quitarse a sí mismo el último rol `ADMIN` activo.
- **CA-ADM-02:** Todo backup generado incluye un manifiesto con fecha, cantidad de archivos y hash SHA-256 verificable antes de una restauración.
