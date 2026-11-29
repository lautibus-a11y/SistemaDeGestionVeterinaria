import { AppError, ProductUnit, StockMovementType } from '@vet/shared';
import { CoordinatorExecutor } from '../../../shared/coordinator-client.js';
import { AuthUserContext } from '../../../shared/env.js';
import { currentYearMonth, generateId, nowIso } from '../../../shared/id.js';
import {
  Category,
  Product,
  ProductStockState,
  Purchase,
  PurchaseItem,
  StockLot,
  StockMovement,
  Supplier,
} from '../domain/entities.js';
import { InventoryRepositoryPort } from '../domain/ports.js';
import { AuditFn } from '../../veterinary/application/veterinary.service.js';

export interface DeductedLotDetail {
  productId: string;
  quantity: number;
  lotDeductions: { lotCode: string; expirationDate?: string; quantity: number }[];
}

export class InventoryService {
  constructor(
    private readonly repo: InventoryRepositoryPort,
    private readonly coordinator: CoordinatorExecutor,
    private readonly recordAudit: AuditFn,
    private readonly getSettings: () => Promise<{
      allowNegativeStock: boolean;
      expirationAlertDays: number;
    }>
  ) {}

  async getCatalogWithStock() {
    const [catalog, stock] = await Promise.all([this.repo.getCatalog(), this.repo.getStockState()]);
    return {
      categories: catalog.categories.filter((c) => c.isActive !== false),
      suppliers: catalog.suppliers.filter((s) => s.isActive !== false),
      products: catalog.products
        .filter((p) => p.isActive !== false)
        .map((p) => ({
          ...p,
          stock: stock[p.id]?.totalQuantity ?? 0,
          lots: stock[p.id]?.lots ?? [],
        })),
    };
  }

  async createCategory(actor: AuthUserContext, name: string, description?: string): Promise<Category> {
    const catalog = await this.repo.getCatalog();
    const now = nowIso();
    const category: Category = {
      id: generateId(),
      version: 1,
      name: name.trim(),
      description: description?.trim(),
      isActive: true,
      createdAt: now,
      updatedAt: now,
      createdBy: actor.userId,
    };
    catalog.categories.push(category);
    await this.repo.saveCatalog(catalog);
    return category;
  }

  async createSupplier(
    actor: AuthUserContext,
    input: {
      businessName: string;
      taxId?: string;
      phone?: string;
      email?: string;
      address?: string;
      notes?: string;
    }
  ): Promise<Supplier> {
    const catalog = await this.repo.getCatalog();
    const now = nowIso();
    const supplier: Supplier = {
      id: generateId(),
      version: 1,
      businessName: input.businessName.trim(),
      taxId: input.taxId?.trim(),
      phone: input.phone?.trim(),
      email: input.email?.trim(),
      address: input.address?.trim(),
      notes: input.notes?.trim(),
      isActive: true,
      createdAt: now,
      updatedAt: now,
      createdBy: actor.userId,
    };
    catalog.suppliers.push(supplier);
    await this.repo.saveCatalog(catalog);
    return supplier;
  }

  async createProduct(
    actor: AuthUserContext,
    input: {
      sku?: string;
      barcode?: string;
      name: string;
      description?: string;
      categoryId: string;
      unit: ProductUnit;
      costPrice: number;
      salePrice: number;
      minStock: number;
      initialStock?: number;
      tracksExpiration: boolean;
    }
  ): Promise<Product> {
    const catalog = await this.repo.getCatalog();
    const productId = generateId();
    const normalizedSku =
      input.sku && input.sku.trim().length > 0
        ? input.sku.trim().toUpperCase()
        : `PRD-${productId.slice(0, 6).toUpperCase()}`;
    if (catalog.products.some((p) => p.isActive && p.sku === normalizedSku)) {
      throw AppError.conflict(`Ya existe un producto activo con SKU ${normalizedSku}.`);
    }
    if (!catalog.categories.some((c) => c.id === input.categoryId && c.isActive)) {
      throw AppError.badRequest('Categoría inválida.');
    }

    const now = nowIso();
    const product: Product = {
      id: productId,
      version: 1,
      sku: normalizedSku,
      barcode: input.barcode?.trim(),
      name: input.name.trim(),
      description: input.description?.trim(),
      categoryId: input.categoryId,
      unit: input.unit,
      costPrice: input.costPrice,
      salePrice: input.salePrice,
      minStock: input.minStock,
      tracksExpiration: input.tracksExpiration,
      isActive: true,
      createdAt: now,
      updatedAt: now,
      createdBy: actor.userId,
    };
    catalog.products.push(product);
    await this.repo.saveCatalog(catalog);

    if (input.initialStock && input.initialStock > 0) {
      const stockState = await this.repo.getStockState();
      stockState[product.id] = {
        productId: product.id,
        totalQuantity: input.initialStock,
        lots: [],
        updatedAt: now,
      };
      await this.repo.saveStockState(stockState);
      await this.repo.appendMovements(currentYearMonth(now), [
        {
          id: generateId(),
          productId: product.id,
          type: 'IN',
          quantityDelta: input.initialStock,
          previousQuantity: 0,
          newQuantity: input.initialStock,
          reason: 'Stock inicial al crear producto',
          occurredAt: now,
          recordedBy: actor.userId,
        },
      ]);
    }

    return product;
  }

