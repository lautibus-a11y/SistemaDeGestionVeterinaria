import { ObjectStoragePort, updateJsonWithOcc } from '../../../shared/storage.js';
import { InventoryCatalog, Purchase, StockMovement, StockStateMap } from '../domain/entities.js';
import { InventoryRepositoryPort } from '../domain/ports.js';

const CATALOG_KEY = 'data/inventory/catalog.json';
const STOCK_STATE_KEY = 'data/inventory/stock-state.json';

function emptyCatalog(): InventoryCatalog {
  return { categories: [], suppliers: [], products: [] };
}

export class R2InventoryRepository implements InventoryRepositoryPort {
  constructor(private readonly storage: ObjectStoragePort) {}

  async getCatalog(): Promise<InventoryCatalog> {
    const obj = await this.storage.getJson<InventoryCatalog>(CATALOG_KEY);
    return obj?.data ?? emptyCatalog();
  }

  async saveCatalog(catalog: InventoryCatalog): Promise<void> {
    await updateJsonWithOcc<InventoryCatalog>(
      this.storage,
      CATALOG_KEY,
      emptyCatalog,
      () => catalog
    );
  }

  async getStockState(): Promise<StockStateMap> {
    const obj = await this.storage.getJson<StockStateMap>(STOCK_STATE_KEY);
    return obj?.data ?? {};
  }

  async saveStockState(state: StockStateMap): Promise<void> {
    await updateJsonWithOcc<StockStateMap>(
      this.storage,
      STOCK_STATE_KEY,
      () => ({}),
      () => state
    );
  }

  async listPurchases(yearMonth: string): Promise<Purchase[]> {
    const obj = await this.storage.getJson<Purchase[]>(`data/inventory/purchases/${yearMonth}.json`);
    return obj?.data ?? [];
  }

  async savePurchases(yearMonth: string, purchases: Purchase[]): Promise<void> {
    await updateJsonWithOcc<Purchase[]>(
      this.storage,
      `data/inventory/purchases/${yearMonth}.json`,
      () => [],
      () => purchases
    );
  }

  async listMovements(yearMonth: string): Promise<StockMovement[]> {
    const obj = await this.storage.getJson<StockMovement[]>(
      `data/inventory/movements/${yearMonth}.json`
    );
    return obj?.data ?? [];
  }

  async appendMovements(yearMonth: string, movements: StockMovement[]): Promise<void> {
    await updateJsonWithOcc<StockMovement[]>(
      this.storage,
      `data/inventory/movements/${yearMonth}.json`,
      () => [],
      (current) => [...movements, ...current]
    );
  }
}
