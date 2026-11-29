import { BaseEntity, PaymentMethod, SaleItemType, SaleStatus } from '@vet/shared';
import { DeductedLotDetail } from '../../inventory/application/inventory.service.js';

export interface SaleItem {
  itemType: SaleItemType;
  referenceId?: string;
  description: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

export interface SalePayment {
  id: string;
  method: PaymentMethod;
  amount: number;
  paidAt: string;
  reference?: string;
  cashSessionId?: string;
  recordedBy: string;
}

export interface FiscalDocumentRef {
  provider: 'ARCA';
  externalId?: string;
  cae?: string;
  status: 'NOT_REQUESTED' | 'ISSUED' | 'FAILED';
}

export interface Sale extends BaseEntity {
  receiptNumber: string;
  clientId?: string;
  clientName?: string;
  petId?: string;
  petName?: string;
  items: SaleItem[];
  payments: SalePayment[];
  subtotal: number;
  discountAmount: number;
  totalAmount: number;
  paidAmount: number;
  balanceDue: number;
  status: SaleStatus;
  deductedLots?: DeductedLotDetail[];
  cancellationReason?: string;
  cancelledAt?: string;
  fiscalRef?: FiscalDocumentRef;
}

export interface AccountReceivable {
  clientId: string;
  clientName?: string;
  totalDebt: number;
  openSaleIds: string[];
  updatedAt: string;
}

export interface InternalReceipt {
  id: string;
  receiptNumber: string;
  saleId: string;
  issuedAt: string;
  clinicName: string;
  clientName?: string;
  petName?: string;
  items: SaleItem[];
  payments: SalePayment[];
  subtotal: number;
  discountAmount: number;
  totalAmount: number;
  paidAmount: number;
  balanceDue: number;
  disclaimer: 'Comprobante interno — No válido como factura fiscal';
}
