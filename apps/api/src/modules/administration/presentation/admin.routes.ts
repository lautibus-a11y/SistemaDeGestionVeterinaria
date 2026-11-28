import { Hono } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { z } from 'zod';
import { PERMISSIONS } from '@vet/shared';
import { AppEnv } from '../../../shared/env.js';
import { currentYearMonth } from '../../../shared/id.js';
import { parseJsonBody, requirePermission } from '../../../shared/http.js';
import { AdminService } from '../application/admin.service.js';

const bootstrapSchema = z.object({
  username: z.string().min(3).max(40),
  fullName: z.string().min(2).max(100),
  password: z.string().min(8).max(128),
  email: z.string().email().optional(),
  clinicName: z.string().min(2).max(120).optional(),
});

const loginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

const createUserSchema = z.object({
  username: z.string().min(3).max(40),
  fullName: z.string().min(2).max(100),
  password: z.string().min(8).max(128),
  email: z.string().email().optional(),
  roleIds: z.array(z.string().min(1)).min(1),
});

const updateUserSchema = z.object({
  fullName: z.string().min(2).max(100).optional(),
  email: z.string().email().optional(),
  roleIds: z.array(z.string().min(1)).min(1).optional(),
  isActive: z.boolean().optional(),
  password: z.string().min(8).max(128).optional(),
});

const updateRoleSchema = z.object({
  permissions: z.array(z.string().min(1)),
});

const updateSettingsSchema = z.object({
  clinicName: z.string().min(2).max(120).optional(),
  address: z.string().max(200).optional(),
  phone: z.string().max(50).optional(),
  email: z.string().email().optional(),
  taxId: z.string().max(40).optional(),
  currency: z.string().min(3).max(6).optional(),
  expirationAlertDays: z.number().int().min(1).max(365).optional(),
  allowNegativeStock: z.boolean().optional(),
  arcaEnabled: z.boolean().optional(),
});

function setRefreshCookie(c: Parameters<typeof setCookie>[0], refreshToken: string): void {
  const url = c.req.url;
  const isHttps = url.startsWith('https://');
  setCookie(c, 'vet_refresh', refreshToken, {
    httpOnly: true,
    secure: isHttps,
    sameSite: 'Lax',
    path: '/api/auth',
    maxAge: 7 * 24 * 60 * 60,
  });
}

export function createAuthRoutes(getAdminService: (c: { env: AppEnv['Bindings'] }) => AdminService) {
  const app = new Hono<AppEnv>();

  app.get('/status', async (c) => {
    const initialized = await getAdminService(c).hasAnyUser();
    const authDisabled = c.env?.DISABLE_AUTH === 'true';
    return c.json({ initialized, authDisabled });
  });

  app.post('/bootstrap', async (c) => {
    const body = await parseJsonBody(c, bootstrapSchema);
    const result = await getAdminService(c).bootstrapAdmin(body);
    setRefreshCookie(c, result.refreshToken);
    return c.json(
      {
        accessToken: result.accessToken,
        user: result.user,
        permissions: result.permissions,
      },
      201
    );
  });

  app.post('/login', async (c) => {
    const body = await parseJsonBody(c, loginSchema);
    const result = await getAdminService(c).login(body.username, body.password);
    setRefreshCookie(c, result.refreshToken);
    return c.json({
      accessToken: result.accessToken,
      user: result.user,
      permissions: result.permissions,
    });
  });

  app.post('/refresh', async (c) => {
    const token = getCookie(c, 'vet_refresh');
    if (!token) {
      return c.json({ error: { code: 'UNAUTHORIZED', message: 'Sin refresh token.' } }, 401);
    }
    const result = await getAdminService(c).refreshSession(token);
    setRefreshCookie(c, result.refreshToken);
    return c.json({
      accessToken: result.accessToken,
      user: result.user,
      permissions: result.permissions,
    });
  });

  app.post('/logout', async (c) => {
    const token = getCookie(c, 'vet_refresh');
    await getAdminService(c).logout(token);
    deleteCookie(c, 'vet_refresh', { path: '/api/auth' });
    return c.json({ ok: true });
  });

  app.get('/me', (c) => {
    const authUser = c.get('authUser');
    if (!authUser) {
      return c.json({ error: { code: 'UNAUTHORIZED', message: 'No autenticado.' } }, 401);
    }
    return c.json({ user: authUser });
  });

  return app;
}

export function createAdminRoutes(getAdminService: (c: { env: AppEnv['Bindings'] }) => AdminService) {
  const app = new Hono<AppEnv>();

  app.get('/users', requirePermission(PERMISSIONS.ADMIN_USERS), async (c) => {
    const users = await getAdminService(c).listUsers();
    return c.json({ users });
  });

  app.post('/users', requirePermission(PERMISSIONS.ADMIN_USERS), async (c) => {
    const body = await parseJsonBody(c, createUserSchema);
    const user = await getAdminService(c).createUser(c.get('authUser')!, body);
    return c.json({ user }, 201);
  });

  app.patch('/users/:id', requirePermission(PERMISSIONS.ADMIN_USERS), async (c) => {
    const body = await parseJsonBody(c, updateUserSchema);
    const user = await getAdminService(c).updateUser(c.get('authUser')!, c.req.param('id'), body);
    return c.json({ user });
  });

  app.get('/roles', requirePermission(PERMISSIONS.ADMIN_ROLES), async (c) => {
    const roles = await getAdminService(c).listRoles();
    return c.json({ roles });
  });

  app.patch('/roles/:id', requirePermission(PERMISSIONS.ADMIN_ROLES), async (c) => {
    const body = await parseJsonBody(c, updateRoleSchema);
    const role = await getAdminService(c).updateRolePermissions(
      c.get('authUser')!,
      c.req.param('id'),
      body.permissions
    );
    return c.json({ role });
  });

  app.get('/settings', requirePermission(PERMISSIONS.DASHBOARD_READ), async (c) => {
    const settings = await getAdminService(c).getSettings();
    return c.json({ settings });
  });

  app.patch('/settings', requirePermission(PERMISSIONS.ADMIN_SETTINGS), async (c) => {
    const body = await parseJsonBody(c, updateSettingsSchema);
    const settings = await getAdminService(c).updateSettings(c.get('authUser')!, body);
    return c.json({ settings });
  });

  app.get('/audit', requirePermission(PERMISSIONS.ADMIN_AUDIT), async (c) => {
    const ym = c.req.query('month') ?? currentYearMonth();
    const logs = await getAdminService(c).listAuditLogs(ym);
    return c.json({ logs });
  });

  app.get('/backups', requirePermission(PERMISSIONS.ADMIN_BACKUP), async (c) => {
    const backups = await getAdminService(c).listBackups();
    return c.json({ backups });
  });

  app.post('/backups', requirePermission(PERMISSIONS.ADMIN_BACKUP), async (c) => {
    const backup = await getAdminService(c).createBackup(c.get('authUser')!);
    return c.json({ backup }, 201);
  });

  app.post('/backups/:id/verify', requirePermission(PERMISSIONS.ADMIN_BACKUP), async (c) => {
    const verification = await getAdminService(c).verifyBackup(c.req.param('id'));
    return c.json({ verification });
  });

  return app;
}
