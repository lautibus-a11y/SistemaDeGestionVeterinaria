import { BaseEntity, ProductUnit, StockMovementType } from '@vet/shared';

export interface Category extends BaseEntity {
  name: string;
  description?: string;
  isActive: boolean;
}

export interface Supplier extends BaseEntity {
  businessName: string;
  taxId?: string;
  phone?: string;
  email?: string;
  address?: string;
  notes?: string;
  isActive: boolean;
}

export interface Product extends BaseEntity {
  sku: string;
  barcode?: string;
  name: string;
  description?: string;
  categoryId: string;
  unit: ProductUnit;
  costPrice: number;
  salePrice: number;
  minStock: number;
  tracksExpiration: boolean;
  isActive: boolean;
}

export interface InventoryCatalog {
  categories: Category[];
  suppliers: Supplier[];
  products: Product[];
}

export interface StockLot {
  lotCode: string;
  expirationDate?: string;
  quantity: number;
}

export interface ProductStockState {
  productId: string;
  totalQuantity: number;
  lots: StockLot[];
  updatedAt: string;
}

export type StockStateMap = Record<string, ProductStockState>;

export interface PurchaseItem {
  productId: string;
  quantity: number;
  unitCost: number;
  lotCode?: string;
  expirationDate?: string;
}

export interface Purchase extends BaseEntity {
  supplierId: string;
  invoiceNumber?: string;
  purchasedAt: string;
  items: PurchaseItem[];
  totalCost: number;
  notes?: string;
  status: 'CONFIRMED' | 'CANCELLED';
}

export interface StockMovement {
  id: string;
  productId: string;
  type: StockMovementType;
  quantityDelta: number;
  previousQuantity: number;
  newQuantity: number;
  lotCode?: string;
  reason: string;
  referenceType?: string;
  referenceId?: string;
  idempotencyKey?: string;
  occurredAt: string;
  recordedBy: string;
}
