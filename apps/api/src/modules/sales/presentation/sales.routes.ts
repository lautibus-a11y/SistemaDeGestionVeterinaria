import { Hono } from 'hono';
import { z } from 'zod';
import { PERMISSIONS } from '@vet/shared';
import { AppEnv } from '../../../shared/env.js';
import { parseJsonBody, requireIdempotencyKey, requirePermission } from '../../../shared/http.js';
import { currentYearMonth } from '../../../shared/id.js';
import { SalesService } from '../application/sales.service.js';

const paymentSchema = z.object({
  method: z.enum(['CASH', 'DEBIT', 'CREDIT', 'TRANSFER', 'OTHER']),
  amount: z.number().positive(),
  reference: z.string().max(100).optional(),
});

const createSaleSchema = z.object({
  clientId: z.string().optional(),
  clientName: z.string().max(120).optional(),
  petId: z.string().optional(),
  petName: z.string().max(120).optional(),
  items: z
    .array(
      z.object({
        itemType: z.enum(['PRODUCT', 'CONSULTATION', 'TREATMENT', 'OTHER']),
        referenceId: z.string().optional(),
        description: z.string().min(1).max(200),
        quantity: z.number().positive(),
        unitPrice: z.number().min(0),
      })
    )
    .min(1),
  discountAmount: z.number().min(0).optional(),
  payments: z.array(paymentSchema),
});

const collectPaymentSchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/),
  payments: z.array(paymentSchema).min(1),
});

const cancelSaleSchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/),
  reason: z.string().min(3).max(300),
});

export function createSalesRoutes(getService: (c: { env: AppEnv['Bindings'] }) => SalesService) {
  const app = new Hono<AppEnv>();

  app.get('/', requirePermission(PERMISSIONS.SALES_READ), async (c) => {
    const ym = c.req.query('month') ?? currentYearMonth();
    const sales = await getService(c).listSales(ym);
    return c.json({ sales });
  });

  app.post('/', requirePermission(PERMISSIONS.SALES_CREATE), async (c) => {
    const key = requireIdempotencyKey(c);
    const body = await parseJsonBody(c, createSaleSchema);
    const result = await getService(c).createSale(c.get('authUser')!, key, body);
    return c.json(result, 201);
  });

  app.post('/:id/payments', requirePermission(PERMISSIONS.SALES_COLLECT), async (c) => {
    const key = requireIdempotencyKey(c);
    const body = await parseJsonBody(c, collectPaymentSchema);
    const sale = await getService(c).recordPendingPayment(
      c.get('authUser')!,
      key,
      c.req.param('id'),
      body.month,
      body.payments
    );
    return c.json({ sale });
  });

  app.post('/:id/cancel', requirePermission(PERMISSIONS.SALES_CANCEL), async (c) => {
    const key = requireIdempotencyKey(c);
    const body = await parseJsonBody(c, cancelSaleSchema);
    const sale = await getService(c).cancelSale(
      c.get('authUser')!,
      key,
      c.req.param('id'),
      body.month,
      body.reason
    );
    return c.json({ sale });
  });

  app.get('/:id/receipt', requirePermission(PERMISSIONS.SALES_READ), async (c) => {
    const receipt = await getService(c).getReceipt(c.req.param('id'));
    return c.json({ receipt });
  });

  app.get('/receivables', requirePermission(PERMISSIONS.SALES_READ), async (c) => {
    const receivables = await getService(c).listReceivables();
    return c.json({ receivables });
  });

  return app;
}
