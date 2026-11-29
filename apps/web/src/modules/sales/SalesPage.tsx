import { FormEvent, useEffect, useState } from 'react';
import { PaymentMethod } from '@vet/shared';
import { IconPlus, IconReceipt, PageHeader } from '../../components/Icons.js';
import { Modal } from '../../components/ui.js';
import { ApiClientError, apiRequest, newIdempotencyKey } from '../../shared/api-client.js';
import { labelOf, PAYMENT_METHOD_LABEL, SALE_STATUS_LABEL } from '../../shared/labels.js';
import { ReceiptData, useSalesDraft } from '../../shared/sales-draft-context.js';
import { useSubmitLock } from '../../shared/use-submit-lock.js';

interface SaleRow {
  id: string;
  receiptNumber: string;
  clientName?: string;
  petName?: string;
  totalAmount: number;
  paidAmount: number;
  balanceDue: number;
  status: string;
  createdAt: string;
}

interface ReceivableRow {
  clientId: string;
  clientName?: string;
  totalDebt: number;
  openSaleIds: string[];
}

const STATUS_BADGE: Record<string, string> = {
  PAID: 'badge-success',
  PARTIAL: 'badge-warning',
  PENDING: 'badge-info',
  CANCELLED: 'badge-danger',
};

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function buildReceiptHtml(receipt: ReceiptData): string {
  const rows = receipt.items
    .map(
      (item) =>
        `<tr><td>${escapeHtml(item.description)}</td><td style="text-align:right">${item.quantity}</td><td style="text-align:right">$${item.unitPrice.toLocaleString()}</td><td style="text-align:right">$${item.total.toLocaleString()}</td></tr>`
    )
    .join('');
  const paymentsHtml =
    receipt.payments.length > 0
      ? receipt.payments.map((p) => `<li>${escapeHtml(labelOf(PAYMENT_METHOD_LABEL, p.method))}: $${p.amount.toLocaleString()}</li>`).join('')
      : '<li>Cuenta pendiente</li>';

  return `<!doctype html><html lang="es"><head><meta charset="utf-8" /><title>Boleta ${escapeHtml(receipt.receiptNumber)}</title>
  <style>body{font-family:sans-serif;color:#0f172a;max-width:680px;margin:24px auto;padding:16px}.header{display:flex;justify-content:space-between;border-bottom:2px solid #0d9488;padding-bottom:12px;margin-bottom:16px}h1{margin:0;font-size:20px;color:#0f766e}table{width:100%;border-collapse:collapse;margin-bottom:16px;font-size:14px}th,td{border-bottom:1px solid #e2e8f0;padding:8px 6px;text-align:left}th{background:#f8fafc;font-size:12px;text-transform:uppercase;color:#64748b}.totals{margin-left:auto;max-width:260px;font-size:14px}.totals div{display:flex;justify-content:space-between;padding:4px 0}.totals .grand{font-weight:700;font-size:16px;border-top:1px solid #cbd5e1;padding-top:8px}.disclaimer{margin-top:24px;padding-top:12px;border-top:1px dashed #cbd5e1;font-size:12px;color:#64748b;text-align:center}</style>
  </head><body>
  <div class="header"><div><h1>${escapeHtml(receipt.clinicName)}</h1><div style="font-size:13px;color:#475569;">Boleta Interna</div></div><div style="text-align:right"><strong>${escapeHtml(receipt.receiptNumber)}</strong><br/><span style="font-size:12px;color:#475569;">${escapeHtml(receipt.issuedAt.replace('T', ' ').slice(0, 16))}</span></div></div>
  <div style="font-size:13px;margin-bottom:16px;"><strong>Cliente:</strong> ${escapeHtml(receipt.clientName ?? 'Consumidor final')}${receipt.petName ? ` · <strong>Paciente:</strong> ${escapeHtml(receipt.petName)}` : ''}</div>
  <table><thead><tr><th>Descripción</th><th style="text-align:right">Cant.</th><th style="text-align:right">P. Unit</th><th style="text-align:right">Subtotal</th></tr></thead><tbody>${rows}</tbody></table>
  <div class="totals"><div><span>Subtotal</span><span>$${receipt.subtotal.toLocaleString()}</span></div>${receipt.discountAmount > 0 ? `<div><span>Descuento</span><span>-$${receipt.discountAmount.toLocaleString()}</span></div>` : ''}<div class="grand"><span>Total</span><span>$${receipt.totalAmount.toLocaleString()}</span></div><div><span>Abonado</span><span>$${receipt.paidAmount.toLocaleString()}</span></div><div><span>Saldo pendiente</span><span>$${receipt.balanceDue.toLocaleString()}</span></div></div>
  <div style="margin-top:16px;font-size:13px;"><strong>Pagos:</strong><ul style="margin:6px 0 0 18px;padding:0;">${paymentsHtml}</ul></div>
  <div class="disclaimer">${escapeHtml(receipt.disclaimer)}</div></body></html>`;
}

