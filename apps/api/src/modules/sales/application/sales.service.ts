import { AppError, PaymentMethod, SaleItemType, SaleStatus } from '@vet/shared';
import { CoordinatorExecutor } from '../../../shared/coordinator-client.js';
import { AuthUserContext } from '../../../shared/env.js';
import { currentYearMonth, generateId, nowIso } from '../../../shared/id.js';
import { ObjectStoragePort } from '../../../shared/storage.js';
import { runWithWal } from '../../../shared/wal.js';
import { CashService } from '../../cash/application/cash.service.js';
import { DeductedLotDetail, InventoryService } from '../../inventory/application/inventory.service.js';
import { AuditFn } from '../../veterinary/application/veterinary.service.js';
import { InternalReceipt, Sale, SaleItem, SalePayment } from '../domain/entities.js';
import { FiscalIntegrationPort, NoopFiscalAdapter, SalesRepositoryPort } from '../domain/ports.js';

interface CreateSaleWalContext {
  saleId: string;
  receiptNumber: string;
  yearMonth: string;
  deductedLots: DeductedLotDetail[];
  cashMovementIds: string[];
  cashSessionId?: string;
  sale?: Sale;
  receipt?: InternalReceipt;
}

export class SalesService {
  constructor(
    private readonly repo: SalesRepositoryPort,
    private readonly storage: ObjectStoragePort,
    private readonly coordinator: CoordinatorExecutor,
    private readonly inventoryService: InventoryService,
    private readonly cashService: CashService,
    private readonly recordAudit: AuditFn,
    private readonly getClinicName: () => Promise<string>,
    private readonly fiscalAdapter: FiscalIntegrationPort = new NoopFiscalAdapter()
  ) {}

