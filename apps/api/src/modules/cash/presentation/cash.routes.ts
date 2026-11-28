import { Hono } from 'hono';
import { z } from 'zod';
import { PERMISSIONS } from '@vet/shared';
import { AppEnv } from '../../../shared/env.js';
import { parseJsonBody, requireIdempotencyKey, requirePermission } from '../../../shared/http.js';
import { currentYearMonth } from '../../../shared/id.js';
import { CashService } from '../application/cash.service.js';

const openSchema = z.object({
  openingAmount: z.number().min(0),
  notes: z.string().max(300).optional(),
});

const movementSchema = z.object({
  type: z.enum(['INCOME', 'EXPENSE']),
  category: z.string().min(2).max(80),
  method: z.enum(['CASH', 'DEBIT', 'CREDIT', 'TRANSFER', 'OTHER']),
  amount: z.number().positive(),
  description: z.string().min(2).max(250),
});

const closeSchema = z.object({
  countedCashAmount: z.number().min(0),
  notes: z.string().max(300).optional(),
});

export function createCashRoutes(getService: (c: { env: AppEnv['Bindings'] }) => CashService) {
  const app = new Hono<AppEnv>();

  app.get('/current', requirePermission(PERMISSIONS.CASH_READ), async (c) => {
    const session = await getService(c).getCurrentSession();
    return c.json({ session });
  });

  app.post('/open', requirePermission(PERMISSIONS.CASH_OPERATE), async (c) => {
    const key = requireIdempotencyKey(c);
    const body = await parseJsonBody(c, openSchema);
    const session = await getService(c).openSession(
      c.get('authUser')!,
      key,
      body.openingAmount,
      body.notes
    );
    return c.json({ session }, 201);
  });

  app.post('/movements', requirePermission(PERMISSIONS.CASH_OPERATE), async (c) => {
    const key = requireIdempotencyKey(c);
    const body = await parseJsonBody(c, movementSchema);
    const movement = await getService(c).recordManualMovement(c.get('authUser')!, key, body);
    return c.json({ movement }, 201);
  });

  app.post('/close', requirePermission(PERMISSIONS.CASH_CLOSE), async (c) => {
    const key = requireIdempotencyKey(c);
    const body = await parseJsonBody(c, closeSchema);
    const session = await getService(c).closeSession(
      c.get('authUser')!,
      key,
      body.countedCashAmount,
      body.notes
    );
    return c.json({ session });
  });

  app.get('/sessions', requirePermission(PERMISSIONS.CASH_READ), async (c) => {
    const ym = c.req.query('month') ?? currentYearMonth();
    const sessions = await getService(c).listClosedSessions(ym);
    return c.json({ sessions });
  });

  app.get('/reports/economic', requirePermission(PERMISSIONS.REPORTS_READ), async (c) => {
    const ym = c.req.query('month') ?? currentYearMonth();
    const report = await getService(c).getEconomicReport(ym);
    return c.json({ report });
  });

  return app;
}
