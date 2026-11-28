import { InventoryCatalog, Purchase, StockMovement, StockStateMap } from './entities.js';

export interface InventoryRepositoryPort {
  getCatalog(): Promise<InventoryCatalog>;
  saveCatalog(catalog: InventoryCatalog): Promise<void>;

  getStockState(): Promise<StockStateMap>;
  saveStockState(state: StockStateMap): Promise<void>;

  listPurchases(yearMonth: string): Promise<Purchase[]>;
  savePurchases(yearMonth: string, purchases: Purchase[]): Promise<void>;

  listMovements(yearMonth: string): Promise<StockMovement[]>;
  appendMovements(yearMonth: string, movements: StockMovement[]): Promise<void>;
}
