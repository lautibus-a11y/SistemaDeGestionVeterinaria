import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { PERMISSIONS } from '@vet/shared';
import { AdminService } from './modules/administration/application/admin.service.js';
import { R2AdminRepository } from './modules/administration/infrastructure/r2-admin.repository.js';
import {
  createAdminRoutes,
  createAuthRoutes,
} from './modules/administration/presentation/admin.routes.js';
import { CashService } from './modules/cash/application/cash.service.js';
import { R2CashRepository } from './modules/cash/infrastructure/r2-cash.repository.js';
import { createCashRoutes } from './modules/cash/presentation/cash.routes.js';
import { InventoryService } from './modules/inventory/application/inventory.service.js';
import { R2InventoryRepository } from './modules/inventory/infrastructure/r2-inventory.repository.js';
import { createInventoryRoutes } from './modules/inventory/presentation/inventory.routes.js';
import { SalesService } from './modules/sales/application/sales.service.js';
import { R2SalesRepository } from './modules/sales/infrastructure/r2-sales.repository.js';
import { createSalesRoutes } from './modules/sales/presentation/sales.routes.js';
import { VeterinaryService } from './modules/veterinary/application/veterinary.service.js';
import { R2VeterinaryRepository } from './modules/veterinary/infrastructure/r2-veterinary.repository.js';
import { createVeterinaryRoutes } from './modules/veterinary/presentation/veterinary.routes.js';
import { CoordinatorExecutor } from './shared/coordinator-client.js';
import { verifyJwt } from './shared/crypto.js';
import { AppEnv } from './shared/env.js';
import { handleApiError, requirePermission } from './shared/http.js';
import { currentYearMonth } from './shared/id.js';
import { ObjectStoragePort } from './shared/storage.js';

export interface AppDependencies {
  getStorage: (env: AppEnv['Bindings']) => ObjectStoragePort;
  getCoordinator: (env: AppEnv['Bindings']) => CoordinatorExecutor;
}

