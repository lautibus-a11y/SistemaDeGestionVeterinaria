import { describe, expect, it } from 'vitest';
import { createApiApp } from '../src/app.js';
import { InProcessCoordinator } from '../src/shared/coordinator-client.js';
import { AppEnv } from '../src/shared/env.js';
import { InMemoryObjectStorage } from '../src/shared/storage.js';

function createTestHarness() {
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
  return { req, storage };
}

describe('Veterinaria API Integration', () => {
  it('executes full E2E flow: auth -> vet -> inventory -> cash -> sales -> backups', async () => {
    const { req } = createTestHarness();

    // 1. Unauthenticated fails with 401
    const unauthRes = await req('/api/dashboard');
    expect(unauthRes.status).toBe(401);

    // 2. Bootstrap Admin
    const bootRes = await req('/api/auth/bootstrap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'admin',
        fullName: 'Dr. Admin',
        password: 'Password123!',
        clinicName: 'Vet Central',
      }),
    });
    expect(bootRes.status).toBe(201);
    const bootData = (await bootRes.json()) as { accessToken: string; user: { id: string } };
    const authHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${bootData.accessToken}`,
    };

    // 3. Cannot deactivate last active admin
    const deactivateSelfRes = await req(`/api/admin/users/${bootData.user.id}`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ isActive: false }),
    });
    expect(deactivateSelfRes.status).toBe(409);

    // 4. Create Client & Pet & Consultation with weight
    const clientRes = await req('/api/veterinary/clients', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ fullName: 'Juan Pérez', phone: '1155551234' }),
    });
    expect(clientRes.status).toBe(201);
    const { client } = (await clientRes.json()) as { client: { id: string } };

    const petRes = await req('/api/veterinary/pets', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        name: 'Firulais',
        species: 'DOG',
        sex: 'M',
        clientIds: [client.id],
      }),
    });
    expect(petRes.status).toBe(201);
    const { pet } = (await petRes.json()) as { pet: { id: string } };

    const consultRes = await req(`/api/veterinary/pets/${pet.id}/consultations`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        clientId: client.id,
        reason: 'Control anual',
        weightKg: 14.5,
        definitiveDiagnosis: 'Sano',
      }),
    });
    expect(consultRes.status).toBe(201);

    const recordRes = await req(`/api/veterinary/pets/${pet.id}/clinical-record`, {
      headers: authHeaders,
    });
    const recordData = (await recordRes.json()) as {
      consultations: unknown[];
      weights: { weightKg: number; source: string }[];
    };
    expect(recordData.consultations).toHaveLength(1);
    expect(recordData.weights[0]?.weightKg).toBe(14.5);
    expect(recordData.weights[0]?.source).toBe('CONSULTATION');

    // 5. Inventory: Category, Supplier, Product, Purchase
    const catRes = await req('/api/inventory/categories', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ name: 'Vacunas' }),
    });
    const { category } = (await catRes.json()) as { category: { id: string } };

    const supRes = await req('/api/inventory/suppliers', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ businessName: 'Droguería Vet' }),
    });
    const { supplier } = (await supRes.json()) as { supplier: { id: string } };

    const prodRes = await req('/api/inventory/products', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        sku: 'VAC-01',
        name: 'Vacuna Antirrábica',
        categoryId: category.id,
        unit: 'DOSE',
        costPrice: 5000,
        salePrice: 12000,
        minStock: 2,
        tracksExpiration: true,
      }),
    });
    const { product } = (await prodRes.json()) as { product: { id: string } };

    const purchaseRes = await req('/api/inventory/purchases', {
      method: 'POST',
      headers: { ...authHeaders, 'Idempotency-Key': 'purchase-idem-001' },
      body: JSON.stringify({
        supplierId: supplier.id,
        items: [
          {
            productId: product.id,
            quantity: 3,
            unitCost: 5000,
            lotCode: 'LOT-A',
            expirationDate: '2027-01-01',
          },
        ],
      }),
    });
    expect(purchaseRes.status).toBe(201);

    // 6. Cash: Open & reject duplicate open
    const openCashRes = await req('/api/cash/open', {
      method: 'POST',
      headers: { ...authHeaders, 'Idempotency-Key': 'cash-open-001' },
      body: JSON.stringify({ openingAmount: 10000 }),
    });
    expect(openCashRes.status).toBe(201);

    const dupCashRes = await req('/api/cash/open', {
      method: 'POST',
      headers: { ...authHeaders, 'Idempotency-Key': 'cash-open-002' },
      body: JSON.stringify({ openingAmount: 5000 }),
    });
    expect(dupCashRes.status).toBe(409);

    // 7. Sale with partial payment + idempotency replay
    const salePayload = {
      clientId: client.id,
      clientName: 'Juan Pérez',
      items: [
        {
          itemType: 'PRODUCT',
          referenceId: product.id,
          description: 'Vacuna Antirrábica',
          quantity: 1,
          unitPrice: 12000,
        },
      ],
      payments: [{ method: 'CASH', amount: 7000 }],
    };

    const saleRes1 = await req('/api/sales', {
      method: 'POST',
      headers: { ...authHeaders, 'Idempotency-Key': 'sale-idem-001' },
      body: JSON.stringify(salePayload),
    });
    expect(saleRes1.status).toBe(201);
    const sale1 = (await saleRes1.json()) as {
      sale: { id: string; status: string; balanceDue: number };
      receipt: { disclaimer: string };
    };
    expect(sale1.sale.status).toBe('PARTIAL');
    expect(sale1.sale.balanceDue).toBe(5000);
    expect(sale1.receipt.disclaimer).toContain('No válido como factura fiscal');

    // Replay same Idempotency-Key -> should not deduct stock again
    const saleRes2 = await req('/api/sales', {
      method: 'POST',
      headers: { ...authHeaders, 'Idempotency-Key': 'sale-idem-001' },
      body: JSON.stringify(salePayload),
    });
    expect(saleRes2.status).toBe(201);
    const catAfter = await req('/api/inventory/catalog', { headers: authHeaders });
    const catData = (await catAfter.json()) as { products: { id: string; stock: number }[] };
    expect(catData.products.find((p) => p.id === product.id)?.stock).toBe(2);

    // 8. Backup & verify SHA-256
    const backupRes = await req('/api/admin/backups', {
      method: 'POST',
      headers: authHeaders,
    });
    expect(backupRes.status).toBe(201);
    const { backup } = (await backupRes.json()) as { backup: { id: string; fileCount: number } };
    expect(backup.fileCount).toBeGreaterThan(0);

    const verifyRes = await req(`/api/admin/backups/${backup.id}/verify`, {
      method: 'POST',
      headers: authHeaders,
    });
    const { verification } = (await verifyRes.json()) as {
      verification: { valid: boolean; mismatches: string[] };
    };
    expect(verification.valid).toBe(true);
    expect(verification.mismatches).toHaveLength(0);
  });
});
