import { FormEvent, useEffect, useMemo, useState } from 'react';
import { ProductUnit } from '@vet/shared';
import { IconAlert, IconBox, IconPlus, IconTrash, PageHeader } from '../../components/Icons.js';
import { Modal, SearchInput } from '../../components/ui.js';
import { ApiClientError, apiRequest, newIdempotencyKey } from '../../shared/api-client.js';
import { labelOf, STOCK_MOVEMENT_LABEL } from '../../shared/labels.js';
import { useSubmitLock } from '../../shared/use-submit-lock.js';

interface ProductItem {
  id: string;
  sku: string;
  name: string;
  categoryId: string;
  unit: ProductUnit;
  costPrice: number;
  salePrice: number;
  minStock: number;
  tracksExpiration: boolean;
  stock: number;
}

interface MovementRow {
  id: string;
  productId: string;
  type: string;
  quantityDelta: number;
  newQuantity: number;
  reason: string;
  occurredAt: string;
}

interface AlertsData {
  lowStock: { productId: string; name: string; current: number; min: number }[];
  expiringLots: {
    productId: string;
    name: string;
    lotCode: string;
    expirationDate: string;
    expired: boolean;
  }[];
}

export function InventoryPage() {
  const [tab, setTab] = useState<'catalog' | 'categories' | 'movements'>('catalog');
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [categories, setCategories] = useState<{ id: string; name: string }[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [movements, setMovements] = useState<MovementRow[]>([]);
  const [alerts, setAlerts] = useState<AlertsData>({ lowStock: [], expiringLots: [] });
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const { submitting, runLocked } = useSubmitLock();
  const [modal, setModal] = useState<'category' | 'product' | 'editProduct' | 'adjust' | null>(null);

  const [catName, setCatName] = useState('');

  const [editingProdId, setEditingProdId] = useState<string | null>(null);
  const [prodName, setProdName] = useState('');
  const [catId, setCatId] = useState('');
  const [unit, setUnit] = useState<ProductUnit>('UNIT');
  const [costPrice, setCostPrice] = useState('0');
  const [salePrice, setSalePrice] = useState('0');
  const [minStock, setMinStock] = useState('2');
  const [initialStock, setInitialStock] = useState('0');
  const [tracksExp, setTracksExp] = useState(false);

  const [adjProdId, setAdjProdId] = useState('');
  const [adjDelta, setAdjDelta] = useState('1');
  const [adjReason, setAdjReason] = useState('');

  const month = new Date().toISOString().slice(0, 7);

  const load = async () => {
    try {
      const [catRes, alRes, movRes] = await Promise.all([
        apiRequest<{
          products: ProductItem[];
          categories: { id: string; name: string }[];
        }>('/api/inventory/catalog'),
        apiRequest<AlertsData>('/api/inventory/alerts'),
        apiRequest<{ movements: MovementRow[] }>(`/api/inventory/movements?month=${month}`),
      ]);
      setProducts(catRes.products);
      setCategories(catRes.categories);
      setAlerts(alRes);
      setMovements(movRes.movements);
      if (!catId && catRes.categories[0]) setCatId(catRes.categories[0].id);
      if (!adjProdId && catRes.products[0]) setAdjProdId(catRes.products[0].id);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Error al cargar inventario.');
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) => p.name.toLowerCase().includes(q));
  }, [products, search]);

  const categoryProducts = useMemo(() => {
    if (!selectedCategoryId) return [];
    return products.filter((p) => p.categoryId === selectedCategoryId);
  }, [products, selectedCategoryId]);

  const openModal = (m: typeof modal) => {
    setError(null);
    setModal(m);
  };

  const handleCreateCategory = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    await runLocked(async () => {
      try {
        const res = await apiRequest<{ category: { id: string; name: string } }>(
          '/api/inventory/categories',
          {
            method: 'POST',
            body: JSON.stringify({ name: catName }),
          }
        );
        setCategories((prev) => [...prev, res.category]);
        if (!catId) setCatId(res.category.id);
        setCatName('');
        setModal(null);
        setMessage('Categoría creada correctamente.');
        setTab('categories');
        setSelectedCategoryId(null);
        void load();
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : 'Error al crear categoría.');
      }
    });
  };

  const handleCreateProduct = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    await runLocked(async () => {
      try {
        const res = await apiRequest<{ product: ProductItem }>('/api/inventory/products', {
          method: 'POST',
          body: JSON.stringify({
            name: prodName,
            categoryId: catId,
            unit,
            costPrice: Number(costPrice),
            salePrice: Number(salePrice),
            minStock: Number(minStock),
            initialStock: Number(initialStock || 0),
            tracksExpiration: tracksExp,
          }),
        });
        setProducts((prev) => [...prev, { ...res.product, stock: Number(initialStock || 0) }]);
        setProdName('');
        setInitialStock('0');
        setModal(null);
        setMessage('Producto guardado correctamente.');
        void load();
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : 'Error al crear producto.');
      }
    });
  };

  const handleEditProduct = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingProdId) return;
    setError(null);
    setMessage(null);
    await runLocked(async () => {
      try {
        await apiRequest(`/api/inventory/products/${editingProdId}`, {
          method: 'PATCH',
          body: JSON.stringify({
            name: prodName,
            categoryId: catId,
            unit,
            costPrice: Number(costPrice),
            salePrice: Number(salePrice),
            minStock: Number(minStock),
            tracksExpiration: tracksExp,
          }),
        });
        setModal(null);
        setMessage('Producto actualizado.');
        void load();
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : 'Error al actualizar producto.');
      }
    });
  };

  const handleAdjust = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    const delta = Number(adjDelta);
    await runLocked(async () => {
      try {
        await apiRequest('/api/inventory/adjustments', {
          method: 'POST',
          idempotencyKey: newIdempotencyKey(),
          body: JSON.stringify({
            productId: adjProdId,
            type: delta > 0 ? 'IN' : 'OUT',
            quantityDelta: delta,
            reason: adjReason,
          }),
        });
        setProducts((prev) =>
          prev.map((p) => (p.id === adjProdId ? { ...p, stock: p.stock + delta } : p))
        );
        setAdjReason('');
        setModal(null);
        setMessage('Stock ajustado.');
        void load();
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : 'Error al ajustar stock.');
      }
    });
  };

  const handleDeleteProduct = async (p: ProductItem) => {
    if (!window.confirm(`¿Eliminar el producto "${p.name}"?`)) return;
    setError(null);
    setMessage(null);
    try {
      await apiRequest(`/api/inventory/products/${p.id}`, { method: 'DELETE' });
      setProducts((prev) => prev.filter((item) => item.id !== p.id));
      setMessage(`Producto "${p.name}" eliminado.`);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'No se pudo eliminar el producto.');
    }
  };

  const handleDeleteCategory = async (c: { id: string; name: string }) => {
    if (!window.confirm(`¿Eliminar la categoría "${c.name}"?`)) return;
    setError(null);
    setMessage(null);
    try {
      await apiRequest(`/api/inventory/categories/${c.id}`, { method: 'DELETE' });
      setCategories((prev) => prev.filter((item) => item.id !== c.id));
      if (selectedCategoryId === c.id) setSelectedCategoryId(null);
      setMessage(`Categoría "${c.name}" eliminada.`);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'No se pudo eliminar la categoría.');
    }
  };

  return (
    <div>
      <PageHeader
        title="Inventario y Stock"
        subtitle="Catálogo, categorías, movimientos y alertas"
        actions={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => openModal('category')}>
              <IconPlus size={16} /> <span>Categoría</span>
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => openModal('adjust')}>
              <span>Ajustar</span>
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setProdName('');
                setCostPrice('0');
                setSalePrice('0');
                setMinStock('2');
                setInitialStock('0');
                setTracksExp(false);
                if (selectedCategoryId) setCatId(selectedCategoryId);
                openModal('product');
              }}
            >
              <IconPlus size={16} /> <span>Producto</span>
            </button>
          </>
        }
      />

      {error && !modal && <div className="alert-error">{error}</div>}
      {message && <div className="alert-success">{message}</div>}

      {(alerts.lowStock.length > 0 || alerts.expiringLots.length > 0) && (
        <div
          className="card"
          style={{
            marginBottom: '1rem',
            background: 'var(--warning-soft)',
            borderColor: '#fde68a',
            display: 'flex',
            gap: '0.75rem',
            alignItems: 'flex-start',
          }}
        >
          <IconAlert size={20} />
          <div style={{ fontSize: '0.875rem' }}>
            <strong>
              Alertas activas ({alerts.lowStock.length} stock bajo · {alerts.expiringLots.length} vencimientos)
            </strong>
            <div style={{ marginTop: '0.25rem', color: 'var(--text-secondary)' }}>
              {alerts.lowStock.map((a) => `${a.name} (${a.current}/${a.min})`).join(' · ')}
            </div>
          </div>
        </div>
      )}

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '0.75rem',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '1rem',
        }}
      >
        <div className="segmented" style={{ flexWrap: 'wrap' }}>
          <button type="button" className={`segmented-btn ${tab === 'catalog' ? 'active' : ''}`} onClick={() => setTab('catalog')}>
            Catálogo ({products.length})
          </button>
          <button
            type="button"
            className={`segmented-btn ${tab === 'categories' ? 'active' : ''}`}
            onClick={() => {
              setTab('categories');
              setSelectedCategoryId(null);
            }}
          >
            Categorías ({categories.length})
          </button>
          <button type="button" className={`segmented-btn ${tab === 'movements' ? 'active' : ''}`} onClick={() => setTab('movements')}>
            Movimientos ({movements.length})
          </button>
        </div>

        {tab === 'catalog' && (
          <SearchInput value={search} onChange={setSearch} placeholder="Buscar producto..." />
        )}
      </div>

      {tab === 'catalog' && (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          {filteredProducts.length === 0 ? (
            <div className="empty-state"><IconBox size={28} /><div>No hay productos en el catálogo.</div></div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Producto</th><th>Categoría</th><th>Costo</th><th>Venta</th><th>Stock</th><th style={{ textAlign: 'right' }}>Acción</th></tr>
                </thead>
                <tbody>
                  {filteredProducts.map((p) => (
                    <tr key={p.id}>
                      <td><strong>{p.name}</strong></td>
                      <td>
                        <span className="badge badge-info">
                          {categoryMap.get(p.categoryId)?.name ?? 'Sin categoría'}
                        </span>
                      </td>
                      <td>${p.costPrice.toLocaleString()}</td>
                      <td>${p.salePrice.toLocaleString()}</td>
                      <td>
                        <span className={`badge ${p.stock <= 0 ? 'badge-danger' : p.stock <= p.minStock ? 'badge-warning' : 'badge-success'}`}>
                          {p.stock} u.
                        </span>
                      </td>
                      <td style={{ textAlign: 'right', display: 'flex', gap: '0.35rem', justifyContent: 'flex-end' }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            setAdjProdId(p.id);
                            setAdjDelta('1');
                            setAdjReason('Reposición de stock');
                            openModal('adjust');
                          }}
                        >
                          + Stock
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            setEditingProdId(p.id);
                            setProdName(p.name);
                            setCatId(p.categoryId);
                            setUnit(p.unit);
                            setCostPrice(String(p.costPrice));
                            setSalePrice(String(p.salePrice));
                            setMinStock(String(p.minStock));
                            setTracksExp(p.tracksExpiration);
                            openModal('editProduct');
                          }}
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ color: 'var(--danger)' }}
                          aria-label={`Eliminar ${p.name}`}
                          onClick={() => handleDeleteProduct(p)}
                        >
                          <IconTrash size={15} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'categories' && (
        !selectedCategoryId ? (
          categories.length === 0 ? (
            <div className="card"><div className="empty-state">No hay categorías registradas.</div></div>
          ) : (
            <div className="grid-kpis" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}>
              {categories.map((c) => {
                const count = products.filter((p) => p.categoryId === c.id).length;
                return (
                  <div
                    key={c.id}
                    className="card card-interactive"
                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedCategoryId(c.id)}
                      style={{ textAlign: 'left', cursor: 'pointer', background: 'none', border: 'none', flex: 1, padding: 0 }}
                    >
                      <div style={{ fontWeight: 700, fontSize: '1rem' }}>{c.name}</div>
                      <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: 2 }}>
                        {count} {count === 1 ? 'producto' : 'productos'}
                      </div>
                    </button>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSelectedCategoryId(c.id)}>
                        Ver →
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ color: 'var(--danger)' }}
                        aria-label={`Eliminar ${c.name}`}
                        onClick={() => handleDeleteCategory(c)}
                      >
                        <IconTrash size={15} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : (
          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            <div style={{ padding: '1rem', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSelectedCategoryId(null)}>
                  ← Volver a Categorías
                </button>
                <strong>{categoryMap.get(selectedCategoryId)?.name ?? 'Categoría'}</strong>
              </div>
              <span className="badge badge-neutral">{categoryProducts.length} productos</span>
            </div>
            {categoryProducts.length === 0 ? (
              <div className="empty-state">Esta categoría todavía no tiene productos asociados.</div>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr><th>Producto</th><th>Precio Venta</th><th>Stock</th></tr>
                  </thead>
                  <tbody>
                    {categoryProducts.map((p) => (
                      <tr key={p.id}>
                        <td><strong>{p.name}</strong></td>
                        <td>${p.salePrice.toLocaleString()}</td>
                        <td>
                          <span className={`badge ${p.stock <= 0 ? 'badge-danger' : p.stock <= p.minStock ? 'badge-warning' : 'badge-success'}`}>
                            {p.stock} u.
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )
      )}

      {tab === 'movements' && (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          {movements.length === 0 ? (
            <div className="empty-state">No hay movimientos registrados este mes.</div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Fecha</th><th>Producto</th><th>Tipo</th><th>Delta</th><th>Saldo</th><th>Motivo</th></tr></thead>
                <tbody>
                  {movements.map((m) => (
                    <tr key={m.id}>
                      <td>{m.occurredAt.replace('T', ' ').slice(0, 16)}</td>
                      <td>{productMap.get(m.productId)?.name ?? m.productId}</td>
                      <td><span className="badge badge-neutral">{labelOf(STOCK_MOVEMENT_LABEL, m.type)}</span></td>
                      <td><strong>{m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}</strong></td>
                      <td>{m.newQuantity}</td>
                      <td>{m.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <Modal open={modal === 'category'} title="Nueva Categoría" onClose={() => setModal(null)}>
        <form onSubmit={handleCreateCategory}>
          {error && <div className="alert-error">{error}</div>}
          <div className="field"><label>Nombre de categoría</label><input value={catName} onChange={(e) => setCatName(e.target.value)} required /></div>
          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={submitting}>
            {submitting ? 'Guardando...' : 'Crear Categoría'}
          </button>
        </form>
      </Modal>

      <Modal open={modal === 'product' || modal === 'editProduct'} title={modal === 'editProduct' ? 'Editar Producto' : 'Nuevo Producto'} onClose={() => setModal(null)}>
        <form onSubmit={modal === 'editProduct' ? handleEditProduct : handleCreateProduct}>
          {error && <div className="alert-error">{error}</div>}
          <div className="field"><label>Nombre</label><input value={prodName} onChange={(e) => setProdName(e.target.value)} required /></div>
          <div className="grid-2">
            <div className="field">
              <label>Categoría</label>
              <select value={catId} onChange={(e) => setCatId(e.target.value)} required>
                <option value="">Seleccionar...</option>
                {categories.map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
              </select>
            </div>
            <div className="field">
              <label>Unidad</label>
              <select value={unit} onChange={(e) => setUnit(e.target.value as ProductUnit)}>
                <option value="UNIT">Unidad</option><option value="DOSE">Dosis</option><option value="BOX">Caja</option><option value="ML">ml</option><option value="G">g</option>
              </select>
            </div>
          </div>
          <div className="grid-2">
            <div className="field"><label>Costo</label><input type="number" min="0" value={costPrice} onChange={(e) => setCostPrice(e.target.value)} required /></div>
            <div className="field"><label>Precio Venta</label><input type="number" min="0" value={salePrice} onChange={(e) => setSalePrice(e.target.value)} required /></div>
          </div>
          <div className="grid-2">
            {modal === 'product' && (
              <div className="field">
                <label>Stock Inicial (unidades disponibles)</label>
                <input type="number" min="0" value={initialStock} onChange={(e) => setInitialStock(e.target.value)} required />
              </div>
            )}
            <div className="field">
              <label>Stock Mínimo (alerta)</label>
              <input type="number" min="0" value={minStock} onChange={(e) => setMinStock(e.target.value)} required />
            </div>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem', fontSize: '0.88rem' }}>
            <input type="checkbox" checked={tracksExp} onChange={(e) => setTracksExp(e.target.checked)} />
            Controlar vencimiento por lote
          </label>
          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={!catId || submitting}>
            {submitting ? 'Guardando...' : 'Guardar Producto'}
          </button>
        </form>
      </Modal>

      <Modal open={modal === 'adjust'} title="Ajuste de Stock" onClose={() => setModal(null)}>
        <form onSubmit={handleAdjust}>
          {error && <div className="alert-error">{error}</div>}
          <div className="field">
            <label>Producto</label>
            <select value={adjProdId} onChange={(e) => setAdjProdId(e.target.value)} required>
              <option value="">Seleccionar...</option>
              {products.map((p) => (<option key={p.id} value={p.id}>{p.name} (Stock: {p.stock})</option>))}
            </select>
          </div>
          <div className="field"><label>Cantidad (+ ingreso / - egreso)</label><input type="number" value={adjDelta} onChange={(e) => setAdjDelta(e.target.value)} required /></div>
          <div className="field"><label>Motivo</label><input value={adjReason} onChange={(e) => setAdjReason(e.target.value)} required minLength={3} /></div>
          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={!adjProdId || submitting}>
            {submitting ? 'Guardando...' : 'Aplicar Ajuste'}
          </button>
        </form>
      </Modal>
    </div>
  );
}
