export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'PRECONDITION_FAILED'
  | 'INSUFFICIENT_STOCK'
  | 'CASH_SESSION_REQUIRED'
  | 'CASH_SESSION_ALREADY_OPEN'
  | 'IDEMPOTENCY_CONFLICT'
  | 'INTERNAL_ERROR';

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly details?: Record<string, unknown>;

  constructor(
    code: ErrorCode,
    message: string,
    status: number,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.status = status;
    this.details = details;
  }

  static badRequest(message: string, details?: Record<string, unknown>): AppError {
    return new AppError('VALIDATION_ERROR', message, 400, details);
  }

  static unauthorized(message = 'No autenticado.'): AppError {
    return new AppError('UNAUTHORIZED', message, 401);
  }

  static forbidden(message = 'No tiene permisos para realizar esta acción.'): AppError {
    return new AppError('FORBIDDEN', message, 403);
  }

  static notFound(message = 'Recurso no encontrado.'): AppError {
    return new AppError('NOT_FOUND', message, 404);
  }

  static conflict(
    message: string,
    code: ErrorCode = 'CONFLICT',
    details?: Record<string, unknown>
  ): AppError {
    return new AppError(code, message, 409, details);
  }
}
