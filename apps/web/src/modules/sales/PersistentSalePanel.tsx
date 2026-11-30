import { FormEvent, useEffect, useMemo, useState } from 'react';
import { PaymentMethod, SaleItemType } from '@vet/shared';
import { IconClose, IconPlus, IconReceipt } from '../../components/Icons.js';
import { ApiClientError, apiRequest, newIdempotencyKey } from '../../shared/api-client.js';
import { ReceiptData, useSalesDraft } from '../../shared/sales-draft-context.js';
import { useSubmitLock } from '../../shared/use-submit-lock.js';

interface ProductOption {
  id: string;
  name: string;
  salePrice: number;
  stock: number;
}

interface ClientOption {
  id: string;
  fullName: string;
  phone: string;
  documentNumber?: string;
}

interface PetOption {
  id: string;
  name: string;
  species: string;
  breed?: string;
  clientIds: string[];
}

export function PersistentSalePanel() {
  const {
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
    setClient,
    setPet,
    setCart,
    setPayments,
    setDiscount,
    setPayMethod,
    setPayAmount,
    minimizeSale,
    restoreSale,
    closeSale,
    notifySaleCompleted,
  } = useSalesDraft();

  const [products, setProducts] = useState<ProductOption[]>([]);
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [pets, setPets] = useState<PetOption[]>([]);
  const [clientQuery, setClientQuery] = useState('');
  const [showClientResults, setShowClientResults] = useState(false);

  const [itemType, setItemType] = useState<SaleItemType>('CONSULTATION');
  const [productId, setProductId] = useState('');
  const [description, setDescription] = useState('Consulta Veterinaria');
  const [qty, setQty] = useState('1');
  const [unitPrice, setUnitPrice] = useState('10000');
  const [error, setError] = useState<string | null>(null);
  const [completedReceipt, setCompletedReceipt] = useState<ReceiptData | null>(null);
  const { submitting, runLocked } = useSubmitLock();

  useEffect(() => {
    if (mode === 'open') {
      void Promise.all([
        apiRequest<{ products: ProductOption[] }>('/api/inventory/catalog'),
        apiRequest<{ clients: ClientOption[] }>('/api/veterinary/clients'),
        apiRequest<{ pets: PetOption[] }>('/api/veterinary/pets'),
      ])
        .then(([cRes, cliRes, pRes]) => {
          setProducts(cRes.products);
          setClients(cliRes.clients);
          setPets(pRes.pets);
        })
        .catch(() => undefined);
    }
  }, [mode]);

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const clientMatches = useMemo(() => {
    const q = clientQuery.trim().toLowerCase();
    if (!q) return clients.slice(0, 6);
    return clients
      .filter(
        (c) =>
          c.fullName.toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q) ||
          (c.documentNumber?.toLowerCase().includes(q) ?? false)
      )
      .slice(0, 8);
  }, [clients, clientQuery]);

  const clientPets = useMemo(() => {
    if (!clientId) return [];
    return pets.filter((p) => p.clientIds.includes(clientId));
  }, [pets, clientId]);

  const subtotal = useMemo(
    () => cart.reduce((acc, i) => acc + Math.round(i.quantity * i.unitPrice * 100) / 100, 0),
    [cart]
  );
  const totalGeneral = Math.max(0, Math.round((subtotal - Number(discount || 0)) * 100) / 100);
  const totalPaidDraft = payments.reduce((acc, p) => acc + p.amount, 0);

  const handleTypeChange = (nextType: SaleItemType) => {
    setItemType(nextType);
    setError(null);
    if (nextType === 'PRODUCT') {
      const first = products[0];
      if (first) {
        setProductId(first.id);
        setDescription(first.name);
        setUnitPrice(String(first.salePrice));
      } else {
        setProductId('');
        setDescription('');
        setUnitPrice('0');
      }
    } else if (nextType === 'CONSULTATION') {
      setProductId('');
      setDescription('Consulta Veterinaria');
      setUnitPrice('10000');
    } else {
      setProductId('');
      setDescription('Tratamiento');
      setUnitPrice('5000');
    }
  };

  const handleProductChange = (id: string) => {
    setProductId(id);
    setError(null);
    const found = products.find((p) => p.id === id);
    if (found) {
      setDescription(found.name);
      setUnitPrice(String(found.salePrice));
    }
  };

  const getProductQtyInCart = (id: string) =>
    cart
      .filter((c) => c.itemType === 'PRODUCT' && c.referenceId === id)
      .reduce((sum, c) => sum + c.quantity, 0);

  const addToCart = () => {
    setError(null);
    const parsedQty = Number(qty);
    const parsedPrice = Number(unitPrice);
    if (!description.trim() || parsedQty <= 0 || parsedPrice < 0) {
      setError('Completá descripción, cantidad mayor a 0 y precio válido.');
      return;
    }
    if (itemType === 'PRODUCT') {
      if (!productId) {
        setError('Seleccioná un producto válido.');
        return;
      }
      const prod = productMap.get(productId);
      const already = getProductQtyInCart(productId);
      if (prod && already + parsedQty > prod.stock) {
        setError(`Stock insuficiente para "${prod.name}" (disponible: ${prod.stock}).`);
        return;
      }
      const existingIdx = cart.findIndex(
        (c) => c.itemType === 'PRODUCT' && c.referenceId === productId && c.unitPrice === parsedPrice
      );
      if (existingIdx >= 0) {
        setCart((prev) =>
          prev.map((item, i) =>
            i === existingIdx ? { ...item, quantity: item.quantity + parsedQty } : item
          )
        );
        setQty('1');
        return;
      }
    }
    setCart((prev) => [
      ...prev,
      {
        itemType,
        referenceId: itemType === 'PRODUCT' ? productId : undefined,
        description: description.trim(),
        quantity: parsedQty,
        unitPrice: parsedPrice,
      },
    ]);
    setQty('1');
  };

  const updateCartItemQty = (idx: number, nextQty: number) => {
    if (nextQty <= 0) {
      setCart((prev) => prev.filter((_, i) => i !== idx));
      return;
    }
    const target = cart[idx];
    if (target?.itemType === 'PRODUCT' && target.referenceId) {
      const prod = productMap.get(target.referenceId);
      const otherQty = cart.reduce(
        (sum, c, i) =>
          i !== idx && c.itemType === 'PRODUCT' && c.referenceId === target.referenceId
            ? sum + c.quantity
            : sum,
        0
      );
      if (prod && otherQty + nextQty > prod.stock) {
        setError(`Stock insuficiente para "${prod.name}" (disponible: ${prod.stock}).`);
        return;
      }
    }
    setError(null);
    setCart((prev) => prev.map((item, i) => (i === idx ? { ...item, quantity: nextQty } : item)));
  };

  const addPayment = () => {
    const amt = Number(payAmount);
    if (amt <= 0) return;
    setPayments((prev) => [...prev, { method: payMethod, amount: amt }]);
    setPayAmount('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (cart.length === 0) {
      setError('Agregá al menos un producto o servicio antes de confirmar.');
      return;
    }
    const effectivePayAmount = payAmount.trim() === '' ? totalGeneral : Number(payAmount);
    const paymentsToSend =
      payments.length > 0
        ? payments
        : effectivePayAmount > 0
          ? [{ method: payMethod, amount: effectivePayAmount }]
          : [];

    await runLocked(async () => {
      try {
        const res = await apiRequest<{ receipt: ReceiptData }>('/api/sales', {
          method: 'POST',
          idempotencyKey: newIdempotencyKey(),
          body: JSON.stringify({
            clientId: clientId || undefined,
            clientName: clientName || undefined,
            petId: petId || undefined,
            petName: petName || undefined,
            items: cart,
            discountAmount: Number(discount || 0),
            payments: paymentsToSend,
          }),
        });
        setCompletedReceipt(res.receipt);
        closeSale();
        notifySaleCompleted();
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : 'Error al registrar venta.');
      }
    });
  };

  return (
    <>
      {mode === 'minimized' && (
        <div
          style={{
            position: 'fixed',
            bottom: 'calc(var(--nav-height) + 12px)',
            right: '16px',
            zIndex: 45,
            background: 'var(--surface)',
            border: '2px solid var(--primary)',
            borderRadius: 12,
            boxShadow: 'var(--shadow-lg)',
            padding: '0.65rem 0.9rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem',
            maxWidth: 'calc(100vw - 32px)',
          }}
        >
          <IconReceipt size={18} />
          <div style={{ fontSize: '0.84rem', minWidth: 0 }}>
            <strong>Venta en curso</strong>
            <div style={{ color: 'var(--text-secondary)', fontSize: '0.76rem' }}>
              {cart.length} ítems · ${totalGeneral.toLocaleString()}
              {clientName ? ` · ${clientName}` : ''}
            </div>
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={restoreSale}>
            Continuar
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            aria-label="Descartar venta"
            onClick={() => {
              if (cart.length === 0 || window.confirm('¿Descartar la venta en curso?')) {
                closeSale();
              }
            }}
          >
            <IconClose size={15} />
          </button>
        </div>
      )}

      {mode === 'open' && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Registrar Venta" style={{ zIndex: 1200 }}>
          <div className="modal-panel" style={{ maxWidth: 580 }}>
            <div className="modal-header">
              <h2 className="modal-title">Registrar Venta</h2>
              <div style={{ display: 'flex', gap: '0.35rem' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={minimizeSale}
                  title="Minimizar y seguir trabajando"
                >
                  Minimizar
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  aria-label="Cerrar"
                  onClick={() => {
                    if (cart.length === 0 || window.confirm('¿Cerrar y descartar los ítems cargados?')) {
                      closeSale();
                    }
                  }}
                >
                  <IconClose size={18} />
                </button>
              </div>
            </div>

            <form onSubmit={handleSubmit}>
              {error && <div className="alert-error">{error}</div>}

              {/* Buscador dinámico de cliente */}
              <div className="field">
                <label>Cliente</label>
                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
                  <input
                    type="search"
                    style={{ flex: 1, minWidth: 180 }}
                    placeholder="Buscar cliente por nombre, teléfono o doc..."
                    value={clientQuery}
                    onFocus={() => setShowClientResults(true)}
                    onChange={(e) => {
                      setClientQuery(e.target.value);
                      setShowClientResults(true);
                    }}
                  />
                  <button
                    type="button"
                    className={`btn btn-sm ${!clientId ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => {
                      setClient('', '');
                      setClientQuery('');
                      setShowClientResults(false);
                    }}
                  >
                    Consumidor final
                  </button>
                </div>

                {clientId && (
                  <div style={{ marginTop: 6, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span className="badge badge-primary">Cliente: {clientName}</span>
                  </div>
                )}

                {showClientResults && (
                  <div
                    style={{
                      maxHeight: 140,
                      overflowY: 'auto',
                      border: '1px solid var(--border)',
                      borderRadius: 8,
                      marginTop: 6,
                      background: 'var(--surface)',
                    }}
                  >
                    {clientMatches.length === 0 ? (
                      <div style={{ padding: '0.5rem', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                        Sin coincidencias
                      </div>
                    ) : (
                      clientMatches.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            setClient(c.id, c.fullName);
                            setClientQuery(c.fullName);
                            setShowClientResults(false);
                          }}
                          style={{
                            width: '100%',
                            textAlign: 'left',
                            padding: '0.45rem 0.7rem',
                            border: 'none',
                            borderBottom: '1px solid var(--border)',
                            background: clientId === c.id ? 'var(--primary-soft)' : 'transparent',
                            cursor: 'pointer',
                            display: 'flex',
                            justifyContent: 'space-between',
                            fontSize: '0.84rem',
                          }}
                        >
                          <strong>{c.fullName}</strong>
                          <span style={{ color: 'var(--text-secondary)' }}>{c.phone}</span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>

              {clientId && (
                <div className="field">
                  <label>Paciente asociado ({clientName})</label>
                  <select
                    value={petId}
                    onChange={(e) => {
                      const chosen = clientPets.find((p) => p.id === e.target.value);
                      setPet(e.target.value, chosen?.name ?? '');
                    }}
                  >
                    <option value="">Sin paciente específico</option>
                    {clientPets.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}{p.breed ? ` (${p.breed})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="card" style={{ background: 'var(--surface-subtle)', marginBottom: '0.85rem', padding: '0.8rem' }}>
                <div style={{ fontWeight: 700, fontSize: '0.85rem', marginBottom: '0.5rem' }}>
                  Agregar concepto (servicios o productos)
                </div>
                <div className="grid-2">
                  <div className="field">
                    <label>Tipo</label>
                    <select value={itemType} onChange={(e) => handleTypeChange(e.target.value as SaleItemType)}>
                      <option value="CONSULTATION">Consulta</option>
                      <option value="TREATMENT">Tratamiento</option>
                      <option value="PRODUCT">Producto</option>
                      <option value="OTHER">Otro servicio</option>
                    </select>
                  </div>
                  {itemType === 'PRODUCT' && (
                    <div className="field">
                      <label>Producto</label>
                      <select value={productId} onChange={(e) => handleProductChange(e.target.value)}>
                        <option value="">Seleccionar...</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} (${p.salePrice} · Stock: {p.stock})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
                <div className="field"><label>Descripción</label><input value={description} onChange={(e) => setDescription(e.target.value)} /></div>
                <div className="grid-2">
                  <div className="field"><label>Cantidad</label><input type="number" min="1" value={qty} onChange={(e) => setQty(e.target.value)} /></div>
                  <div className="field"><label>Precio Unitario</label><input type="number" min="0" value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} /></div>
                </div>
                <button type="button" className="btn btn-secondary btn-sm" style={{ width: '100%' }} onClick={addToCart}>
                  <IconPlus size={14} /> <span>Agregar a la venta</span>
                </button>
              </div>

              {cart.length > 0 && (
                <div className="card" style={{ marginBottom: '0.85rem', padding: '0.7rem' }}>
                  <div style={{ fontWeight: 700, fontSize: '0.84rem', marginBottom: '0.4rem' }}>
                    Detalle ({cart.length})
                  </div>
                  {cart.map((c, idx) => (
                    <div
                      key={idx}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.4rem',
                        padding: '0.35rem 0',
                        borderBottom: idx < cart.length - 1 ? '1px solid var(--border)' : 'none',
                        fontSize: '0.83rem',
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <strong>{c.description}</strong>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                          ${c.unitPrice.toLocaleString()} c/u
                        </div>
                      </div>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => updateCartItemQty(idx, c.quantity - 1)}>-</button>
                      <span style={{ minWidth: 20, textAlign: 'center', fontWeight: 600 }}>{c.quantity}</span>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => updateCartItemQty(idx, c.quantity + 1)}>+</button>
                      <strong style={{ minWidth: 64, textAlign: 'right' }}>${(c.quantity * c.unitPrice).toLocaleString()}</strong>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setCart((p) => p.filter((_, i) => i !== idx))}>
                        <IconClose size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid-2">
                <div className="field"><label>Descuento</label><input type="number" min="0" value={discount} onChange={(e) => setDiscount(e.target.value)} /></div>
                <div className="field">
                  <label>Método de Pago</label>
                  <select value={payMethod} onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}>
                    <option value="CASH">Efectivo</option><option value="DEBIT">Débito</option><option value="CREDIT">Crédito</option><option value="TRANSFER">Transferencia</option>
                  </select>
                </div>
              </div>

              <div className="field">
                <label>Monto Abonado (vacío = cobra total ${totalGeneral.toLocaleString()})</label>
                <input type="number" min="0" placeholder={String(totalGeneral)} value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
              </div>
              <button type="button" className="btn btn-secondary btn-sm" style={{ marginBottom: '0.85rem' }} onClick={addPayment}>
                + Combinar otro método ({payments.length})
              </button>

              <div className="card" style={{ background: 'var(--primary-soft)', borderColor: 'var(--primary-border)', marginBottom: '1rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                  <span>Subtotal</span><span>${subtotal.toLocaleString()}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: '1.05rem', marginTop: 4 }}>
                  <span>Total General</span><span>${totalGeneral.toLocaleString()}</span>
                </div>
                {payments.length > 0 && (
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: 4 }}>
                    Pagos combinados: ${totalPaidDraft.toLocaleString()}
                  </div>
                )}
              </div>

              <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={submitting || cart.length === 0}>
                {submitting ? 'Procesando...' : 'Confirmar Venta'}
              </button>
            </form>
          </div>
        </div>
      )}

      {completedReceipt && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Boleta generada" style={{ zIndex: 1200 }}>
          <div className="modal-panel">
            <div className="modal-header">
              <h2 className="modal-title">Boleta {completedReceipt.receiptNumber}</h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setCompletedReceipt(null)}>
                <IconClose size={18} />
              </button>
            </div>
            <div style={{ fontSize: '0.88rem', marginBottom: '0.75rem' }}>
              <div><strong>Cliente:</strong> {completedReceipt.clientName ?? 'Consumidor final'}</div>
              {completedReceipt.petName && <div><strong>Paciente:</strong> {completedReceipt.petName}</div>}
            </div>
            <div className="card" style={{ background: 'var(--surface-subtle)', marginBottom: '0.85rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Total</span><strong>${completedReceipt.totalAmount.toLocaleString()}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.86rem' }}>
                <span>Abonado</span><span>${completedReceipt.paidAmount.toLocaleString()}</span>
              </div>
            </div>
            <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', textAlign: 'center' }}>
              {completedReceipt.disclaimer}
            </p>
            <button type="button" className="btn btn-primary" style={{ width: '100%' }} onClick={() => setCompletedReceipt(null)}>
              Listo
            </button>
          </div>
        </div>
      )}
    </>
  );
}
