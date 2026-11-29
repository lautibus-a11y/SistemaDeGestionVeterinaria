import { describe, expect, it } from 'vitest';
import { createApiApp } from '../src/app.js';
import { InProcessCoordinator } from '../src/shared/coordinator-client.js';
import { AppEnv } from '../src/shared/env.js';
import { InMemoryObjectStorage } from '../src/shared/storage.js';

function createHarness() {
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
    DISABLE_AUTH: 'true',
  } as unknown as AppEnv['Bindings'];

  const req = (path: string, init?: RequestInit) => app.request(path, init, env);
  return { req };
}

describe('Veterinaria Improvements & Stock Integrity', () => {
  it('supports pet photo, breed, age, weight, multi-month calendar, and combined multi-item sales with exact stock deduction', async () => {
    const { req } = createHarness();
    const jsonHeaders = { 'Content-Type': 'application/json' };

    // 1. Create client + pet with breed, age, initial weight, and photo
    const { client } = (await (
      await req('/api/veterinary/clients', {
        method: 'POST',
        headers: jsonHeaders,
        body: JSON.stringify({ fullName: 'Pepito Gómez', phone: '1144445555' }),
      })
    ).json()) as { client: { id: string } };

    const { pet } = (await (
      await req('/api/veterinary/pets', {
        method: 'POST',
        headers: jsonHeaders,
        body: JSON.stringify({
          name: 'Toby',
          species: 'DOG',
          breed: 'Caniche',
          estimatedAgeMonths: 30,
          weightKg: 8.4,
          sex: 'M',
          clientIds: [client.id],
        }),
      })
    ).json()) as { pet: { id: string } };

    // Upload pet photo
    const form = new FormData();
    form.append('file', new File([new Uint8Array([137, 80, 78, 71])], 'toby.png', { type: 'image/png' }));
    const photoUploadRes = await req(`/api/veterinary/pets/${pet.id}/photo`, {
      method: 'POST',
      body: form,
    });
    expect(photoUploadRes.status).toBe(200);

    const photoGetRes = await req(`/api/veterinary/pets/${pet.id}/photo`);
    expect(photoGetRes.status).toBe(200);
    expect(photoGetRes.headers.get('Content-Type')).toBe('image/png');

    // Verify pets index contains enriched fields
    const petsListRes = await req('/api/veterinary/pets');
    const petsList = (await petsListRes.json()) as {
      pets: { id: string; breed?: string; estimatedAgeMonths?: number; lastWeightKg?: number; photoKey?: string }[];
    };
    const toby = petsList.pets.find((p) => p.id === pet.id)!;
    expect(toby.breed).toBe('Caniche');
    expect(toby.estimatedAgeMonths).toBe(30);
    expect(toby.lastWeightKg).toBe(8.4);
    expect(toby.photoKey).toContain('media/pets/');

    // 2. Multi-month calendar appointments + CONFIRMED / CANCELLED transitions
    const apptOct = (await (
      await req('/api/veterinary/appointments', {
        method: 'POST',
        headers: jsonHeaders,
        body: JSON.stringify({
          clientId: client.id,
          petId: pet.id,
          scheduledAt: '2026-10-15T10:00:00.000Z',
          reason: 'Control Octubre',
        }),
      })
    ).json()) as { appointment: { id: string } };

    const apptJan = (await (
      await req('/api/veterinary/appointments', {
        method: 'POST',
        headers: jsonHeaders,
        body: JSON.stringify({
          clientId: client.id,
          petId: pet.id,
          scheduledAt: '2027-01-20T15:30:00.000Z',
          reason: 'Control Enero',
        }),
      })
    ).json()) as { appointment: { id: string } };

    const octList = (await (await req('/api/veterinary/appointments?month=2026-10')).json()) as {
      appointments: { id: string }[];
    };
    expect(octList.appointments).toHaveLength(1);

    const confirmRes = await req(`/api/veterinary/appointments/${apptOct.appointment.id}`, {
      method: 'PATCH',
      headers: jsonHeaders,
      body: JSON.stringify({ month: '2026-10', status: 'CONFIRMED' }),
    });
    expect(confirmRes.status).toBe(200);
    const confirmBody = (await confirmRes.json()) as {
      autoConsultation?: { id: string; appointmentId?: string };
    };
    expect(confirmBody.autoConsultation?.appointmentId).toBe(apptOct.appointment.id);

    // Complete auto-generated consultation
    const patchConsultRes = await req(
      `/api/veterinary/pets/${pet.id}/consultations/${confirmBody.autoConsultation!.id}`,
      {
        method: 'PATCH',
        headers: jsonHeaders,
        body: JSON.stringify({ weightKg: 8.8, definitiveDiagnosis: 'Control al día' }),
      }
    );
    expect(patchConsultRes.status).toBe(200);

    const cancelRes = await req(`/api/veterinary/appointments/${apptJan.appointment.id}`, {
      method: 'PATCH',
      headers: jsonHeaders,
      body: JSON.stringify({ month: '2027-01', status: 'CANCELLED' }),
    });
    expect(cancelRes.status).toBe(200);

    // 3. Category + Products with initialStock + Combined sale + Insufficient stock + Idempotency
    const { category } = (await (
      await req('/api/inventory/categories', {
        method: 'POST',
        headers: jsonHeaders,
        body: JSON.stringify({ name: 'Alimentos' }),
      })
    ).json()) as { category: { id: string } };

    const { product: prodA } = (await (
      await req('/api/inventory/products', {
        method: 'POST',
        headers: jsonHeaders,
        body: JSON.stringify({
          name: 'Alimento 3kg',
          categoryId: category.id,
          unit: 'UNIT',
          costPrice: 5000,
          salePrice: 9000,
          minStock: 1,
          initialStock: 5,
          tracksExpiration: false,
        }),
      })
    ).json()) as { product: { id: string } };

    const { product: prodB } = (await (
      await req('/api/inventory/products', {
        method: 'POST',
        headers: jsonHeaders,
        body: JSON.stringify({
          name: 'Pipeta',
          categoryId: category.id,
          unit: 'UNIT',
          costPrice: 2000,
          salePrice: 4500,
          minStock: 1,
          initialStock: 3,
          tracksExpiration: false,
        }),
      })
    ).json()) as { product: { id: string } };

    await req('/api/cash/open', {
      method: 'POST',
      headers: { ...jsonHeaders, 'Idempotency-Key': 'open-cash-imp-1' },
      body: JSON.stringify({ openingAmount: 0 }),
    });

    // Reject product without referenceId
    const badProdSale = await req('/api/sales', {
      method: 'POST',
      headers: { ...jsonHeaders, 'Idempotency-Key': 'bad-sale-1' },
      body: JSON.stringify({
        items: [{ itemType: 'PRODUCT', description: 'Sin ID', quantity: 1, unitPrice: 1000 }],
        payments: [{ method: 'CASH', amount: 1000 }],
      }),
    });
    expect(badProdSale.status).toBe(400);

    // Reject insufficient stock
    const overStockSale = await req('/api/sales', {
      method: 'POST',
      headers: { ...jsonHeaders, 'Idempotency-Key': 'over-sale-1' },
      body: JSON.stringify({
        items: [
          {
            itemType: 'PRODUCT',
            referenceId: prodB.id,
            description: 'Pipeta',
            quantity: 10,
            unitPrice: 4500,
          },
        ],
        payments: [{ method: 'CASH', amount: 45000 }],
      }),
    });
    expect(overStockSale.status).toBe(409);

    // Combined sale: 1 consultation (10000) + 2x prodA (18000) + 1x prodB (4500) = 32500
    const combinedPayload = {
      clientId: client.id,
      clientName: 'Pepito Gómez',
      petId: pet.id,
      petName: 'Toby',
      items: [
        { itemType: 'CONSULTATION', description: 'Consulta Veterinaria', quantity: 1, unitPrice: 10000 },
        { itemType: 'PRODUCT', referenceId: prodA.id, description: 'Alimento 3kg', quantity: 2, unitPrice: 9000 },
        { itemType: 'PRODUCT', referenceId: prodB.id, description: 'Pipeta', quantity: 1, unitPrice: 4500 },
      ],
      payments: [{ method: 'CASH', amount: 32500 }],
    };

    const saleRes = await req('/api/sales', {
      method: 'POST',
      headers: { ...jsonHeaders, 'Idempotency-Key': 'combined-sale-1' },
      body: JSON.stringify(combinedPayload),
    });
    expect(saleRes.status).toBe(201);
    const saleBody = (await saleRes.json()) as {
      sale: { totalAmount: number; petId?: string };
      receipt: { petName?: string };
    };
    expect(saleBody.sale.totalAmount).toBe(32500);
    expect(saleBody.sale.petId).toBe(pet.id);
    expect(saleBody.receipt.petName).toBe('Toby');

    // Replay same Idempotency-Key -> no duplicate stock deduction
    const replayRes = await req('/api/sales', {
      method: 'POST',
      headers: { ...jsonHeaders, 'Idempotency-Key': 'combined-sale-1' },
      body: JSON.stringify(combinedPayload),
    });
    expect(replayRes.status).toBe(201);

    const catalogAfter = (await (await req('/api/inventory/catalog')).json()) as {
      products: { id: string; stock: number }[];
    };
    expect(catalogAfter.products.find((p) => p.id === prodA.id)?.stock).toBe(3); // 5 - 2
    expect(catalogAfter.products.find((p) => p.id === prodB.id)?.stock).toBe(2); // 3 - 1

    // 4. Safe deletion dependency checks
    const delClientBlocked = await req(`/api/veterinary/clients/${client.id}`, { method: 'DELETE' });
    expect(delClientBlocked.status).toBe(409);

    const delProdBlocked = await req(`/api/inventory/products/${prodA.id}`, { method: 'DELETE' });
    expect(delProdBlocked.status).toBe(409);

    const delCatBlocked = await req(`/api/inventory/categories/${category.id}`, { method: 'DELETE' });
    expect(delCatBlocked.status).toBe(409);
  });
});