export function SalesPage() {
  const { openNewSale, salesVersion } = useSalesDraft();
  const [tab, setTab] = useState<'sales' | 'receivables'>('sales');
  const [sales, setSales] = useState<SaleRow[]>([]);
  const [receivables, setReceivables] = useState<ReceivableRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const { submitting, runLocked } = useSubmitLock();

  const [receiptModal, setReceiptModal] = useState<ReceiptData | null>(null);
  const [collectSale, setCollectSale] = useState<SaleRow | null>(null);
  const [cancelSaleTarget, setCancelSaleTarget] = useState<SaleRow | null>(null);

  const [collectMethod, setCollectMethod] = useState<PaymentMethod>('CASH');
  const [collectAmount, setCollectAmount] = useState('');
  const [cancelReason, setCancelReason] = useState('');

  const month = new Date().toISOString().slice(0, 7);

  const load = async () => {
    try {
      const [sRes, recRes] = await Promise.all([
        apiRequest<{ sales: SaleRow[] }>(`/api/sales?month=${month}`),
        apiRequest<{ receivables: ReceivableRow[] }>('/api/sales/receivables'),
      ]);
      setSales(sRes.sales);
      setReceivables(recRes.receivables);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Error al cargar ventas.');
    }
  };

  useEffect(() => {
    void load();
  }, [salesVersion]);

  const handleCollectPayment = async (e: FormEvent) => {
    e.preventDefault();
    if (!collectSale) return;
    setError(null);
    await runLocked(async () => {
      try {
        await apiRequest(`/api/sales/${collectSale.id}/payments`, {
          method: 'POST',
          idempotencyKey: newIdempotencyKey(),
          body: JSON.stringify({
            month: collectSale.createdAt.slice(0, 7),
            payments: [{ method: collectMethod, amount: Number(collectAmount) }],
          }),
        });
        setCollectSale(null);
        void load();
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : 'Error al registrar cobro.');
      }
    });
  };

  const handleCancelSale = async (e: FormEvent) => {
    e.preventDefault();
    if (!cancelSaleTarget) return;
    setError(null);
    await runLocked(async () => {
      try {
        await apiRequest(`/api/sales/${cancelSaleTarget.id}/cancel`, {
          method: 'POST',
          idempotencyKey: newIdempotencyKey(),
          body: JSON.stringify({
            month: cancelSaleTarget.createdAt.slice(0, 7),
            reason: cancelReason,
          }),
        });
        setCancelSaleTarget(null);
        setCancelReason('');
        void load();
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : 'Error al anular venta.');
      }
    });
  };

  const handleOpenReceipt = async (saleId: string) => {
    try {
      const res = await apiRequest<{ receipt: ReceiptData }>(`/api/sales/${saleId}/receipt`);
      setReceiptModal(res.receipt);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'No se pudo cargar la boleta.');
    }
  };

  const handleDownloadReceipt = (receipt: ReceiptData) => {
    const blob = new Blob([buildReceiptHtml(receipt)], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `boleta-${receipt.receiptNumber}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handlePrintReceipt = (receipt: ReceiptData) => {
    const win = window.open('', '_blank', 'width=760,height=800');
    if (!win) {
      handleDownloadReceipt(receipt);
      return;
    }
    win.document.write(buildReceiptHtml(receipt));
    win.document.close();
    win.focus();
    win.print();
  };

  return (
    <div>
      <PageHeader
        title="Ventas y Cobros"
        subtitle="Punto de venta persistente, cuentas corrientes y boletas internas"
        actions={
          <button type="button" className="btn btn-primary" onClick={() => openNewSale()}>
            <IconPlus size={16} /> <span>Nueva Venta</span>
          </button>
        }
      />

      {error && !collectSale && !cancelSaleTarget && <div className="alert-error">{error}</div>}

      <div style={{ marginBottom: '1rem' }}>
        <div className="segmented">
          <button type="button" className={`segmented-btn ${tab === 'sales' ? 'active' : ''}`} onClick={() => setTab('sales')}>
            Ventas ({sales.length})
          </button>
          <button type="button" className={`segmented-btn ${tab === 'receivables' ? 'active' : ''}`} onClick={() => setTab('receivables')}>
            Cuentas Pendientes ({receivables.length})
          </button>
        </div>
      </div>

      {tab === 'sales' && (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          {sales.length === 0 ? (
            <div className="empty-state">
              <IconReceipt size={28} />
              <div>Todavía no hay ventas registradas este mes.</div>
            </div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Comprobante</th><th>Cliente / Paciente</th><th>Total</th><th>Saldo</th><th>Estado</th><th style={{ textAlign: 'right' }}>Acciones</th></tr>
                </thead>
                <tbody>
                  {sales.map((s) => (
                    <tr key={s.id}>
                      <td><strong>{s.receiptNumber}</strong></td>
                      <td>
                        <div>{s.clientName ?? 'Consumidor final'}</div>
                        {s.petName && <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Paciente: {s.petName}</div>}
                      </td>
                      <td>${s.totalAmount.toLocaleString()}</td>
                      <td>${s.balanceDue.toLocaleString()}</td>
                      <td><span className={`badge ${STATUS_BADGE[s.status] ?? 'badge-neutral'}`}>{labelOf(SALE_STATUS_LABEL, s.status)}</span></td>
                      <td style={{ textAlign: 'right', display: 'flex', gap: '0.35rem', justifyContent: 'flex-end' }}>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleOpenReceipt(s.id)}>
                          Boleta
                        </button>
                        {(s.status === 'PENDING' || s.status === 'PARTIAL') && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => {
                              setError(null); setCollectSale(s); setCollectAmount(String(s.balanceDue));
                            }}
                          >
                            Cobrar
                          </button>
                        )}
                        {s.status !== 'CANCELLED' && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ color: 'var(--danger)' }}
                            onClick={() => {
                              setError(null); setCancelSaleTarget(s);
                            }}
                          >
                            Anular
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'receivables' && (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          {receivables.length === 0 ? (
            <div className="empty-state">No hay cuentas pendientes de cobro.</div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Cliente</th><th>Ventas abiertas</th><th>Deuda Total</th></tr></thead>
                <tbody>
                  {receivables.map((r) => (
                    <tr key={r.clientId}>
                      <td><strong>{r.clientName ?? r.clientId}</strong></td>
                      <td>{r.openSaleIds.length}</td>
                      <td><span className="badge badge-warning">${r.totalDebt.toLocaleString()}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <Modal open={Boolean(collectSale)} title={`Cobrar Saldo — ${collectSale?.receiptNumber ?? ''}`} onClose={() => setCollectSale(null)}>
        <form onSubmit={handleCollectPayment}>
          {error && <div className="alert-error">{error}</div>}
          <div className="field">
            <label>Método de Pago</label>
            <select value={collectMethod} onChange={(e) => setCollectMethod(e.target.value as PaymentMethod)}>
              <option value="CASH">Efectivo</option><option value="DEBIT">Débito</option><option value="CREDIT">Crédito</option><option value="TRANSFER">Transferencia</option>
            </select>
          </div>
          <div className="field"><label>Monto a cobrar (máx ${collectSale?.balanceDue.toLocaleString()})</label><input type="number" min="1" max={collectSale?.balanceDue} value={collectAmount} onChange={(e) => setCollectAmount(e.target.value)} required /></div>
          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={submitting}>
            {submitting ? 'Guardando...' : 'Registrar Cobro'}
          </button>
        </form>
      </Modal>

      <Modal open={Boolean(cancelSaleTarget)} title={`Anular Venta — ${cancelSaleTarget?.receiptNumber ?? ''}`} onClose={() => setCancelSaleTarget(null)}>
        <form onSubmit={handleCancelSale}>
          {error && <div className="alert-error">{error}</div>}
          <div className="field"><label>Motivo de anulación (obligatorio)</label><textarea value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} minLength={3} required /></div>
          <button type="submit" className="btn btn-danger" style={{ width: '100%' }} disabled={submitting}>
            {submitting ? 'Anulando...' : 'Confirmar Anulación y Revertir'}
          </button>
        </form>
      </Modal>

      <Modal open={Boolean(receiptModal)} title={`Boleta ${receiptModal?.receiptNumber ?? ''}`} onClose={() => setReceiptModal(null)}>
        {receiptModal && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>
              <strong>{receiptModal.clinicName}</strong>
              <span>{receiptModal.issuedAt.replace('T', ' ').slice(0, 16)}</span>
            </div>
            <div style={{ fontSize: '0.88rem', marginBottom: '0.75rem' }}>
              <div><strong>Cliente:</strong> {receiptModal.clientName ?? 'Consumidor final'}</div>
              {receiptModal.petName && <div><strong>Paciente:</strong> {receiptModal.petName}</div>}
            </div>
            <div className="table-wrap" style={{ marginBottom: '0.85rem' }}>
              <table>
                <thead><tr><th>Ítem</th><th style={{ textAlign: 'right' }}>Cant.</th><th style={{ textAlign: 'right' }}>Total</th></tr></thead>
                <tbody>
                  {receiptModal.items.map((item, idx) => (
                    <tr key={idx}><td>{item.description}</td><td style={{ textAlign: 'right' }}>{item.quantity}</td><td style={{ textAlign: 'right' }}>${item.total.toLocaleString()}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="card" style={{ background: 'var(--surface-subtle)', marginBottom: '0.85rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Total</span><strong>${receiptModal.totalAmount.toLocaleString()}</strong></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.88rem' }}><span>Abonado</span><span>${receiptModal.paidAmount.toLocaleString()}</span></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.88rem' }}><span>Saldo</span><span>${receiptModal.balanceDue.toLocaleString()}</span></div>
            </div>
            <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', textAlign: 'center' }}>{receiptModal.disclaimer}</p>
            <div className="grid-2">
              <button type="button" className="btn btn-secondary" onClick={() => handleDownloadReceipt(receiptModal)}>Descargar Boleta</button>
              <button type="button" className="btn btn-primary" onClick={() => handlePrintReceipt(receiptModal)}>Imprimir / PDF</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
