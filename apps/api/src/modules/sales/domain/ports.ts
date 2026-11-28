import { AccountReceivable, FiscalDocumentRef, InternalReceipt, Sale } from './entities.js';

export interface SalesRepositoryPort {
  nextReceiptNumber(): Promise<string>;
  listSales(yearMonth: string): Promise<Sale[]>;
  saveSales(yearMonth: string, sales: Sale[]): Promise<void>;
  getReceivables(): Promise<Record<string, AccountReceivable>>;
  saveReceivables(map: Record<string, AccountReceivable>): Promise<void>;
  getReceipt(saleId: string): Promise<InternalReceipt | null>;
  saveReceipt(receipt: InternalReceipt): Promise<void>;
}

export interface FiscalIntegrationPort {
  emitFiscalDocument(sale: Sale): Promise<FiscalDocumentRef>;
}

export class NoopFiscalAdapter implements FiscalIntegrationPort {
  async emitFiscalDocument(): Promise<FiscalDocumentRef> {
    return { provider: 'ARCA', status: 'NOT_REQUESTED' };
  }
}