  async createSale(
    actor: AuthUserContext,
    idempotencyKey: string,
    input: {
      clientId?: string;
      clientName?: string;
      petId?: string;
      petName?: string;
      items: {
        itemType: SaleItemType;
        referenceId?: string;
        description: string;
        quantity: number;
        unitPrice: number;
      }[];
      discountAmount?: number;
      payments: { method: PaymentMethod; amount: number; reference?: string }[];
    }
  ): Promise<{ sale: Sale; receipt: InternalReceipt }> {
    return this.coordinator.execute('createSale', idempotencyKey, async () => {
      const items: SaleItem[] = input.items.map((i) => ({
        ...i,
        total: Math.round(i.quantity * i.unitPrice * 100) / 100,
      }));
      const subtotal = items.reduce((acc, i) => acc + i.total, 0);
      const discountAmount = input.discountAmount ?? 0;
      if (discountAmount > subtotal) {
        throw AppError.badRequest('El descuento no puede superar el subtotal.');
      }
      const totalAmount = Math.round((subtotal - discountAmount) * 100) / 100;
      const paidAmount = Math.round(input.payments.reduce((acc, p) => acc + p.amount, 0) * 100) / 100;

      if (paidAmount > totalAmount) {
        throw AppError.badRequest('El monto abonado no puede superar el total de la venta.');
      }
      const balanceDue = Math.round((totalAmount - paidAmount) * 100) / 100;
      if (balanceDue > 0 && !input.clientId) {
        throw AppError.badRequest('Las ventas con saldo pendiente requieren un cliente asociado.');
      }

      const now = nowIso();
      const saleId = generateId();
      const yearMonth = currentYearMonth(now);
      const [receiptNumber, clinicName] = await Promise.all([
        this.repo.nextReceiptNumber(),
        this.getClinicName(),
      ]);

      const productTotals = new Map<string, number>();
      for (const item of items) {
        if (item.itemType === 'PRODUCT') {
          const refId = item.referenceId?.trim();
          if (!refId) {
            throw AppError.badRequest(
              `El producto "${item.description}" debe tener un identificador de producto válido.`
            );
          }
          productTotals.set(refId, (productTotals.get(refId) ?? 0) + item.quantity);
        }
      }
      const productItems = Array.from(productTotals.entries()).map(([productId, quantity]) => ({
        productId,
        quantity,
      }));

      const status: SaleStatus =
        balanceDue === 0 ? 'PAID' : paidAmount === 0 ? 'PENDING' : 'PARTIAL';

      const ctx: CreateSaleWalContext = {
        saleId,
        receiptNumber,
        yearMonth,
        deductedLots: [],
        cashMovementIds: [],
      };

      return runWithWal(this.storage, {
        operationType: 'CREATE_SALE',
        idempotencyKey,
        context: ctx,
        steps: [
          {
            name: 'DEDUCT_STOCK',
            execute: async (c) => {
              if (productItems.length > 0) {
                c.deductedLots = await this.inventoryService.deductForSale(
                  actor.userId,
                  c.saleId,
                  productItems,
                  idempotencyKey
                );
              }
            },
            compensate: async (c) => {
              if (c.deductedLots.length > 0) {
                await this.inventoryService.restoreFromSale(
                  actor.userId,
                  c.saleId,
                  c.deductedLots,
                  `Compensación automática WAL venta ${c.receiptNumber}`
                );
              }
            },
          },
          {
            name: 'RECORD_CASH',
            execute: async (c) => {
              if (input.payments.length > 0) {
                const cashRes = await this.cashService.appendSaleMovementsInTx(
                  actor.userId,
                  input.payments.map((p) => ({
                    type: 'SALE_PAYMENT',
                    method: p.method,
                    amount: p.amount,
                    description: `Cobro venta ${c.receiptNumber}`,
                    saleId: c.saleId,
                    idempotencyKey,
                  }))
                );
                c.cashSessionId = cashRes.sessionId;
                c.cashMovementIds = cashRes.movementIds;
              }
            },
            compensate: async (c) => {
              if (c.cashMovementIds.length > 0) {
                await this.cashService.revertMovementsInTx(c.cashMovementIds);
              }
            },
          },
          {
            name: 'PERSIST_SALE_AND_RECEIPT',
            execute: async (c) => {
              const payments: SalePayment[] = input.payments.map((p) => ({
                id: generateId(),
                method: p.method,
                amount: p.amount,
                paidAt: now,
                reference: p.reference,
                cashSessionId: c.cashSessionId,
                recordedBy: actor.userId,
              }));

              const sale: Sale = {
                id: c.saleId,
                version: 1,
                receiptNumber: c.receiptNumber,
                clientId: input.clientId,
                clientName: input.clientName,
                petId: input.petId,
                petName: input.petName,
                items,
                payments,
                subtotal,
                discountAmount,
                totalAmount,
                paidAmount,
                balanceDue,
                status,
                deductedLots: c.deductedLots,
                createdAt: now,
                updatedAt: now,
                createdBy: actor.userId,
              };
              sale.fiscalRef = await this.fiscalAdapter.emitFiscalDocument(sale);

              const receipt: InternalReceipt = {
                id: generateId(),
                receiptNumber: c.receiptNumber,
                saleId: c.saleId,
                issuedAt: now,
                clinicName,
                clientName: input.clientName,
                petName: input.petName,
                items,
                payments,
                subtotal,
                discountAmount,
                totalAmount,
                paidAmount,
                balanceDue,
                disclaimer: 'Comprobante interno — No válido como factura fiscal',
              };

              const sales = await this.repo.listSales(c.yearMonth);
              sales.unshift(sale);
              const persistPromises: Promise<unknown>[] = [
                this.repo.saveSales(c.yearMonth, sales),
                this.repo.saveReceipt(receipt),
              ];

              if (balanceDue > 0 && input.clientId) {
                const receivables = await this.repo.getReceivables();
                const current = receivables[input.clientId] ?? {
                  clientId: input.clientId,
                  clientName: input.clientName,
                  totalDebt: 0,
                  openSaleIds: [],
                  updatedAt: now,
                };
                current.totalDebt = Math.round((current.totalDebt + balanceDue) * 100) / 100;
                current.openSaleIds.push(sale.id);
                current.updatedAt = now;
                receivables[input.clientId] = current;
                persistPromises.push(this.repo.saveReceivables(receivables));
              }

              await Promise.all(persistPromises);

              c.sale = sale;
              c.receipt = receipt;
            },
          },
        ],
        buildResult: (c) => ({ sale: c.sale!, receipt: c.receipt! }),
      }).then(async (res) => {
        await this.recordAudit({
          userId: actor.userId,
          username: actor.username,
          action: 'CREATE_SALE',
          module: 'sales',
          entityType: 'Sale',
          entityId: res.sale.id,
          metadata: { totalAmount, paidAmount, status },
        });
        return res;
      });
    });
  }

