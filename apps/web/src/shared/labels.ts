export const APPOINTMENT_STATUS_LABEL: Record<string, string> = {
  SCHEDULED: 'Programado',
  CONFIRMED: 'Confirmado',
  IN_PROGRESS: 'En atención',
  COMPLETED: 'Completado',
  CANCELLED: 'Cancelado',
  NO_SHOW: 'No asistió',
};

export const APPOINTMENT_STATUS_BADGE: Record<string, string> = {
  SCHEDULED: 'badge-info',
  CONFIRMED: 'badge-primary',
  IN_PROGRESS: 'badge-warning',
  COMPLETED: 'badge-success',
  CANCELLED: 'badge-danger',
  NO_SHOW: 'badge-danger',
};

export const SALE_STATUS_LABEL: Record<string, string> = {
  PAID: 'Pagada',
  PARTIAL: 'Pago parcial',
  PENDING: 'Pendiente',
  CANCELLED: 'Anulada',
};

export const PAYMENT_METHOD_LABEL: Record<string, string> = {
  CASH: 'Efectivo',
  DEBIT: 'Débito',
  CREDIT: 'Crédito',
  TRANSFER: 'Transferencia',
  OTHER: 'Otro',
};

export const CASH_MOVEMENT_LABEL: Record<string, string> = {
  INCOME: 'Ingreso',
  EXPENSE: 'Egreso',
  SALE_PAYMENT: 'Cobro de venta',
  REFUND: 'Reembolso',
};

export const STOCK_MOVEMENT_LABEL: Record<string, string> = {
  IN: 'Ingreso',
  OUT: 'Egreso',
  ADJUSTMENT: 'Ajuste',
  SALE: 'Venta',
  SALE_REVERSAL: 'Reversión de venta',
  PURCHASE: 'Compra',
};

export const WEIGHT_SOURCE_LABEL: Record<string, string> = {
  CONSULTATION: 'Consulta',
  MANUAL: 'Manual',
};

export const ROLE_LABEL: Record<string, string> = {
  admin: 'Administrador',
  veterinarian: 'Veterinario',
  receptionist: 'Recepcionista',
};

export function labelOf(map: Record<string, string>, key?: string | null): string {
  if (!key) return '—';
  return map[key] ?? key;
}
