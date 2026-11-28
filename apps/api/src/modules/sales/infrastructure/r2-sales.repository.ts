import { ObjectStoragePort, updateJsonWithOcc } from '../../../shared/storage.js';
import { AccountReceivable, InternalReceipt, Sale } from '../domain/entities.js';
import { SalesRepositoryPort } from '../domain/ports.js';

const COUNTERS_KEY = 'data/sales/counters.json';
const RECEIVABLES_KEY = 'data/sales/receivables.json';

export class R2SalesRepository implements SalesRepositoryPort {
  constructor(private readonly storage: ObjectStoragePort) {}

  async nextReceiptNumber(): Promise<string> {
    const updated = await updateJsonWithOcc<{ lastNumber: number }>(
      this.storage,
      COUNTERS_KEY,
      () => ({ lastNumber: 0 }),
      (c) => ({ lastNumber: c.lastNumber + 1 })
    );
    return `INT-${String(updated.lastNumber).padStart(6, '0')}`;
  }

  async listSales(yearMonth: string): Promise<Sale[]> {
    const obj = await this.storage.getJson<Sale[]>(`data/sales/sales/${yearMonth}.json`);
    return obj?.data ?? [];
  }

  async saveSales(yearMonth: string, sales: Sale[]): Promise<void> {
    await updateJsonWithOcc<Sale[]>(
      this.storage,
      `data/sales/sales/${yearMonth}.json`,
      () => [],
      () => sales
    );
  }

  async getReceivables(): Promise<Record<string, AccountReceivable>> {
    const obj = await this.storage.getJson<Record<string, AccountReceivable>>(RECEIVABLES_KEY);
    return obj?.data ?? {};
  }

  async saveReceivables(map: Record<string, AccountReceivable>): Promise<void> {
    await updateJsonWithOcc<Record<string, AccountReceivable>>(
      this.storage,
      RECEIVABLES_KEY,
      () => ({}),
      () => map
    );
  }

  async getReceipt(saleId: string): Promise<InternalReceipt | null> {
    const obj = await this.storage.getJson<InternalReceipt>(`data/sales/receipts/${saleId}.json`);
    return obj?.data ?? null;
  }

  async saveReceipt(receipt: InternalReceipt): Promise<void> {
    await this.storage.putJson(`data/sales/receipts/${receipt.saleId}.json`, receipt);
  }
}
