import { Hono } from 'hono';
import { z } from 'zod';
import { AppError, PERMISSIONS } from '@vet/shared';
import { AppEnv } from '../../../shared/env.js';
import { parseJsonBody, requirePermission } from '../../../shared/http.js';
import { currentYear, currentYearMonth } from '../../../shared/id.js';
import { VeterinaryService } from '../application/veterinary.service.js';

const clientSchema = z.object({
  fullName: z.string().min(2).max(120),
  phone: z.string().min(4).max(40),
  documentNumber: z.string().max(40).optional(),
  email: z.string().email().optional().or(z.literal('')),
  address: z.string().max(200).optional(),
  notes: z.string().max(500).optional(),
});

const petSchema = z.object({
  name: z.string().min(1).max(80),
  species: z.enum(['DOG', 'CAT', 'OTHER']),
  breed: z.string().max(80).optional(),
  sex: z.enum(['M', 'F', 'UNKNOWN']),
  birthDate: z.string().optional(),
  estimatedAgeMonths: z.number().int().min(0).max(480).optional(),
  weightKg: z.number().positive().max(300).optional(),
  color: z.string().max(60).optional(),
  isNeutered: z.boolean().optional(),
  microchip: z.string().max(60).optional(),
  allergies: z.array(z.string()).optional(),
  clientIds: z.array(z.string().min(1)).min(1),
});

const consultationSchema = z.object({
  clientId: z.string().min(1),
  date: z.string().optional(),
  reason: z.string().min(2).max(300),
  anamnesis: z.string().max(2000).optional(),
  physicalExam: z.string().max(2000).optional(),
  temperatureC: z.number().min(30).max(45).optional(),
  weightKg: z.number().positive().max(300).optional(),
  presumptiveDiagnosis: z.string().max(500).optional(),
  definitiveDiagnosis: z.string().max(500).optional(),
  observations: z.string().max(2000).optional(),
  billableAmount: z.number().min(0).optional(),
});

const treatmentSchema = z.object({
  consultationId: z.string().optional(),
  name: z.string().min(1).max(150),
  dosage: z.string().min(1).max(150),
  frequency: z.string().min(1).max(150),
  durationDays: z.number().int().positive().optional(),
  notes: z.string().max(1000).optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
});

const vaccinationSchema = z.object({
  consultationId: z.string().optional(),
  vaccineName: z.string().min(1).max(150),
  batchNumber: z.string().max(80).optional(),
  appliedAt: z.string().optional(),
  nextDueAt: z.string().optional(),
  notes: z.string().max(500).optional(),
});

const dewormingSchema = z.object({
  consultationId: z.string().optional(),
  productName: z.string().min(1).max(150),
  dose: z.string().max(80).optional(),
  appliedAt: z.string().optional(),
  nextDueAt: z.string().optional(),
  notes: z.string().max(500).optional(),
});

const weightSchema = z.object({
  weightKg: z.number().positive().max(300),
  recordedAt: z.string().optional(),
});

const procedureSchema = z.object({
  consultationId: z.string().optional(),
  type: z.string().min(1).max(120),
  description: z.string().min(1).max(1500),
  performedAt: z.string().optional(),
  outcome: z.string().max(500).optional(),
});

const appointmentSchema = z.object({
  clientId: z.string().min(1),
  petId: z.string().optional(),
  veterinarianId: z.string().optional(),
  scheduledAt: z.string().min(10),
  durationMinutes: z.number().int().min(5).max(480).optional(),
  reason: z.string().min(2).max(300),
  notes: z.string().max(500).optional(),
});

const appointmentPatchSchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/),
  status: z
    .enum(['SCHEDULED', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW'])
    .optional(),
  scheduledAt: z.string().optional(),
  notes: z.string().max(500).optional(),
});

