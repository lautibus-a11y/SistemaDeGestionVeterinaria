import { FormEvent, useEffect, useState } from 'react';
import { PaymentMethod } from '@vet/shared';
import { IconPlus, IconWallet, PageHeader } from '../../components/Icons.js';
import { Modal, StatCard } from '../../components/ui.js';
import { ApiClientError, apiRequest, newIdempotencyKey } from '../../shared/api-client.js';
import { CASH_MOVEMENT_LABEL, labelOf, PAYMENT_METHOD_LABEL } from '../../shared/labels.js';
import { useSubmitLock } from '../../shared/use-submit-lock.js';

interface CashSessionData {
  id: string;
  openedAt: string;
  openedByName: string;
  openingAmount: number;
  expectedCashAmount: number;
  countedCashAmount?: number;
  difference?: number;
  closedAt?: string;
  status: 'OPEN' | 'CLOSED';
  movements: {
    id: string;
    type: string;
    method: string;
    amount: number;
    description: string;
    occurredAt: string;
  }[];
}

interface EconomicReport {
  yearMonth: string;
  sessionCount: number;
  totalIncomes: number;
  totalExpenses: number;
  netResult: number;
}

export function CashPage() {
  const [tab, setTab] = useState<'current' | 'history'>('current');
  const [session, setSession] = useState<CashSessionData | null>(null);
  const [closedSessions, setClosedSessions] = useState<CashSessionData[]>([]);
  const [report, setReport] = useState<EconomicReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { submitting, runLocked } = useSubmitLock();
  const [modal, setModal] = useState<'open' | 'movement' | 'close' | null>(null);

  const [openingAmount, setOpeningAmount] = useState('0');
  const [countedAmount, setCountedAmount] = useState('0');
  const [movType, setMovType] = useState<'INCOME' | 'EXPENSE'>('EXPENSE');
  const [movMethod, setMovMethod] = useState<PaymentMethod>('CASH');
  const [movAmount, setMovAmount] = useState('');
  const [movDesc, setMovDesc] = useState('');

  const month = new Date().toISOString().slice(0, 7);

  const load = async () => {
    try {
      const [curRes, sesRes, repRes] = await Promise.all([
        apiRequest<{ session: CashSessionData | null }>('/api/cash/current'),
        apiRequest<{ sessions: CashSessionData[] }>(`/api/cash/sessions?month=${month}`),
        apiRequest<{ report: EconomicReport }>(`/api/cash/reports/economic?month=${month}`).catch(() => ({ report: null })),
      ]);
      setSession(curRes.session);
      setClosedSessions(sesRes.sessions);
      setReport(repRes.report);
      if (curRes.session) {
        setCountedAmount(String(curRes.session.expectedCashAmount));
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Error al cargar caja.');
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleOpen = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    await runLocked(async () => {
      try {
        await apiRequest('/api/cash/open', {
          method: 'POST',
          idempotencyKey: newIdempotencyKey(),
          body: JSON.stringify({ openingAmount: Number(openingAmount) }),
        });
        setModal(null);
        await load();
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : 'Error al abrir caja.');
      }
    });
  };

  const handleMovement = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    await runLocked(async () => {
      try {
        await apiRequest('/api/cash/movements', {
          method: 'POST',
          idempotencyKey: newIdempotencyKey(),
          body: JSON.stringify({
            type: movType,
            category: movType === 'INCOME' ? 'Ingreso manual' : 'Egreso manual',
            method: movMethod,
            amount: Number(movAmount),
            description: movDesc,
          }),
        });
        setMovAmount('');
        setMovDesc('');
        setModal(null);
        await load();
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : 'Error al registrar movimiento.');
      }
    });
  };

  const handleClose = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    await runLocked(async () => {
      try {
        await apiRequest('/api/cash/close', {
          method: 'POST',
          idempotencyKey: newIdempotencyKey(),
          body: JSON.stringify({ countedCashAmount: Number(countedAmount) }),
        });
        setModal(null);
        await load();
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : 'Error al cerrar caja.');
      }
    });
  };

  return (
    <div>
      <PageHeader
        title="Caja y Arqueo"
        subtitle="Apertura, movimientos, cierre e historial económico"
        actions={
          session ? (
            <>
              <button type="button" className="btn btn-secondary" onClick={() => { setError(null); setModal('movement'); }}>
                <IconPlus size={16} /> <span>Movimiento</span>
              </button>
              <button type="button" className="btn btn-danger" onClick={() => { setError(null); setModal('close'); }}>
                Cerrar Caja
              </button>
            </>
          ) : (
            <button type="button" className="btn btn-primary" onClick={() => { setError(null); setModal('open'); }}>
              <IconWallet size={16} /> <span>Abrir Caja</span>
            </button>
          )
        }
      />

      {error && !modal && <div className="alert-error">{error}</div>}

      <div style={{ marginBottom: '1rem' }}>
        <div className="segmented">
          <button type="button" className={`segmented-btn ${tab === 'current' ? 'active' : ''}`} onClick={() => setTab('current')}>
            Caja Actual
          </button>
          <button type="button" className={`segmented-btn ${tab === 'history' ? 'active' : ''}`} onClick={() => setTab('history')}>
            Historial y Reporte ({closedSessions.length})
          </button>
        </div>
      </div>

      {tab === 'current' && (
        !session ? (
          <div className="card">
            <div className="empty-state">
              <IconWallet size={32} />
              <div style={{ fontWeight: 600, color: 'var(--text)' }}>La caja está cerrada</div>
              <button type="button" className="btn btn-primary" onClick={() => setModal('open')}>Abrir Caja Ahora</button>
            </div>
          </div>
        ) : (
          <div style={{ display: 'grid', gap: '1rem' }}>
            <div className="grid-kpis" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
              <StatCard label="Efectivo Teórico" value={`$${session.expectedCashAmount.toLocaleString()}`} hint={`Apertura: $${session.openingAmount.toLocaleString()}`} tone="primary" icon={<IconWallet size={20} />} />
              <StatCard label="Responsable" value={session.openedByName} hint={`Abierta ${session.openedAt.replace('T', ' ').slice(0, 16)}`} tone="success" icon={<IconWallet size={20} />} />
              <StatCard label="Movimientos" value={session.movements.length} tone="neutral" icon={<IconPlus size={20} />} />
            </div>

            <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
              {session.movements.length === 0 ? (
                <div className="empty-state">Sin movimientos en esta sesión todavía.</div>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Tipo</th><th>Método</th><th>Descripción</th><th style={{ textAlign: 'right' }}>Monto</th></tr></thead>
                    <tbody>
                      {session.movements.map((m) => {
                        const isOut = m.type === 'EXPENSE' || m.type === 'REFUND';
                        return (
                          <tr key={m.id}>
                            <td><span className={`badge ${isOut ? 'badge-danger' : 'badge-success'}`}>{labelOf(CASH_MOVEMENT_LABEL, m.type)}</span></td>
                            <td>{labelOf(PAYMENT_METHOD_LABEL, m.method)}</td>
                            <td>{m.description}</td>
                            <td style={{ textAlign: 'right', fontWeight: 600 }}>{isOut ? '-' : '+'}${m.amount.toLocaleString()}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )
      )}

      {tab === 'history' && (
        <div style={{ display: 'grid', gap: '1rem' }}>
          {report && (
            <div className="grid-kpis" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
              <StatCard label="Ingresos del Mes" value={`$${report.totalIncomes.toLocaleString()}`} tone="success" icon={<IconWallet size={20} />} />
              <StatCard label="Egresos del Mes" value={`$${report.totalExpenses.toLocaleString()}`} tone="danger" icon={<IconWallet size={20} />} />
              <StatCard label="Resultado Neto" value={`$${report.netResult.toLocaleString()}`} tone="primary" icon={<IconWallet size={20} />} />
            </div>
          )}

          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            {closedSessions.length === 0 ? (
              <div className="empty-state">No hay cierres de caja registrados este mes.</div>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Cierre</th><th>Responsable</th><th>Teórico</th><th>Contado</th><th>Diferencia</th></tr></thead>
                  <tbody>
                    {closedSessions.map((s) => (
                      <tr key={s.id}>
                        <td>{s.closedAt?.replace('T', ' ').slice(0, 16)}</td>
                        <td>{s.openedByName}</td>
                        <td>${(s.expectedCashAmount ?? 0).toLocaleString()}</td>
                        <td>${(s.countedCashAmount ?? 0).toLocaleString()}</td>
                        <td>
                          <span className={`badge ${(s.difference ?? 0) === 0 ? 'badge-success' : 'badge-warning'}`}>
                            ${(s.difference ?? 0).toLocaleString()}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      <Modal open={modal === 'open'} title="Apertura de Caja" onClose={() => setModal(null)}>
        <form onSubmit={handleOpen}>
          {error && <div className="alert-error">{error}</div>}
          <div className="field"><label>Efectivo inicial</label><input type="number" min="0" value={openingAmount} onChange={(e) => setOpeningAmount(e.target.value)} required /></div>
          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={submitting}>
            {submitting ? 'Abriendo...' : 'Abrir Caja'}
          </button>
        </form>
      </Modal>

      <Modal open={modal === 'movement'} title="Registrar Movimiento Manual" onClose={() => setModal(null)}>
        <form onSubmit={handleMovement}>
          {error && <div className="alert-error">{error}</div>}
          <div className="grid-2">
            <div className="field"><label>Tipo</label><select value={movType} onChange={(e) => setMovType(e.target.value as 'INCOME' | 'EXPENSE')}><option value="EXPENSE">Egreso</option><option value="INCOME">Ingreso</option></select></div>
            <div className="field"><label>Método</label><select value={movMethod} onChange={(e) => setMovMethod(e.target.value as PaymentMethod)}><option value="CASH">Efectivo</option><option value="TRANSFER">Transferencia</option></select></div>
          </div>
          <div className="field"><label>Monto</label><input type="number" min="1" value={movAmount} onChange={(e) => setMovAmount(e.target.value)} required /></div>
          <div className="field"><label>Descripción</label><input value={movDesc} onChange={(e) => setMovDesc(e.target.value)} required /></div>
          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={submitting}>
            {submitting ? 'Guardando...' : 'Guardar Movimiento'}
          </button>
        </form>
      </Modal>

      <Modal open={modal === 'close'} title="Cierre y Arqueo de Caja" onClose={() => setModal(null)}>
        <form onSubmit={handleClose}>
          {error && <div className="alert-error">{error}</div>}
          <div className="card" style={{ background: 'var(--surface-subtle)', marginBottom: '1rem' }}>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>Efectivo teórico esperado</div>
            <div style={{ fontSize: '1.35rem', fontWeight: 700 }}>${(session?.expectedCashAmount ?? 0).toLocaleString()}</div>
          </div>
          <div className="field"><label>Efectivo real contado</label><input type="number" min="0" value={countedAmount} onChange={(e) => setCountedAmount(e.target.value)} required /></div>
          <button type="submit" className="btn btn-danger" style={{ width: '100%' }} disabled={submitting}>
            {submitting ? 'Cerrando...' : 'Confirmar Cierre Definitivo'}
          </button>
        </form>
      </Modal>
    </div>
  );
}
