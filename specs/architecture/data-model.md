# Modelo de Datos Inicial (JSON Schemas)

Todas las entidades persistidas comparten metadatos base:
```ts
interface BaseEntity {
  id: string;        // UUIDv7 / ULID
  version: number;   // Control optimista (>= 1)
  createdAt: string; // ISO-8601 UTC
  updatedAt: string; // ISO-8601 UTC
  createdBy: string; // userId
  deletedAt?: string | null;
}
```

## 1. Módulo Veterinary
- **Client:** `id, fullName, documentNumber?, phone, email?, address?, notes?, isActive`
- **Pet:** `id, name, species ('DOG'|'CAT'|'OTHER'), breed?, sex ('M'|'F'|'UNKNOWN'), birthDate?, estimatedAgeMonths?, color?, isNeutered?, microchip?, allergies[], photoKey?, clientIds[] (min 1), isActive`
- **Consultation:** `id, petId, clientId, veterinarianId, date, reason, anamnesis?, physicalExam?, temperatureC?, weightKg?, presumptiveDiagnosis?, definitiveDiagnosis?, observations?, status ('OPEN'|'COMPLETED'), billableAmount?`
- **Treatment:** `id, petId, consultationId?, name, dosage, frequency, durationDays?, notes?, startDate, endDate?`
- **Vaccination:** `id, petId, consultationId?, vaccineName, batchNumber?, appliedAt, nextDueAt?, veterinarianId, notes?`
- **Deworming:** `id, petId, consultationId?, productName, dose?, appliedAt, nextDueAt?, veterinarianId, notes?`
- **WeightEntry:** `id, petId, recordedAt, weightKg, source ('CONSULTATION'|'MANUAL'), consultationId?`
- **Procedure:** `id, petId, consultationId?, type, description, performedAt, veterinarianId, outcome?, attachmentIds[]`
- **ClinicalAttachment:** `id, petId, consultationId?, fileName, mimeType, sizeBytes, r2Key, uploadedAt, uploadedBy`
- **Appointment:** `id, petId?, clientId, veterinarianId?, scheduledAt, durationMinutes, reason, status ('SCHEDULED'|'CONFIRMED'|'IN_PROGRESS'|'COMPLETED'|'CANCELLED'|'NO_SHOW'), notes?`

## 2. Módulo Inventory
- **Category:** `id, name, description?, isActive`
- **Supplier:** `id, businessName, taxId?, phone?, email?, address?, notes?, isActive`
- **Product:** `id, sku, barcode?, name, description?, categoryId, unit ('UNIT'|'ML'|'G'|'BOX'|'DOSE'), costPrice, salePrice, minStock, tracksExpiration (boolean), isActive`
- **StockLot:** `lotCode, expirationDate?, quantity`
- **StockState (por producto en `stock-state.json`):** `productId, totalQuantity, lots: StockLot[], updatedAt`
- **Purchase:** `id, supplierId, invoiceNumber?, purchasedAt, items: [{ productId, quantity, unitCost, lotCode?, expirationDate? }], totalCost, notes?, status ('CONFIRMED'|'CANCELLED')`
- **StockMovement:** `id, productId, type ('IN'|'OUT'|'ADJUSTMENT'|'SALE'|'SALE_REVERSAL'|'PURCHASE'), quantityDelta, previousQuantity, newQuantity, lotCode?, reason, referenceType?, referenceId?, idempotencyKey`

## 3. Módulo Sales
- **Sale:** `id, receiptNumber (correlativo interno), clientId?, items: [{ itemType ('PRODUCT'|'CONSULTATION'|'TREATMENT'|'OTHER'), referenceId?, description, quantity, unitPrice, total }], subtotal, discountAmount, totalAmount, paidAmount, balanceDue, status ('PENDING'|'PARTIAL'|'PAID'|'CANCELLED'), cancellationReason?, fiscalRef?: { provider: 'ARCA', externalId?, cae?, status }`
- **SalePayment:** `id, saleId, cashSessionId?, method ('CASH'|'DEBIT'|'CREDIT'|'TRANSFER'|'OTHER'), amount, paidAt, reference?, recordedBy`
- **AccountReceivable:** `clientId, totalDebt, openSaleIds[]` (proyección derivada/actualizada en `receivables.json`)
- **InternalReceipt:** `id, receiptNumber, saleId, issuedAt, clinicSnapshot, clientSnapshot?, items[], payments[], totalAmount, balanceDue, disclaimer: "Comprobante interno — No válido como factura fiscal"`

## 4. Módulo Cash
- **CashSession:** `id, openedAt, openedBy, openingAmount, closedAt?, closedBy?, expectedAmount?, countedAmount?, difference?, status ('OPEN'|'CLOSED'), notes?`
- **CashMovement:** `id, cashSessionId, type ('INCOME'|'EXPENSE'|'SALE_PAYMENT'|'REFUND'), category, method ('CASH'|'DEBIT'|'CREDIT'|'TRANSFER'|'OTHER'), amount, description, referenceType?, referenceId?, occurredAt, recordedBy, idempotencyKey`

## 5. Módulo Administration
- **User:** `id, username, fullName, email, passwordHash, passwordSalt, roleIds[], isActive, lastLoginAt?`
- **Role:** `id, code ('ADMIN'|'VETERINARIAN'|'RECEPTIONIST'|string), name, permissions[]`
- **ClinicSettings:** `clinicName, address, phone, email?, taxId?, currency ('ARS'), expirationAlertDays (30), allowNegativeStock (false), arcaEnabled (false)`
- **AuditLog:** `id, timestamp, userId, action, module, entityType, entityId?, metadata?, ip?`
- **BackupManifest:** `id, createdAt, createdBy, fileCount, totalBytes, sha256, prefix`
