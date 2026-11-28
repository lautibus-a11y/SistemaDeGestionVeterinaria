import { CashMovementType, CashSessionStatus, PaymentMethod } from '@vet/shared';

export interface CashMovement {
  id: string;
  cashSessionId: string;
  type: CashMovementType;
  category: string;
  method: PaymentMethod;
  amount: number;
  description: string;
  referenceType?: string;
  referenceId?: string;
  occurredAt: string;
  recordedBy: string;
  idempotencyKey?: string;
}

export interface CashSession {
  id: string;
  openedAt: string;
  openedBy: string;
  openedByName: string;
  openingAmount: number;
  closedAt?: string;
  closedBy?: string;
  expectedCashAmount?: number;
  countedCashAmount?: number;
  difference?: number;
  totalsByMethod?: Record<PaymentMethod, number>;
  status: CashSessionStatus;
  notes?: string;
  movements: CashMovement[];
}