  async updateProduct(
    _actor: AuthUserContext,
    productId: string,
    patch: Partial<{
      name: string;
      description: string;
      categoryId: string;
      unit: ProductUnit;
      costPrice: number;
      salePrice: number;
      minStock: number;
      tracksExpiration: boolean;
      isActive: boolean;
    }>
  ): Promise<Product> {
    const catalog = await this.repo.getCatalog();
    const idx = catalog.products.findIndex((p) => p.id === productId);
    if (idx === -1) throw AppError.notFound('Producto no encontrado.');

    const updated: Product = {
      ...catalog.products[idx]!,
      ...patch,
      version: catalog.products[idx]!.version + 1,
      updatedAt: nowIso(),
    };
    catalog.products[idx] = updated;
    await this.repo.saveCatalog(catalog);
    return updated;
  }

  async deleteCategory(actor: AuthUserContext, categoryId: string): Promise<void> {
    const catalog = await this.repo.getCatalog();
    const idx = catalog.categories.findIndex((c) => c.id === categoryId && c.isActive !== false);
    if (idx === -1) throw AppError.notFound('Categoría no encontrada.');

    const hasProducts = catalog.products.some(
      (p) => p.isActive !== false && p.categoryId === categoryId
    );
    if (hasProducts) {
      throw AppError.conflict(
        'No se puede eliminar la categoría porque tiene productos activos asociados.'
      );
    }

    const now = nowIso();
    catalog.categories[idx] = {
      ...catalog.categories[idx]!,
      isActive: false,
      deletedAt: now,
      updatedAt: now,
      version: catalog.categories[idx]!.version + 1,
    };
    await this.repo.saveCatalog(catalog);
    await this.recordAudit({
      userId: actor.userId,
      username: actor.username,
      action: 'DELETE_CATEGORY',
      module: 'inventory',
      entityType: 'Category',
      entityId: categoryId,
    });
  }

  async deleteProduct(actor: AuthUserContext, productId: string): Promise<void> {
    const [catalog, stock] = await Promise.all([this.repo.getCatalog(), this.repo.getStockState()]);
    const idx = catalog.products.findIndex((p) => p.id === productId && p.isActive !== false);
    if (idx === -1) throw AppError.notFound('Producto no encontrado.');

    const currentStock = stock[productId]?.totalQuantity ?? 0;
    if (currentStock > 0) {
      throw AppError.conflict(
        `No se puede eliminar "${catalog.products[idx]!.name}" porque tiene ${currentStock} unidades en stock. Ajustá el stock a 0 primero.`
      );
    }

    const now = nowIso();
    catalog.products[idx] = {
      ...catalog.products[idx]!,
      isActive: false,
      deletedAt: now,
      updatedAt: now,
      version: catalog.products[idx]!.version + 1,
    };
    await this.repo.saveCatalog(catalog);
    await this.recordAudit({
      userId: actor.userId,
      username: actor.username,
      action: 'DELETE_PRODUCT',
      module: 'inventory',
      entityType: 'Product',
      entityId: productId,
    });
  }

