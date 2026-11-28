# Límites de Módulos y Contratos de Comunicación

## 1. Principios de Aislamiento
1. Ningún módulo puede importar archivos de `domain/` o `infrastructure/` de otro módulo.
2. Toda comunicación entre módulos ocurre mediante **Puertos Públicos de Módulo** (`public-api.ts` / interfaces en `application/ports/`).
3. Las referencias entre entidades de distintos módulos se hacen únicamente por ID (`clientId`, `productId`, `consultationId`, `saleId`).

## 2. Contratos Públicos entre Módulos

### `Veterinary` expone hacia `Sales` y `Administration`:
- `VeterinaryQueryPort`:
  - `getClientSummary(clientId): Promise<ClientSummary | null>`
  - `getPetSummary(petId): Promise<PetSummary | null>`
  - `getConsultationBillableInfo(consultationId): Promise<BillableServiceInfo | null>`
  - `getDailyAppointmentsSummary(date): Promise<AppointmentSummary[]>`

### `Inventory` expone hacia `Sales` y `Administration`:
- `InventoryCommandPort` (ejecutado dentro del coordinador):
  - `validateAndReserveStock(items, operationId): Promise<StockReservationResult>`
  - `commitStockDeduction(items, saleId, operationId): Promise<void>`
  - `compensateStockDeduction(items, operationId): Promise<void>`
- `InventoryQueryPort`:
  - `getProductsByIds(ids): Promise<ProductSummary[]>`
  - `getLowStockAlerts(): Promise<StockAlert[]>`
  - `getExpirationAlerts(daysAhead): Promise<ExpirationAlert[]>`

### `Cash` expone hacia `Sales` y `Administration`:
- `CashCommandPort` (ejecutado dentro del coordinador):
  - `ensureOpenSession(): Promise<CashSessionSummary>`
  - `recordSalePaymentMovement(input, operationId): Promise<CashMovementSummary>`
  - `recordRefundMovement(input, operationId): Promise<CashMovementSummary>`
- `CashQueryPort`:
  - `getCurrentSessionSummary(): Promise<CashSessionSummary | null>`
  - `getEconomicSummary(from, to): Promise<EconomicReportSummary>`

### `Administration` expone hacia todos los módulos:
- `AuthContextPort`: validación de usuario y permisos RBAC.
- `AuditPort`: `recordAuditEvent(event): Promise<void>`.
- `SettingsPort`: `getClinicSettings(): Promise<ClinicSettings>`.
- `MediaStoragePort`: `savePrivateFile(...)`, `getPrivateFileStream(...)`.

## 3. Prevención de Dependencias Circulares
- Grafo acíclico estricto:
  - `Administration` (base transversal; para Dashboard/Reportes consulta *Read-Only Query Ports* sin acoplarse a comandos de negocio).
  - `Veterinary` → `Administration`
  - `Inventory` → `Administration`
  - `Cash` → `Administration`
  - `Sales` → `Inventory`, `Cash`, `Veterinary`, `Administration`
