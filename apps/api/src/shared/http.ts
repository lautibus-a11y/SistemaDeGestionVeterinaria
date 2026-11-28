import { Context, MiddlewareHandler } from 'hono';
import { ZodSchema } from 'zod';
import { AppError, Permission, hasPermission } from '@vet/shared';
import { AppEnv } from './env.js';

export function handleApiError(err: unknown, c: Context<AppEnv>): Response {
  if (err instanceof AppError) {
    return c.json(
      {
        error: {
          code: err.code,
          message: err.message,
          ...(err.details ? { details: err.details } : {}),
        },
      },
      err.status as 400 | 401 | 403 | 404 | 409 | 412 | 500
    );
  }
  console.error('Unhandled API error:', err);
  return c.json(
    {
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Error interno del servidor.',
      },
    },
    500
  );
}

export async function parseJsonBody<T>(c: Context, schema: ZodSchema<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    throw AppError.badRequest('Cuerpo JSON inválido o vacío.');
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw AppError.badRequest('Datos de entrada inválidos.', {
      issues: parsed.error.issues.map((i) => ({
        path: i.path.join('.'),
        message: i.message,
      })),
    });
  }
  return parsed.data;
}

export function requirePermission(permission: Permission): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const user = c.get('authUser');
    if (!user) {
      throw AppError.unauthorized();
    }
    if (!hasPermission(user.permissions, permission)) {
      throw AppError.forbidden();
    }
    await next();
  };
}

export function requireIdempotencyKey(c: Context): string {
  const key = c.req.header('Idempotency-Key')?.trim();
  if (!key || key.length < 8 || key.length > 128) {
    throw AppError.badRequest('Cabecera Idempotency-Key requerida (8 a 128 caracteres).');
  }
  return key;
}
