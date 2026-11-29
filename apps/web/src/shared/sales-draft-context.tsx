import React, { createContext, useContext, useState } from 'react';
import { PaymentMethod, SaleItemType } from '@vet/shared';

export interface CartItem {
  itemType: SaleItemType;
  referenceId?: string;
  description: string;
  quantity: number;
  unitPrice: number;
}

export interface PaymentDraft {
  method: PaymentMethod;
  amount: number;
}

export interface ReceiptData {
  id: string;
  receiptNumber: string;
  saleId: string;
  issuedAt: string;
  clinicName: string;
  clientName?: string;
  petName?: string;
  items: { description: string; quantity: number; unitPrice: number; total: number }[];
  payments: { method: string; amount: number }[];
  subtotal: number;
  discountAmount: number;
  totalAmount: number;
  paidAmount: number;
  balanceDue: number;
  disclaimer: string;
}

interface SalesDraftContextValue {
  mode: 'closed' | 'open' | 'minimized';
  clientId: string;
  clientName: string;
  petId: string;
  petName: string;
  cart: CartItem[];
  payments: PaymentDraft[];
  discount: string;
  payMethod: PaymentMethod;
  payAmount: string;
  salesVersion: number;
  setClient: (id: string, name: string) => void;
  setPet: (id: string, name: string) => void;
  setCart: React.Dispatch<React.SetStateAction<CartItem[]>>;
  setPayments: React.Dispatch<React.SetStateAction<PaymentDraft[]>>;
  setDiscount: (v: string) => void;
  setPayMethod: (m: PaymentMethod) => void;
  setPayAmount: (v: string) => void;
  openNewSale: (prefill?: {
    clientId?: string;
    clientName?: string;
    petId?: string;
    petName?: string;
    item?: CartItem;
  }) => void;
  minimizeSale: () => void;
  restoreSale: () => void;
  closeSale: () => void;
  notifySaleCompleted: () => void;
}

const SalesDraftContext = createContext<SalesDraftContextValue | null>(null);

export function SalesDraftProvider({ children }: { children: React.ReactNode }) {
  const [mode, setMode] = useState<'closed' | 'open' | 'minimized'>('closed');
  const [clientId, setClientId] = useState('');
  const [clientName, setClientName] = useState('');
  const [petId, setPetId] = useState('');
  const [petName, setPetName] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [payments, setPayments] = useState<PaymentDraft[]>([]);
  const [discount, setDiscount] = useState('0');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('CASH');
  const [payAmount, setPayAmount] = useState('');
  const [salesVersion, setSalesVersion] = useState(0);

  const setClient = (id: string, name: string) => {
    setClientId(id);
    setClientName(name);
    if (!id) {
      setPetId('');
      setPetName('');
    }
  };

  const setPet = (id: string, name: string) => {
    setPetId(id);
    setPetName(name);
  };

  const openNewSale: SalesDraftContextValue['openNewSale'] = (prefill) => {
    if (prefill) {
      if (prefill.clientId !== undefined) setClientId(prefill.clientId);
      if (prefill.clientName !== undefined) setClientName(prefill.clientName);
      if (prefill.petId !== undefined) setPetId(prefill.petId);
      if (prefill.petName !== undefined) setPetName(prefill.petName);
      if (prefill.item) setCart((prev) => [...prev, prefill.item!]);
    }
    setMode('open');
  };

  const minimizeSale = () => setMode('minimized');
  const restoreSale = () => setMode('open');

  const closeSale = () => {
    setMode('closed');
    setClientId('');
    setClientName('');
    setPetId('');
    setPetName('');
    setCart([]);
    setPayments([]);
    setDiscount('0');
    setPayAmount('');
  };

  const notifySaleCompleted = () => {
    setSalesVersion((v) => v + 1);
  };

  return (
    <SalesDraftContext.Provider
      value={{
        mode,
        clientId,
        clientName,
        petId,
        petName,
        cart,
        payments,
        discount,
        payMethod,
        payAmount,
        salesVersion,
        setClient,
        setPet,
        setCart,
        setPayments,
        setDiscount,
        setPayMethod,
        setPayAmount,
        openNewSale,
        minimizeSale,
        restoreSale,
        closeSale,
        notifySaleCompleted,
      }}
    >
      {children}
    </SalesDraftContext.Provider>
  );
}

export function useSalesDraft(): SalesDraftContextValue {
  const ctx = useContext(SalesDraftContext);
  if (!ctx) throw new Error('useSalesDraft debe usarse dentro de SalesDraftProvider');
  return ctx;
}