  async registerPurchase(
    actor: AuthUserContext,
    idempotencyKey: string,
    input: {
      supplierId: string;
      invoiceNumber?: string;
      purchasedAt?: string;
      items: PurchaseItem[];
      notes?: string;
    }
  ): Promise<Purchase> {
    return this.coordinator.execute('registerPurchase', idempotencyKey, async () => {
      const [catalog, stockState] = await Promise.all([
        this.repo.getCatalog(),
        this.repo.getStockState(),
      ]);

      if (!catalog.suppliers.some((s) => s.id === input.supplierId && s.isActive)) {
        throw AppError.badRequest('Proveedor inválido o inactivo.');
      }

      const now = nowIso();
      const purchasedAt = input.purchasedAt ?? now;
      const ym = currentYearMonth(purchasedAt);
      const movements: StockMovement[] = [];
      let totalCost = 0;

      for (const item of input.items) {
        const product = catalog.products.find((p) => p.id === item.productId && p.isActive);
        if (!product) {
          throw AppError.badRequest(`Producto inválido: ${item.productId}`);
        }
        if (product.tracksExpiration && !item.expirationDate) {
          throw AppError.badRequest(
            `El producto "${product.name}" requiere fecha de vencimiento por lote.`
          );
        }

        totalCost += item.quantity * item.unitCost;
        const currentState: ProductStockState = stockState[product.id] ?? {
          productId: product.id,
          totalQuantity: 0,
          lots: [],
          updatedAt: now,
        };
        const prevQty = currentState.totalQuantity;
        const nextQty = prevQty + item.quantity;

        const lotCode = item.lotCode?.trim() || `L-${purchasedAt.slice(0, 10)}`;
        const lots = [...currentState.lots];
        const existingLotIdx = lots.findIndex(
          (l) => l.lotCode === lotCode && l.expirationDate === item.expirationDate
        );
        if (existingLotIdx >= 0) {
          lots[existingLotIdx] = {
            ...lots[existingLotIdx]!,
            quantity: lots[existingLotIdx]!.quantity + item.quantity,
          };
        } else {
          lots.push({
            lotCode,
            expirationDate: item.expirationDate,
            quantity: item.quantity,
          });
        }

        stockState[product.id] = {
          productId: product.id,
          totalQuantity: nextQty,
          lots,
          updatedAt: now,
        };

        product.costPrice = item.unitCost;
        product.updatedAt = now;

        movements.push({
          id: generateId(),
          productId: product.id,
          type: 'PURCHASE',
          quantityDelta: item.quantity,
          previousQuantity: prevQty,
          newQuantity: nextQty,
          lotCode,
          reason: `Compra a proveedor${input.invoiceNumber ? ` #${input.invoiceNumber}` : ''}`,
          referenceType: 'Purchase',
          idempotencyKey,
          occurredAt: purchasedAt,
          recordedBy: actor.userId,
        });
      }

      const purchase: Purchase = {
        id: generateId(),
        version: 1,
        supplierId: input.supplierId,
        invoiceNumber: input.invoiceNumber?.trim(),
        purchasedAt,
        items: input.items,
        totalCost,
        notes: input.notes?.trim(),
        status: 'CONFIRMED',
        createdAt: now,
        updatedAt: now,
        createdBy: actor.userId,
      };

      for (const m of movements) {
        m.referenceId = purchase.id;
      }

      const purchases = await this.repo.listPurchases(ym);
      purchases.unshift(purchase);

      await this.repo.saveStockState(stockState);
      await this.repo.saveCatalog(catalog);
      await this.repo.savePurchases(ym, purchases);
      await this.repo.appendMovements(ym, movements);

      await this.recordAudit({
        userId: actor.userId,
        username: actor.username,
        action: 'REGISTER_PURCHASE',
        module: 'inventory',
        entityType: 'Purchase',
        entityId: purchase.id,
        metadata: { totalCost },
      });

      return purchase;
    });
  }

