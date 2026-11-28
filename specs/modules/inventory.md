# Especificación de Módulo B: Inventario y Stock (`inventory`)

## 1. Responsabilidades
Administrar catálogo de productos, categorías, proveedores, compras, lotes con vencimiento, movimientos de stock y alertas de reposición.

## 2. Casos de Uso Principales
- `ManageCategories`, `ManageSuppliers`
- `CreateProduct`, `UpdateProduct`, `ListProducts`, `GetProductDetail`
- `RegisterPurchase` (incrementa stock, crea lotes si `tracksExpiration=true`, registra `StockMovement` tipo `PURCHASE`)
- `AdjustStock` (entradas/salidas/ajustes manuales con motivo obligatorio)
- `GetStockAlerts` (reposición: `totalQuantity <= minStock`; vencimiento: lotes vencidos o dentro de `expirationAlertDays`)
- `ListStockMovements` (filtrado por producto, tipo y rango de fechas)

## 3. Reglas de Negocio
- **RI-01:** `sku` único dentro del catálogo activo.
- **RI-02:** Si `tracksExpiration` es `true`, las compras y entradas de lote requieren `expirationDate`.
- **RI-03:** El descuento de stock por ventas consume primero los lotes con vencimiento más próximo (FEFO - *First Expired, First Out*) cuando existen lotes.
- **RI-04:** Por defecto `allowNegativeStock = false`. Toda salida que supere `totalQuantity` falla con `409 Conflict`.
- **RI-05:** Las mutaciones de stock (`RegisterPurchase`, `AdjustStock`, `CommitSaleDeduction`) se ejecutan serializadas a través de `CommerceCoordinatorDO` con `Idempotency-Key`.

## 4. Contratos HTTP (`/api/inventory`)
- `GET/POST /categories`, `PATCH /categories/:id`
- `GET/POST /suppliers`, `PATCH /suppliers/:id`
- `GET/POST /products`, `GET/PATCH /products/:id`
- `GET/POST /purchases`
- `POST /adjustments`
- `GET /movements`
- `GET /alerts`
