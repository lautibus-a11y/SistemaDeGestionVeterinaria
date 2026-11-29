import { Hono } from 'hono';
import { z } from 'zod';
import { PERMISSIONS } from '@vet/shared';
import { AppEnv } from '../../../shared/env.js';
import { parseJsonBody, requireIdempotencyKey, requirePermission } from '../../../shared/http.js';
import { currentYearMonth } from '../../../shared/id.js';
import { InventoryService } from '../application/inventory.service.js';

const categorySchema = z.object({
  name: z.string().min(2).max(80),
  description: z.string().max(250).optional(),
});

const supplierSchema = z.object({
  businessName: z.string().min(2).max(120),
  taxId: z.string().max(40).optional(),
  phone: z.string().max(40).optional(),
  email: z.string().email().optional().or(z.literal('')),
  address: z.string().max(200).optional(),
  notes: z.string().max(500).optional(),
});

const productSchema = z.object({
  sku: z.string().max(40).optional(),
  barcode: z.string().max(60).optional(),
  name: z.string().min(2).max(150),
  description: z.string().max(500).optional(),
  categoryId: z.string().min(1),
  unit: z.enum(['UNIT', 'ML', 'G', 'BOX', 'DOSE']),
  costPrice: z.number().min(0),
  salePrice: z.number().min(0),
  minStock: z.number().min(0),
  initialStock: z.number().min(0).optional(),
  tracksExpiration: z.boolean(),
});

const purchaseSchema = z.object({
  supplierId: z.string().min(1),
  invoiceNumber: z.string().max(60).optional(),
  purchasedAt: z.string().optional(),
  notes: z.string().max(500).optional(),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        quantity: z.number().positive(),
        unitCost: z.number().min(0),
        lotCode: z.string().max(60).optional(),
        expirationDate: z.string().optional(),
      })
    )
    .min(1),
});

const adjustmentSchema = z.object({
  productId: z.string().min(1),
  type: z.enum(['IN', 'OUT', 'ADJUSTMENT']),
  quantityDelta: z.number().refine((v) => v !== 0, 'El delta no puede ser 0'),
  reason: z.string().min(3).max(250),
  lotCode: z.string().max(60).optional(),
  expirationDate: z.string().optional(),
});

export function createInventoryRoutes(
  getService: (c: { env: AppEnv['Bindings'] }) => InventoryService
) {
  const app = new Hono<AppEnv>();

  app.get('/catalog', requirePermission(PERMISSIONS.INVENTORY_READ), async (c) => {
    const data = await getService(c).getCatalogWithStock();
    return c.json(data);
  });

  app.post('/categories', requirePermission(PERMISSIONS.INVENTORY_WRITE), async (c) => {
    const body = await parseJsonBody(c, categorySchema);
    const category = await getService(c).createCategory(
      c.get('authUser')!,
      body.name,
      body.description
    );
    return c.json({ category }, 201);
  });

  app.delete('/categories/:id', requirePermission(PERMISSIONS.INVENTORY_WRITE), async (c) => {
    await getService(c).deleteCategory(c.get('authUser')!, c.req.param('id'));
    return c.json({ ok: true });
  });

  app.post('/suppliers', requirePermission(PERMISSIONS.INVENTORY_WRITE), async (c) => {
    const body = await parseJsonBody(c, supplierSchema);
    const supplier = await getService(c).createSupplier(c.get('authUser')!, {
      ...body,
      email: body.email || undefined,
    });
    return c.json({ supplier }, 201);
  });

  app.post('/products', requirePermission(PERMISSIONS.INVENTORY_WRITE), async (c) => {
    const body = await parseJsonBody(c, productSchema);
    const product = await getService(c).createProduct(c.get('authUser')!, body);
    return c.json({ product }, 201);
  });

  app.patch('/products/:id', requirePermission(PERMISSIONS.INVENTORY_WRITE), async (c) => {
    const body = await parseJsonBody(
      c,
      productSchema.partial().extend({ isActive: z.boolean().optional() })
    );
    const product = await getService(c).updateProduct(c.get('authUser')!, c.req.param('id'), body);
    return c.json({ product });
  });

  app.delete('/products/:id', requirePermission(PERMISSIONS.INVENTORY_WRITE), async (c) => {
    await getService(c).deleteProduct(c.get('authUser')!, c.req.param('id'));
    return c.json({ ok: true });
  });

  app.get('/purchases', requirePermission(PERMISSIONS.INVENTORY_READ), async (c) => {
    const ym = c.req.query('month') ?? currentYearMonth();
    const purchases = await getService(c).listPurchases(ym);
    return c.json({ purchases });
  });

  app.post('/purchases', requirePermission(PERMISSIONS.INVENTORY_PURCHASE), async (c) => {
    const idempotencyKey = requireIdempotencyKey(c);
    const body = await parseJsonBody(c, purchaseSchema);
    const purchase = await getService(c).registerPurchase(c.get('authUser')!, idempotencyKey, body);
    return c.json({ purchase }, 201);
  });

  app.post('/adjustments', requirePermission(PERMISSIONS.INVENTORY_ADJUST), async (c) => {
    const idempotencyKey = requireIdempotencyKey(c);
    const body = await parseJsonBody(c, adjustmentSchema);
    const movement = await getService(c).adjustStock(c.get('authUser')!, idempotencyKey, body);
    return c.json({ movement }, 201);
  });

  app.get('/movements', requirePermission(PERMISSIONS.INVENTORY_READ), async (c) => {
    const ym = c.req.query('month') ?? currentYearMonth();
    const movements = await getService(c).listMovements(ym, c.req.query('productId'));
    return c.json({ movements });
  });

  app.get('/alerts', requirePermission(PERMISSIONS.INVENTORY_READ), async (c) => {
    const alerts = await getService(c).getAlerts();
    return c.json(alerts);
  });

  return app;
}