export function createVeterinaryRoutes(
  getService: (c: { env: AppEnv['Bindings'] }) => VeterinaryService
) {
  const app = new Hono<AppEnv>();

  app.get('/clients', requirePermission(PERMISSIONS.VET_READ), async (c) => {
    const clients = await getService(c).searchClients(c.req.query('q'));
    return c.json({ clients });
  });

  app.post('/clients', requirePermission(PERMISSIONS.VET_CLIENTS_WRITE), async (c) => {
    const body = await parseJsonBody(c, clientSchema);
    const client = await getService(c).createClient(c.get('authUser')!, {
      ...body,
      email: body.email || undefined,
    });
    return c.json({ client }, 201);
  });

  app.get('/clients/:id', requirePermission(PERMISSIONS.VET_READ), async (c) => {
    const result = await getService(c).getClient(c.req.param('id'));
    return c.json(result);
  });

  app.patch('/clients/:id', requirePermission(PERMISSIONS.VET_CLIENTS_WRITE), async (c) => {
    const body = await parseJsonBody(c, clientSchema.partial().extend({ isActive: z.boolean().optional() }));
    const client = await getService(c).updateClient(c.get('authUser')!, c.req.param('id'), {
      ...body,
      email: body.email || undefined,
    });
    return c.json({ client });
  });

  app.delete('/clients/:id', requirePermission(PERMISSIONS.VET_CLIENTS_WRITE), async (c) => {
    await getService(c).deleteClient(c.get('authUser')!, c.req.param('id'));
    return c.json({ ok: true });
  });

  app.get('/pets', requirePermission(PERMISSIONS.VET_READ), async (c) => {
    const pets = await getService(c).searchPets(c.req.query('q'), c.req.query('clientId'));
    return c.json({ pets });
  });

  app.post('/pets', requirePermission(PERMISSIONS.VET_PETS_WRITE), async (c) => {
    const body = await parseJsonBody(c, petSchema);
    const pet = await getService(c).createPet(c.get('authUser')!, body);
    return c.json({ pet }, 201);
  });

  app.patch('/pets/:id', requirePermission(PERMISSIONS.VET_PETS_WRITE), async (c) => {
    const body = await parseJsonBody(c, petSchema.partial().extend({ isActive: z.boolean().optional() }));
    const pet = await getService(c).updatePet(c.get('authUser')!, c.req.param('id'), body);
    return c.json({ pet });
  });

  app.delete('/pets/:id', requirePermission(PERMISSIONS.VET_PETS_WRITE), async (c) => {
    await getService(c).deletePet(c.get('authUser')!, c.req.param('id'));
    return c.json({ ok: true });
  });

  app.post('/pets/:id/photo', requirePermission(PERMISSIONS.VET_PETS_WRITE), async (c) => {
    const form = await c.req.formData();
    const fileEntry = form.get('file') as unknown;
    if (
      !fileEntry ||
      typeof fileEntry === 'string' ||
      typeof (fileEntry as { arrayBuffer?: unknown }).arrayBuffer !== 'function'
    ) {
      throw AppError.badRequest('Debe adjuntar una imagen en el campo "file".');
    }
    const uploadedFile = fileEntry as {
      name: string;
      type: string;
      arrayBuffer: () => Promise<ArrayBuffer>;
    };
    const pet = await getService(c).uploadPetPhoto(c.get('authUser')!, c.req.param('id'), {
      name: uploadedFile.name,
      type: uploadedFile.type,
      data: await uploadedFile.arrayBuffer(),
    });
    return c.json({ pet });
  });

  app.get('/pets/:id/photo', requirePermission(PERMISSIONS.VET_READ), async (c) => {
    const bin = await getService(c).getPetPhotoBinary(c.req.param('id'));
    return new Response(bin.body, {
      headers: {
        'Content-Type': bin.contentType,
        'Cache-Control': 'private, max-age=300',
      },
    });
  });

  app.get('/pets/:id/clinical-record', requirePermission(PERMISSIONS.VET_READ), async (c) => {
    const year = c.req.query('year') ?? currentYear();
    const record = await getService(c).getClinicalRecord(c.req.param('id'), year);
    return c.json(record);
  });

  app.post('/pets/:id/consultations', requirePermission(PERMISSIONS.VET_CLINICAL_WRITE), async (c) => {
    const body = await parseJsonBody(c, consultationSchema);
    const consultation = await getService(c).addConsultation(
      c.get('authUser')!,
      c.req.param('id'),
      body
    );
    return c.json({ consultation }, 201);
  });

  app.patch('/pets/:id/consultations/:consultationId', requirePermission(PERMISSIONS.VET_CLINICAL_WRITE), async (c) => {
    const body = await parseJsonBody(
      c,
      consultationSchema.partial().extend({ year: z.string().regex(/^\d{4}$/).optional() })
    );
    const consultation = await getService(c).updateConsultation(
      c.get('authUser')!,
      c.req.param('id'),
      body.year ?? currentYear(),
      c.req.param('consultationId'),
      body
    );
    return c.json({ consultation });
  });

  app.post('/pets/:id/treatments', requirePermission(PERMISSIONS.VET_CLINICAL_WRITE), async (c) => {
    const body = await parseJsonBody(c, treatmentSchema);
    const treatment = await getService(c).addTreatment(
      c.get('authUser')!,
      c.req.param('id'),
      body
    );
    return c.json({ treatment }, 201);
  });

  app.post('/pets/:id/vaccinations', requirePermission(PERMISSIONS.VET_CLINICAL_WRITE), async (c) => {
    const body = await parseJsonBody(c, vaccinationSchema);
    const vaccination = await getService(c).addVaccination(
      c.get('authUser')!,
      c.req.param('id'),
      body
    );
    return c.json({ vaccination }, 201);
  });

  app.post('/pets/:id/dewormings', requirePermission(PERMISSIONS.VET_CLINICAL_WRITE), async (c) => {
    const body = await parseJsonBody(c, dewormingSchema);
    const deworming = await getService(c).addDeworming(
      c.get('authUser')!,
      c.req.param('id'),
      body
    );
    return c.json({ deworming }, 201);
  });

  app.post('/pets/:id/weights', requirePermission(PERMISSIONS.VET_CLINICAL_WRITE), async (c) => {
    const body = await parseJsonBody(c, weightSchema);
    const weight = await getService(c).addWeightEntry(
      c.get('authUser')!,
      c.req.param('id'),
      body.weightKg,
      body.recordedAt
    );
    return c.json({ weight }, 201);
  });

  app.post('/pets/:id/procedures', requirePermission(PERMISSIONS.VET_CLINICAL_WRITE), async (c) => {
    const body = await parseJsonBody(c, procedureSchema);
    const procedure = await getService(c).addProcedure(
      c.get('authUser')!,
      c.req.param('id'),
      body
    );
    return c.json({ procedure }, 201);
  });

  app.post('/pets/:id/attachments', requirePermission(PERMISSIONS.VET_CLINICAL_WRITE), async (c) => {
    const form = await c.req.formData();
    const fileEntry = form.get('file') as unknown;
    if (
      !fileEntry ||
      typeof fileEntry === 'string' ||
      typeof (fileEntry as { arrayBuffer?: unknown }).arrayBuffer !== 'function'
    ) {
      throw AppError.badRequest('Debe adjuntar un archivo en el campo "file".');
    }
    const uploadedFile = fileEntry as {
      name: string;
      type: string;
      arrayBuffer: () => Promise<ArrayBuffer>;
    };
    const consultationId = form.get('consultationId');
    const attachment = await getService(c).uploadAttachment(
      c.get('authUser')!,
      c.req.param('id'),
      {
        name: uploadedFile.name,
        type: uploadedFile.type,
        data: await uploadedFile.arrayBuffer(),
      },
      typeof consultationId === 'string' ? consultationId : undefined
    );
    return c.json({ attachment }, 201);
  });

  app.get('/pets/:id/attachments/:attachmentId', requirePermission(PERMISSIONS.VET_READ), async (c) => {
    const { attachment, binary } = await getService(c).getAttachmentBinary(
      c.req.param('id'),
      c.req.param('attachmentId')
    );
    return new Response(binary.body, {
      headers: {
        'Content-Type': binary.contentType,
        'Content-Disposition': `inline; filename="${attachment.fileName}"`,
        'Cache-Control': 'private, max-age=300',
      },
    });
  });

  app.get('/appointments', requirePermission(PERMISSIONS.VET_READ), async (c) => {
    const ym = c.req.query('month') ?? currentYearMonth();
    const appointments = await getService(c).listAppointments(ym);
    return c.json({ appointments });
  });

  app.post('/appointments', requirePermission(PERMISSIONS.VET_APPOINTMENTS_WRITE), async (c) => {
    const body = await parseJsonBody(c, appointmentSchema);
    const appointment = await getService(c).createAppointment(c.get('authUser')!, body);
    return c.json({ appointment }, 201);
  });

  app.patch('/appointments/:id', requirePermission(PERMISSIONS.VET_APPOINTMENTS_WRITE), async (c) => {
    const body = await parseJsonBody(c, appointmentPatchSchema);
    const result = await getService(c).updateAppointment(
      c.get('authUser')!,
      body.month,
      c.req.param('id'),
      body
    );
    return c.json(result);
  });

  return app;
}