  async adjustStock(
    actor: AuthUserContext,
    idempotencyKey: string,
    input: {
      productId: string;
      type: Extract<StockMovementType, 'IN' | 'OUT' | 'ADJUSTMENT'>;
      quantityDelta: number;
      reason: string;
      lotCode?: string;
      expirationDate?: string;
    }
  ): Promise<StockMovement> {
    return this.coordinator.execute('adjustStock', idempotencyKey, async () => {
      const [catalog, stockState, settings] = await Promise.all([
        this.repo.getCatalog(),
        this.repo.getStockState(),
        this.getSettings(),
      ]);

      const product = catalog.products.find((p) => p.id === input.productId);
      if (!product) throw AppError.notFound('Producto no encontrado.');

      const now = nowIso();
      const currentState = stockState[product.id] ?? {
        productId: product.id,
        totalQuantity: 0,
        lots: [],
        updatedAt: now,
      };
      const prevQty = currentState.totalQuantity;
      const newQty = prevQty + input.quantityDelta;

      if (!settings.allowNegativeStock && newQty < 0) {
        throw AppError.conflict(
          `Stock insuficiente para "${product.name}" (disponible: ${prevQty}).`,
          'INSUFFICIENT_STOCK',
          { productId: product.id, available: prevQty }
        );
      }

      const lots = [...currentState.lots];
      if (input.quantityDelta > 0 && input.lotCode) {
        lots.push({
          lotCode: input.lotCode,
          expirationDate: input.expirationDate,
          quantity: input.quantityDelta,
        });
      }

      stockState[product.id] = {
        productId: product.id,
        totalQuantity: newQty,
        lots,
        updatedAt: now,
      };

      const movement: StockMovement = {
        id: generateId(),
        productId: product.id,
        type: input.type,
        quantityDelta: input.quantityDelta,
        previousQuantity: prevQty,
        newQuantity: newQty,
        lotCode: input.lotCode,
        reason: input.reason.trim(),
        idempotencyKey,
        occurredAt: now,
        recordedBy: actor.userId,
      };

      await this.repo.saveStockState(stockState);
      await this.repo.appendMovements(currentYearMonth(now), [movement]);
      await this.recordAudit({
        userId: actor.userId,
        username: actor.username,
        action: 'ADJUST_STOCK',
        module: 'inventory',
        entityType: 'Product',
        entityId: product.id,
        metadata: { delta: input.quantityDelta, reason: input.reason },
      });

      return movement;
    });
  }

  /**
   * Called inside Sales WAL coordinator: deducts stock using FEFO and returns lot breakdown
   * so it can be cleanly compensated if a downstream step fails.
   */
  async deductForSale(
    actorId: string,
    saleId: string,
    items: { productId: string; quantity: number }[],
    idempotencyKey: string
  ): Promise<DeductedLotDetail[]> {
    const [catalog, stockState, settings] = await Promise.all([
      this.repo.getCatalog(),
      this.repo.getStockState(),
      this.getSettings(),
    ]);
    const now = nowIso();
    const movements: StockMovement[] = [];
    const details: DeductedLotDetail[] = [];

    for (const item of items) {
      const product = catalog.products.find((p) => p.id === item.productId && p.isActive);
      if (!product) {
        throw AppError.badRequest(`Producto inválido o inactivo: ${item.productId}`);
      }
      const state = stockState[product.id] ?? {
        productId: product.id,
        totalQuantity: 0,
        lots: [],
        updatedAt: now,
      };
      if (!settings.allowNegativeStock && state.totalQuantity < item.quantity) {
        throw AppError.conflict(
          `Stock insuficiente para "${product.name}" (disponible: ${state.totalQuantity}, solicitado: ${item.quantity}).`,
          'INSUFFICIENT_STOCK',
          { productId: product.id, available: state.totalQuantity, requested: item.quantity }
        );
      }

      // FEFO: sort lots by earliest expirationDate first
      const sortedLots = [...state.lots].sort((a, b) => {
        if (!a.expirationDate && !b.expirationDate) return 0;
        if (!a.expirationDate) return 1;
        if (!b.expirationDate) return -1;
        return a.expirationDate.localeCompare(b.expirationDate);
      });

      let remaining = item.quantity;
      const lotDeductions: DeductedLotDetail['lotDeductions'] = [];
      const nextLots: StockLot[] = [];

      for (const lot of sortedLots) {
        if (remaining <= 0) {
          if (lot.quantity > 0) nextLots.push(lot);
          continue;
        }
        const take = Math.min(lot.quantity, remaining);
        if (take > 0) {
          lotDeductions.push({
            lotCode: lot.lotCode,
            expirationDate: lot.expirationDate,
            quantity: take,
          });
          remaining -= take;
        }
        if (lot.quantity - take > 0) {
          nextLots.push({ ...lot, quantity: lot.quantity - take });
        }
      }

      const prevQty = state.totalQuantity;
      const newQty = prevQty - item.quantity;
      stockState[product.id] = {
        productId: product.id,
        totalQuantity: newQty,
        lots: nextLots,
        updatedAt: now,
      };

      details.push({ productId: product.id, quantity: item.quantity, lotDeductions });
      movements.push({
        id: generateId(),
        productId: product.id,
        type: 'SALE',
        quantityDelta: -item.quantity,
        previousQuantity: prevQty,
        newQuantity: newQty,
        reason: `Venta #${saleId.slice(0, 8)}`,
        referenceType: 'Sale',
        referenceId: saleId,
        idempotencyKey,
        occurredAt: now,
        recordedBy: actorId,
      });
    }

    const writes: Promise<unknown>[] = [this.repo.saveStockState(stockState)];
    if (movements.length > 0) {
      writes.push(this.repo.appendMovements(currentYearMonth(now), movements));
    }
    await Promise.all(writes);
    return details;
  }

