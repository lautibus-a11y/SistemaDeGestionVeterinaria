# Especificación de Módulo C2: Caja (`cash`)

## 1. Responsabilidades
Controlar la apertura y cierre de caja, movimientos de ingresos/egresos, arqueos y reportes económicos de caja.

## 2. Casos de Uso Principales
- `OpenCashSession`: abre una sesión con `openingAmount >= 0`.
- `GetCurrentCashSession`: retorna la sesión abierta y sus movimientos acumulados.
- `RecordManualCashMovement`: registra un `INCOME` o `EXPENSE` manual en la sesión abierta.
- `CloseCashSession`: calcula `expectedAmount` (desglosado por método de pago y efectivo), registra `countedAmount`, `difference` y archiva la sesión en `sessions/{YYYY-MM}.json`.
- `ListCashSessions`, `GetEconomicReport`.

## 3. Reglas de Negocio
- **RC-01:** Solo puede existir una `CashSession` en estado `OPEN` a la vez (`409 Conflict` si ya hay una abierta).
- **RC-02:** Ningún movimiento de caja (`INCOME`, `EXPENSE`, `SALE_PAYMENT`, `REFUND`) puede registrarse sin sesión `OPEN`.
- **RC-03:** El cálculo de saldo teórico de efectivo en caja considera `openingAmount` + ingresos en `CASH` - egresos/reembolsos en `CASH`; los medios electrónicos (`DEBIT`, `CREDIT`, `TRANSFER`) se totalizan por separado en el resumen de cierre.
- **RC-04:** Todas las operaciones de apertura, movimiento y cierre pasan por `CommerceCoordinatorDO` con `Idempotency-Key`.

## 4. Contratos HTTP (`/api/cash`)
- `GET /current`
- `POST /open`
- `POST /movements`
- `POST /close`
- `GET /sessions`
- `GET /reports/economic`