  async recordPendingPayment(
    actor: AuthUserContext,
    idempotencyKey: string,
    saleId: string,
    yearMonth: string,
    paymentsInput: { method: PaymentMethod; amount: number; reference?: string }[]
  ): Promise<Sale> {
    return this.coordinator.execute('recordSalePayment', idempotencyKey, async () => {
      const sales = await this.repo.listSales(yearMonth);
      const idx = sales.findIndex((s) => s.id === saleId);
      if (idx === -1) throw AppError.notFound('Venta no encontrada.');

      const sale = sales[idx]!;
      if (sale.status === 'CANCELLED' || sale.status === 'PAID') {
        throw AppError.conflict(`La venta ya está en estado ${sale.status}.`);
      }

      const addPaid = Math.round(paymentsInput.reduce((a, p) => a + p.amount, 0) * 100) / 100;
      if (addPaid <= 0 || addPaid > sale.balanceDue) {
        throw AppError.badRequest('El monto a cobrar supera el saldo pendiente o es inválido.');
      }

      let cashMovementIds: string[] = [];
      let cashSessionId: string | undefined;

      await runWithWal(this.storage, {
        operationType: 'COLLECT_SALE_PAYMENT',
        idempotencyKey,
        context: { saleId },
        steps: [
          {
            name: 'RECORD_CASH',
            execute: async () => {
              const res = await this.cashService.appendSaleMovementsInTx(
                actor.userId,
                paymentsInput.map((p) => ({
                  type: 'SALE_PAYMENT',
                  method: p.method,
                  amount: p.amount,
                  description: `Cobro saldo ${sale.receiptNumber}`,
                  saleId: sale.id,
                  idempotencyKey,
                }))
              );
              cashMovementIds = res.movementIds;
              cashSessionId = res.sessionId;
            },
            compensate: async () => {
              await this.cashService.revertMovementsInTx(cashMovementIds);
            },
          },
          {
            name: 'UPDATE_SALE_AND_RECEIVABLES',
            execute: async () => {
              const now = nowIso();
              const newPayments: SalePayment[] = paymentsInput.map((p) => ({
                id: generateId(),
                method: p.method,
                amount: p.amount,
                paidAt: now,
                reference: p.reference,
                cashSessionId,
                recordedBy: actor.userId,
              }));

              sale.payments.push(...newPayments);
              sale.paidAmount = Math.round((sale.paidAmount + addPaid) * 100) / 100;
              sale.balanceDue = Math.round((sale.totalAmount - sale.paidAmount) * 100) / 100;
              sale.status = sale.balanceDue === 0 ? 'PAID' : 'PARTIAL';
              sale.version += 1;
              sale.updatedAt = now;

              sales[idx] = sale;
              await this.repo.saveSales(yearMonth, sales);

              if (sale.clientId) {
                const receivables = await this.repo.getReceivables();
                const rec = receivables[sale.clientId];
                if (rec) {
                  rec.totalDebt = Math.max(0, Math.round((rec.totalDebt - addPaid) * 100) / 100);
                  if (sale.balanceDue === 0) {
                    rec.openSaleIds = rec.openSaleIds.filter((id) => id !== sale.id);
                  }
                  rec.updatedAt = now;
                  receivables[sale.clientId] = rec;
                  await this.repo.saveReceivables(receivables);
                }
              }
            },
          },
        ],
        buildResult: () => sale,
      });

      return sale;
    });
  }

  async cancelSale(
    actor: AuthUserContext,
    idempotencyKey: string,
    saleId: string,
    yearMonth: string,
    reason: string
  ): Promise<Sale> {
    return this.coordinator.execute('cancelSale', idempotencyKey, async () => {
      const sales = await this.repo.listSales(yearMonth);
      const idx = sales.findIndex((s) => s.id === saleId);
      if (idx === -1) throw AppError.notFound('Venta no encontrada.');

      const sale = sales[idx]!;
      if (sale.status === 'CANCELLED') {
        throw AppError.conflict('La venta ya fue anulada.');
      }

      if (sale.deductedLots && sale.deductedLots.length > 0) {
        await this.inventoryService.restoreFromSale(
          actor.userId,
          sale.id,
          sale.deductedLots,
          `Anulación venta ${sale.receiptNumber}: ${reason}`
        );
      }

      if (sale.paidAmount > 0) {
        const byMethod = new Map<PaymentMethod, number>();
        for (const p of sale.payments) {
          byMethod.set(p.method, (byMethod.get(p.method) ?? 0) + p.amount);
        }
        await this.cashService.appendSaleMovementsInTx(
          actor.userId,
          Array.from(byMethod.entries()).map(([method, amount]) => ({
            type: 'REFUND',
            method,
            amount,
            description: `Anulación venta ${sale.receiptNumber}`,
            saleId: sale.id,
            idempotencyKey,
          }))
        );
      }

      if (sale.balanceDue > 0 && sale.clientId) {
        const receivables = await this.repo.getReceivables();
        const rec = receivables[sale.clientId];
        if (rec) {
          rec.totalDebt = Math.max(0, Math.round((rec.totalDebt - sale.balanceDue) * 100) / 100);
          rec.openSaleIds = rec.openSaleIds.filter((id) => id !== sale.id);
          rec.updatedAt = nowIso();
          receivables[sale.clientId] = rec;
          await this.repo.saveReceivables(receivables);
        }
      }

      sale.status = 'CANCELLED';
      sale.cancellationReason = reason.trim();
      sale.cancelledAt = nowIso();
      sale.version += 1;
      sale.updatedAt = sale.cancelledAt;
      sales[idx] = sale;
      await this.repo.saveSales(yearMonth, sales);

      await this.recordAudit({
        userId: actor.userId,
        username: actor.username,
        action: 'CANCEL_SALE',
        module: 'sales',
        entityType: 'Sale',
        entityId: sale.id,
        metadata: { reason },
      });

      return sale;
    });
  }

  async listSales(yearMonth: string): Promise<Sale[]> {
    return this.repo.listSales(yearMonth);
  }

  async getReceipt(saleId: string): Promise<InternalReceipt> {
    const receipt = await this.repo.getReceipt(saleId);
    if (!receipt) throw AppError.notFound('Comprobante interno no encontrado.');
    return receipt;
  }

  async listReceivables() {
    const map = await this.repo.getReceivables();
    return Object.values(map).filter((r) => r.totalDebt > 0);
  }
}
