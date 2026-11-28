export interface BaseEntity {
  id: string;
  version: number;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  deletedAt?: string | null;
}

export type PaymentMethod = 'CASH' | 'DEBIT' | 'CREDIT' | 'TRANSFER' | 'OTHER';

export type PetSpecies = 'DOG' | 'CAT' | 'OTHER';
export type PetSex = 'M' | 'F' | 'UNKNOWN';
export type AppointmentStatus =
  | 'SCHEDULED'
  | 'CONFIRMED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'NO_SHOW';

export const VALID_APPOINTMENT_TRANSITIONS: Record<AppointmentStatus, AppointmentStatus[]> = {
  SCHEDULED: ['CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW'],
  CONFIRMED: ['IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW'],
  IN_PROGRESS: ['COMPLETED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
  NO_SHOW: [],
};

export type ProductUnit = 'UNIT' | 'ML' | 'G' | 'BOX' | 'DOSE';
export type StockMovementType =
  | 'IN'
  | 'OUT'
  | 'ADJUSTMENT'
  | 'SALE'
  | 'SALE_REVERSAL'
  | 'PURCHASE';

export type SaleStatus = 'PENDING' | 'PARTIAL' | 'PAID' | 'CANCELLED';
export type SaleItemType = 'PRODUCT' | 'CONSULTATION' | 'TREATMENT' | 'OTHER';

export type CashSessionStatus = 'OPEN' | 'CLOSED';
export type CashMovementType = 'INCOME' | 'EXPENSE' | 'SALE_PAYMENT' | 'REFUND';

export interface ApiErrorPayload {
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
}