  async restoreFromSale(
    actorId: string,
    saleId: string,
    details: DeductedLotDetail[],
    reason: string
  ): Promise<void> {
    if (details.length === 0) return;
    const stockState = await this.repo.getStockState();
    const now = nowIso();
    const movements: StockMovement[] = [];

    for (const d of details) {
      const current = stockState[d.productId] ?? {
        productId: d.productId,
        totalQuantity: 0,
        lots: [],
        updatedAt: now,
      };
      const prevQty = current.totalQuantity;
      const newQty = prevQty + d.quantity;
      const lots = [...current.lots];

      for (const ld of d.lotDeductions) {
        const idx = lots.findIndex(
          (l) => l.lotCode === ld.lotCode && l.expirationDate === ld.expirationDate
        );
        if (idx >= 0) {
          lots[idx] = { ...lots[idx]!, quantity: lots[idx]!.quantity + ld.quantity };
        } else {
          lots.push({
            lotCode: ld.lotCode,
            expirationDate: ld.expirationDate,
            quantity: ld.quantity,
          });
        }
      }

      stockState[d.productId] = {
        productId: d.productId,
        totalQuantity: newQty,
        lots,
        updatedAt: now,
      };

      movements.push({
        id: generateId(),
        productId: d.productId,
        type: 'SALE_REVERSAL',
        quantityDelta: d.quantity,
        previousQuantity: prevQty,
        newQuantity: newQty,
        reason,
        referenceType: 'Sale',
        referenceId: saleId,
        occurredAt: now,
        recordedBy: actorId,
      });
    }

    await this.repo.saveStockState(stockState);
    await this.repo.appendMovements(currentYearMonth(now), movements);
  }

  async getAlerts() {
    const [catalog, stockState, settings] = await Promise.all([
      this.repo.getCatalog(),
      this.repo.getStockState(),
      this.getSettings(),
    ]);
    const nowMs = Date.now();
    const thresholdMs = nowMs + settings.expirationAlertDays * 24 * 60 * 60 * 1000;

    const lowStock: { productId: string; sku: string; name: string; current: number; min: number }[] = [];
    const expiringLots: {
      productId: string;
      name: string;
      lotCode: string;
      expirationDate: string;
      quantity: number;
      expired: boolean;
    }[] = [];

    for (const p of catalog.products) {
      if (!p.isActive) continue;
      const state = stockState[p.id];
      const qty = state?.totalQuantity ?? 0;
      if (qty <= p.minStock) {
        lowStock.push({
          productId: p.id,
          sku: p.sku,
          name: p.name,
          current: qty,
          min: p.minStock,
        });
      }
      for (const lot of state?.lots ?? []) {
        if (!lot.expirationDate || lot.quantity <= 0) continue;
        const expMs = new Date(lot.expirationDate).getTime();
        if (expMs <= thresholdMs) {
          expiringLots.push({
            productId: p.id,
            name: p.name,
            lotCode: lot.lotCode,
            expirationDate: lot.expirationDate,
            quantity: lot.quantity,
            expired: expMs < nowMs,
          });
        }
      }
    }

    return { lowStock, expiringLots };
  }

  async listMovements(yearMonth: string, productId?: string): Promise<StockMovement[]> {
    const list = await this.repo.listMovements(yearMonth);
    return productId ? list.filter((m) => m.productId === productId) : list;
  }

  async listPurchases(yearMonth: string): Promise<Purchase[]> {
    return this.repo.listPurchases(yearMonth);
  }
}