export function createApiApp(deps: AppDependencies): Hono<AppEnv> {
  const app = new Hono<AppEnv>();

  app.onError((err, c) => handleApiError(err, c));

  app.use('*', async (c, next) => {
    await next();
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('X-Frame-Options', 'DENY');
    c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  });

  app.use('/api/*', async (c, next) => {
    const allowedOrigin = c.env?.ALLOWED_ORIGIN || 'http://localhost:5173';
    const selfOrigin = new URL(c.req.url).origin;
    const middleware = cors({
      origin: (origin) =>
        !origin || origin === allowedOrigin || origin === selfOrigin ? origin : allowedOrigin,
      credentials: true,
      allowHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key'],
      allowMethods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    });
    return middleware(c, next);
  });

  const buildServices = (env: AppEnv['Bindings']) => {
    const storage = deps.getStorage(env);
    const coordinator = deps.getCoordinator(env);
    const jwtSecret = env?.JWT_SECRET || 'dev-insecure-secret-change-in-prod';

    const adminRepo = new R2AdminRepository(storage);
    const adminService = new AdminService(adminRepo, jwtSecret);
    const recordAudit = adminService.recordAudit.bind(adminService);

    const salesRepo = new R2SalesRepository(storage);
    const vetRepo = new R2VeterinaryRepository(storage);
    const vetService = new VeterinaryService(vetRepo, recordAudit, async (clientId) => {
      const receivables = await salesRepo.getReceivables();
      return receivables[clientId]?.totalDebt ?? 0;
    });

    const invRepo = new R2InventoryRepository(storage);
    const invService = new InventoryService(
      invRepo,
      coordinator,
      recordAudit,
      async () => {
        const s = await adminService.getSettings();
        return {
          allowNegativeStock: s.allowNegativeStock,
          expirationAlertDays: s.expirationAlertDays,
        };
      }
    );

    const cashRepo = new R2CashRepository(storage);
    const cashService = new CashService(cashRepo, coordinator, recordAudit);

    const salesService = new SalesService(
      salesRepo,
      storage,
      coordinator,
      invService,
      cashService,
      recordAudit,
      async () => (await adminService.getSettings()).clinicName
    );

    return { adminService, vetService, invService, cashService, salesService };
  };

  // JWT Auth middleware for protected routes
  app.use('/api/*', async (c, next) => {
    const path = c.req.path;
    if (
      path === '/api/health' ||
      path === '/api/auth/status' ||
      path === '/api/auth/bootstrap' ||
      path === '/api/auth/login' ||
      path === '/api/auth/refresh' ||
      path === '/api/auth/logout'
    ) {
      return next();
    }
    const authHeader = c.req.header('Authorization');
    if (authHeader?.startsWith('Bearer ')) {
      const token = authHeader.slice(7);
      const jwtSecret = c.env?.JWT_SECRET || 'dev-insecure-secret-change-in-prod';
      const payload = await verifyJwt(token, jwtSecret);
      if (payload) {
        c.set('authUser', {
          userId: payload.sub,
          username: payload.username,
          fullName: payload.fullName,
          roleIds: payload.roleIds,
          permissions: payload.permissions,
        });
      }
    } else if (c.env?.DISABLE_AUTH === 'true') {
      c.set('authUser', {
        userId: 'local-admin',
        username: 'admin',
        fullName: 'Administrador Local',
        roleIds: ['admin'],
        permissions: [PERMISSIONS.ALL],
      });
    }
    return next();
  });

  app.get('/api/health', (c) => c.json({ status: 'ok', service: 'veterinaria-api' }));

  app.route(
    '/api/auth',
    createAuthRoutes((c) => buildServices(c.env).adminService)
  );
  app.route(
    '/api/admin',
    createAdminRoutes((c) => buildServices(c.env).adminService)
  );

  // Dashboard transversal consolidado
  app.get('/api/dashboard', requirePermission(PERMISSIONS.DASHBOARD_READ), async (c) => {
    const { vetService, invService, cashService, salesService } = buildServices(c.env);
    const today = new Date().toISOString().slice(0, 10);
    const ym = currentYearMonth();

    const [appointments, alerts, cashSession, sales, receivables] = await Promise.all([
      vetService.listAppointments(ym),
      invService.getAlerts(),
      cashService.getCurrentSession(),
      salesService.listSales(ym),
      salesService.listReceivables(),
    ]);

    const todayAppointments = appointments.filter((a) => a.scheduledAt.startsWith(today));
    const todaySales = sales.filter((s) => s.createdAt.startsWith(today) && s.status !== 'CANCELLED');
    const todayRevenue = todaySales.reduce((acc, s) => acc + s.totalAmount, 0);
    const totalReceivables = receivables.reduce((acc, r) => acc + r.totalDebt, 0);

    return c.json({
      today,
      appointmentsTodayCount: todayAppointments.length,
      appointmentsToday: todayAppointments.slice(0, 10),
      lowStockCount: alerts.lowStock.length,
      expiringLotsCount: alerts.expiringLots.length,
      cashSessionOpen: cashSession?.status === 'OPEN',
      cashExpectedAmount: cashSession?.expectedCashAmount ?? 0,
      salesTodayCount: todaySales.length,
      todayRevenue,
      totalReceivables,
    });
  });

  app.route(
    '/api/veterinary',
    createVeterinaryRoutes((c) => buildServices(c.env).vetService)
  );
  app.route(
    '/api/inventory',
    createInventoryRoutes((c) => buildServices(c.env).invService)
  );
  app.route(
    '/api/cash',
    createCashRoutes((c) => buildServices(c.env).cashService)
  );
  app.route(
    '/api/sales',
    createSalesRoutes((c) => buildServices(c.env).salesService)
  );

  app.all('*', async (c) => {
    if (!c.req.path.startsWith('/api/') && c.env?.ASSETS) {
      return c.env.ASSETS.fetch(c.req.raw);
    }
    return c.json({ error: { code: 'NOT_FOUND', message: 'Ruta no encontrada.' } }, 404);
  });

  return app;
}
