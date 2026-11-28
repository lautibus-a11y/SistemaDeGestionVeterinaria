import { describe, expect, it } from 'vitest';
import { createApiApp } from '../src/app.js';
import { InProcessCoordinator } from '../src/shared/coordinator-client.js';
import { AppEnv } from '../src/shared/env.js';
import { InMemoryObjectStorage } from '../src/shared/storage.js';
import { WalRecord } from '../src/shared/wal.js';

describe('WAL Compensation on Partial R2 Failure', () => {
  it('compensates stock and cash movements when persisting sale fails mid-transaction', async () => {
    const storage = new InMemoryObjectStorage();
    const coordinator = new InProcessCoordinator();
    const app = createApiApp({
      getStorage: () => storage,
      getCoordinator: () => coordinator,
    });

    const env = {
      ALLOWED_ORIGIN: 'http://localhost:5173',
      JWT_SECRET: 'test-jwt-secret-super-secure-123456',
      REFRESH_SECRET: 'test-refresh-secret-123456',
    } as unknown as AppEnv['Bindings'];

    const req = (path: string, init?: RequestInit) => app.request(path, init, env);

    const boot = await req('/api/auth/bootstrap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', fullName: 'Admin', password: 'Password123!' }),
    });
    const { accessToken } = (await boot.json()) as { accessToken: string };
    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    };

    const cat = await (
      await req('/api/inventory/categories', {
        method: 'POST',
        headers,
        body: JSON.stringify({ name: 'Alimentos' }),
      })
    ).json();
    const sup = await (
      await req('/api/inventory/suppliers', {
        method: 'POST',
        headers,
        body: JSON.stringify({ businessName: 'Prov A' }),
      })
    ).json();
    const prod = await (
      await req('/api/inventory/products', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          sku: 'ALI-01',
          name: 'Balanceado 15kg',
          categoryId: (cat as { category: { id: string } }).category.id,
          unit: 'UNIT',
          costPrice: 10000,
          salePrice: 18000,
          minStock: 1,
          tracksExpiration: false,
        }),
      })
    ).json();
    const productId = (prod as { product: { id: string } }).product.id;

    await req('/api/inventory/purchases', {
      method: 'POST',
      headers: { ...headers, 'Idempotency-Key': 'pur-wal-1' },
      body: JSON.stringify({
        supplierId: (sup as { supplier: { id: string } }).supplier.id,
        items: [{ productId, quantity: 5, unitCost: 10000 }],
      }),
    });

    await req('/api/cash/open', {
      method: 'POST',
      headers: { ...headers, 'Idempotency-Key': 'cash-wal-1' },
      body: JSON.stringify({ openingAmount: 1000 }),
    });

    // Inject failure when writing to data/sales/sales/
    storage.failNextWriteForPrefix = 'data/sales/sales/';

    const failedSaleRes = await req('/api/sales', {
      method: 'POST',
      headers: { ...headers, 'Idempotency-Key': 'sale-wal-fail-1' },
      body: JSON.stringify({
        items: [
          {
            itemType: 'PRODUCT',
            referenceId: productId,
            description: 'Balanceado 15kg',
            quantity: 2,
            unitPrice: 18000,
          },
        ],
        payments: [{ method: 'CASH', amount: 36000 }],
      }),
    });
    expect(failedSaleRes.status).toBe(500);

    // Stock must be restored to 5
    const catalogRes = await req('/api/inventory/catalog', { headers });
    const catalogData = (await catalogRes.json()) as {
      products: { id: string; stock: number }[];
    };
    expect(catalogData.products.find((p) => p.id === productId)?.stock).toBe(5);

    // Cash session must have 0 movements (expectedCashAmount === 1000)
    const cashRes = await req('/api/cash/current', { headers });
    const cashData = (await cashRes.json()) as {
      session: { expectedCashAmount: number; movements: unknown[] };
    };
    expect(cashData.session.expectedCashAmount).toBe(1000);
    expect(cashData.session.movements).toHaveLength(0);

    // WAL record must be COMPENSATED
    const walKeys = await storage.listKeys('data/system/wal/');
    expect(walKeys).toHaveLength(1);
    const walObj = await storage.getJson<WalRecord>(walKeys[0]!);
    expect(walObj?.data.status).toBe('COMPENSATED');
  });
});
