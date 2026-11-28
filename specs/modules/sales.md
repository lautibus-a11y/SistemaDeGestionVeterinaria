# Especificación de Módulo C1: Ventas (`sales`)

## 1. Responsabilidades
Registrar ventas de productos y servicios veterinarios (consultas/tratamientos), gestionar pagos parciales y cuentas pendientes, emitir comprobantes internos y exponer el puerto opcional ARCA.

## 2. Casos de Uso Principales
- `CreateSale`: valida ítems, calcula totales, coordina vía `CommerceCoordinatorDO` el descuento de stock + creación de venta + registro de pagos en caja (si `paidAmount > 0`) + actualización de `AccountReceivable` (si `balanceDue > 0`).
- `RecordPendingPayment`: cobra total o parcialmente una venta en estado `PENDING` o `PARTIAL`, imputando el ingreso a la sesión de caja abierta.
- `CancelSale`: anula una venta (requiere motivo y permiso `sales:cancel`), revierte stock de productos y registra reembolso/contra-asiento en caja si hubo pagos.
- `GetInternalReceipt`: obtiene los datos del comprobante interno no fiscal.
- `ListSales`, `ListReceivables`.

## 3. Reglas de Negocio
- **RS-01:** Si una venta incluye ítems `PRODUCT`, el stock se valida y descuenta atómicamente mediante WAL en `CommerceCoordinatorDO`.
- **RS-02:** Si `payments.length > 0`, es obligatorio que exista una sesión de caja en estado `OPEN`. Si la venta queda totalmente en cuenta corriente (`paidAmount === 0`), requiere `clientId` válido.
- **RS-03:** `sum(payments.amount) <= totalAmount`. Si `paidAmount === 0` → `PENDING`; si `0 < paidAmount < totalAmount` → `PARTIAL`; si `paidAmount === totalAmount` → `PAID`.
- **RS-04:** Todo comprobante interno lleva leyenda obligatoria no fiscal. La integración ARCA (`FiscalIntegrationPort`) es opcional y nunca bloquea la venta interna.

## 4. Contratos HTTP (`/api/sales`)
- `GET/POST /sales`, `GET /sales/:id`
- `POST /sales/:id/payments`
- `POST /sales/:id/cancel`
- `GET /sales/:id/receipt`
- `GET /receivables`
