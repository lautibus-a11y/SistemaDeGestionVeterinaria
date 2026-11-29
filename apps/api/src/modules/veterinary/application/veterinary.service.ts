import {
  AppError,
  AppointmentStatus,
  PetSex,
  PetSpecies,
  VALID_APPOINTMENT_TRANSITIONS,
} from '@vet/shared';
import { AuthUserContext } from '../../../shared/env.js';
import { currentYear, currentYearMonth, generateId, nowIso } from '../../../shared/id.js';
import {
  Appointment,
  Client,
  ClientIndexEntry,
  ClinicalAttachment,
  Consultation,
  Deworming,
  Pet,
  PetIndexEntry,
  PetSheetBundle,
  Procedure,
  Treatment,
  Vaccination,
  WeightEntry,
} from '../domain/entities.js';
import { VeterinaryRepositoryPort } from '../domain/ports.js';

const ALLOWED_ATTACHMENT_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);
const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

export type AuditFn = (event: {
  userId: string;
  username: string;
  action: string;
  module: string;
  entityType: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
}) => Promise<void>;

export class VeterinaryService {
  constructor(
    private readonly repo: VeterinaryRepositoryPort,
    private readonly recordAudit: AuditFn,
    private readonly getClientDebt: (clientId: string) => Promise<number> = async () => 0
  ) {}

  async searchClients(query?: string): Promise<ClientIndexEntry[]> {
    const list = (await this.repo.listClientIndex()).filter((c) => c.isActive !== false);
    if (!query?.trim()) return list;
    const q = query.trim().toLowerCase();
    return list.filter(
      (c) =>
        c.fullName.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (c.documentNumber?.toLowerCase().includes(q) ?? false)
    );
  }

  async getClient(id: string): Promise<{ client: Client; pets: PetIndexEntry[] }> {
    const client = await this.repo.getClient(id);
    if (!client) {
      throw AppError.notFound('Cliente no encontrado.');
    }
    const allPets = await this.repo.listPetIndex();
    const pets = allPets.filter((p) => p.clientIds.includes(id));
    return { client, pets };
  }

  async createClient(
    actor: AuthUserContext,
    input: {
      fullName: string;
      phone: string;
      documentNumber?: string;
      email?: string;
      address?: string;
      notes?: string;
    }
  ): Promise<Client> {
    const now = nowIso();
    const client: Client = {
      id: generateId(),
      version: 1,
      fullName: input.fullName.trim(),
      phone: input.phone.trim(),
      documentNumber: input.documentNumber?.trim(),
      email: input.email?.trim(),
      address: input.address?.trim(),
      notes: input.notes?.trim(),
      isActive: true,
      createdAt: now,
      updatedAt: now,
      createdBy: actor.userId,
    };
    await this.repo.saveClient(client);
    await this.recordAudit({
      userId: actor.userId,
      username: actor.username,
      action: 'CREATE_CLIENT',
      module: 'veterinary',
      entityType: 'Client',
      entityId: client.id,
    });
    return client;
  }

  async updateClient(
    actor: AuthUserContext,
    id: string,
    patch: Partial<{
      fullName: string;
      phone: string;
      documentNumber: string;
      email: string;
      address: string;
      notes: string;
      isActive: boolean;
    }>
  ): Promise<Client> {
    const existing = await this.repo.getClient(id);
    if (!existing) {
      throw AppError.notFound('Cliente no encontrado.');
    }
    const updated: Client = {
      ...existing,
      ...patch,
      version: existing.version + 1,
      updatedAt: nowIso(),
    };
    await this.repo.saveClient(updated);
    return updated;
  }

  async deleteClient(actor: AuthUserContext, id: string): Promise<void> {
    const existing = await this.repo.getClient(id);
    if (!existing || !existing.isActive) {
      throw AppError.notFound('Cliente no encontrado.');
    }
    const [allPets, debt] = await Promise.all([this.repo.listPetIndex(), this.getClientDebt(id)]);
    const activePets = allPets.filter((p) => p.isActive !== false && p.clientIds.includes(id));
    if (activePets.length > 0) {
      throw AppError.conflict(
        `No se puede eliminar el cliente porque tiene ${activePets.length} paciente(s) activo(s) asociado(s).`
      );
    }
    if (debt > 0) {
      throw AppError.conflict(
        `No se puede eliminar el cliente porque registra un saldo pendiente de $${debt.toLocaleString()}.`
      );
    }
    const now = nowIso();
    await this.repo.saveClient({
      ...existing,
      isActive: false,
      deletedAt: now,
      updatedAt: now,
      version: existing.version + 1,
    });
    await this.recordAudit({
      userId: actor.userId,
      username: actor.username,
      action: 'DELETE_CLIENT',
      module: 'veterinary',
      entityType: 'Client',
      entityId: id,
    });
  }

  async deletePet(actor: AuthUserContext, petId: string): Promise<void> {
    const bundle = await this.repo.getPetBundle(petId);
    if (!bundle || !bundle.pet.isActive) {
      throw AppError.notFound('Mascota no encontrada.');
    }
    const currentMonth = currentYearMonth();
    const appts = await this.repo.listAppointments(currentMonth);
    const hasPendingAppts = appts.some(
      (a) => a.petId === petId && (a.status === 'SCHEDULED' || a.status === 'CONFIRMED')
    );
    if (hasPendingAppts) {
      throw AppError.conflict(
        'No se puede eliminar el paciente porque tiene turnos programados o confirmados en el calendario.'
      );
    }
    const now = nowIso();
    bundle.pet = {
      ...bundle.pet,
      isActive: false,
      deletedAt: now,
      updatedAt: now,
      version: bundle.pet.version + 1,
    };
    await this.repo.savePetBundle(bundle);
    await this.recordAudit({
      userId: actor.userId,
      username: actor.username,
      action: 'DELETE_PET',
      module: 'veterinary',
      entityType: 'Pet',
      entityId: petId,
    });
  }

  async searchPets(query?: string, clientId?: string): Promise<PetIndexEntry[]> {
    let list = (await this.repo.listPetIndex()).filter((p) => p.isActive !== false);
    if (clientId) {
      list = list.filter((p) => p.clientIds.includes(clientId));
    }
    if (!query?.trim()) return list;
    const q = query.trim().toLowerCase();
    return list.filter((p) => p.name.toLowerCase().includes(q));
  }

  async createPet(
    actor: AuthUserContext,
    input: {
      name: string;
      species: PetSpecies;
      breed?: string;
      sex: PetSex;
      birthDate?: string;
      estimatedAgeMonths?: number;
      weightKg?: number;
      color?: string;
      isNeutered?: boolean;
      microchip?: string;
      allergies?: string[];
      clientIds: string[];
    }
  ): Promise<Pet> {
    const uniqueClientIds = Array.from(new Set(input.clientIds));
    for (const clientId of uniqueClientIds) {
      const client = await this.repo.getClient(clientId);
      if (!client || !client.isActive) {
        throw AppError.badRequest(`Cliente responsable inválido o inactivo: ${clientId}`);
      }
    }

    const now = nowIso();
    const pet: Pet = {
      id: generateId(),
      version: 1,
      name: input.name.trim(),
      species: input.species,
      breed: input.breed?.trim(),
      sex: input.sex,
      birthDate: input.birthDate,
      estimatedAgeMonths: input.estimatedAgeMonths,
      color: input.color?.trim(),
      isNeutered: input.isNeutered,
      microchip: input.microchip?.trim(),
      allergies: input.allergies ?? [],
      clientIds: uniqueClientIds,
      isActive: true,
      createdAt: now,
      updatedAt: now,
      createdBy: actor.userId,
    };

    const weights: WeightEntry[] =
      input.weightKg !== undefined && input.weightKg > 0
        ? [
            {
              id: generateId(),
              petId: pet.id,
              recordedAt: now,
              weightKg: input.weightKg,
              source: 'MANUAL',
              recordedBy: actor.userId,
            },
          ]
        : [];

    const bundle: PetSheetBundle = {
      pet,
      vaccinations: [],
      dewormings: [],
      weights,
      attachments: [],
    };
    await this.repo.savePetBundle(bundle);
    await this.recordAudit({
      userId: actor.userId,
      username: actor.username,
      action: 'CREATE_PET',
      module: 'veterinary',
      entityType: 'Pet',
      entityId: pet.id,
    });
    return pet;
  }

  async updatePet(
    actor: AuthUserContext,
    petId: string,
    patch: Partial<{
      name: string;
      species: PetSpecies;
      breed: string;
      sex: PetSex;
      birthDate: string;
      estimatedAgeMonths: number;
      weightKg: number;
      color: string;
      isNeutered: boolean;
      microchip: string;
      allergies: string[];
      clientIds: string[];
      isActive: boolean;
    }>
  ): Promise<Pet> {
    const bundle = await this.repo.getPetBundle(petId);
    if (!bundle) {
      throw AppError.notFound('Mascota no encontrada.');
    }
    if (patch.clientIds) {
      for (const cid of patch.clientIds) {
        const client = await this.repo.getClient(cid);
        if (!client || !client.isActive) {
          throw AppError.badRequest(`Cliente responsable inválido: ${cid}`);
        }
      }
    }
    const { weightKg, ...petPatch } = patch;
    bundle.pet = {
      ...bundle.pet,
      ...petPatch,
      version: bundle.pet.version + 1,
      updatedAt: nowIso(),
    };
    if (weightKg !== undefined && weightKg > 0) {
      bundle.weights.unshift({
        id: generateId(),
        petId,
        recordedAt: nowIso(),
        weightKg,
        source: 'MANUAL',
        recordedBy: actor.userId,
      });
    }
    await this.repo.savePetBundle(bundle);
    return bundle.pet;
  }

  async uploadPetPhoto(
    _actor: AuthUserContext,
    petId: string,
    file: { name: string; type: string; data: ArrayBuffer }
  ): Promise<Pet> {
    const bundle = await this.repo.getPetBundle(petId);
    if (!bundle) throw AppError.notFound('Mascota no encontrada.');

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      throw AppError.badRequest('Formato de imagen no permitido (solo JPEG, PNG o WEBP).');
    }
    if (file.data.byteLength > 5 * 1024 * 1024) {
      throw AppError.badRequest('La fotografía supera el límite de 5 MB.');
    }

    const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
    const r2Key = `media/pets/${petId}/photo.${ext}`;
    await this.repo.saveBinaryAttachment(r2Key, file.data, file.type);

    bundle.pet = {
      ...bundle.pet,
      photoKey: r2Key,
      version: bundle.pet.version + 1,
      updatedAt: nowIso(),
    };
    await this.repo.savePetBundle(bundle);
    return bundle.pet;
  }

  async getPetPhotoBinary(petId: string) {
    const bundle = await this.repo.getPetBundle(petId);
    if (!bundle || !bundle.pet.photoKey) {
      throw AppError.notFound('Fotografía no encontrada.');
    }
    const bin = await this.repo.getBinaryAttachment(bundle.pet.photoKey);
    if (!bin) throw AppError.notFound('Archivo de fotografía no encontrado.');
    return bin;
  }

  async getClinicalRecord(petId: string, year = currentYear()) {
    const bundle = await this.repo.getPetBundle(petId);
    if (!bundle) {
      throw AppError.notFound('Mascota no encontrada.');
    }
    const yearly = await this.repo.getYearlyClinical(petId, year);
    return {
      ...bundle,
      year,
      ...yearly,
    };
  }

  async addConsultation(
    actor: AuthUserContext,
    petId: string,
    input: {
      clientId: string;
      date?: string;
      reason: string;
      anamnesis?: string;
      physicalExam?: string;
      temperatureC?: number;
      weightKg?: number;
      presumptiveDiagnosis?: string;
      definitiveDiagnosis?: string;
      observations?: string;
      billableAmount?: number;
    }
  ): Promise<Consultation> {
    const bundle = await this.repo.getPetBundle(petId);
    if (!bundle) {
      throw AppError.notFound('Mascota no encontrada.');
    }

    const now = nowIso();
    const date = input.date ?? now;
    const year = currentYear(date);
    const consultation: Consultation = {
      id: generateId(),
      version: 1,
      petId,
      clientId: input.clientId,
      veterinarianId: actor.userId,
      veterinarianName: actor.fullName,
      date,
      reason: input.reason.trim(),
      anamnesis: input.anamnesis?.trim(),
      physicalExam: input.physicalExam?.trim(),
      temperatureC: input.temperatureC,
      weightKg: input.weightKg,
      presumptiveDiagnosis: input.presumptiveDiagnosis?.trim(),
      definitiveDiagnosis: input.definitiveDiagnosis?.trim(),
      observations: input.observations?.trim(),
      billableAmount: input.billableAmount,
      createdAt: now,
      updatedAt: now,
      createdBy: actor.userId,
    };

    const yearly = await this.repo.getYearlyClinical(petId, year);
    yearly.consultations.unshift(consultation);
    await this.repo.saveYearlyClinical(petId, year, yearly);

    if (input.weightKg !== undefined && input.weightKg > 0) {
      const weightEntry: WeightEntry = {
        id: generateId(),
        petId,
        recordedAt: date,
        weightKg: input.weightKg,
        source: 'CONSULTATION',
        consultationId: consultation.id,
        recordedBy: actor.userId,
      };
      bundle.weights.unshift(weightEntry);
      await this.repo.savePetBundle(bundle);
    }

    await this.recordAudit({
      userId: actor.userId,
      username: actor.username,
      action: 'CREATE_CONSULTATION',
      module: 'veterinary',
      entityType: 'Consultation',
      entityId: consultation.id,
      metadata: { petId },
    });

    return consultation;
  }

  async addTreatment(
    actor: AuthUserContext,
    petId: string,
    input: {
      consultationId?: string;
      name: string;
      dosage: string;
      frequency: string;
      durationDays?: number;
      notes?: string;
      startDate?: string;
      endDate?: string;
    }
  ): Promise<Treatment> {
    const bundle = await this.repo.getPetBundle(petId);
    if (!bundle) throw AppError.notFound('Mascota no encontrada.');

    const now = nowIso();
    const startDate = input.startDate ?? now;
    const year = currentYear(startDate);
    const treatment: Treatment = {
      id: generateId(),
      version: 1,
      petId,
      consultationId: input.consultationId,
      name: input.name.trim(),
      dosage: input.dosage.trim(),
      frequency: input.frequency.trim(),
      durationDays: input.durationDays,
      notes: input.notes?.trim(),
      startDate,
      endDate: input.endDate,
      createdAt: now,
      updatedAt: now,
      createdBy: actor.userId,
    };

    const yearly = await this.repo.getYearlyClinical(petId, year);
    yearly.treatments.unshift(treatment);
    await this.repo.saveYearlyClinical(petId, year, yearly);
    return treatment;
  }

  async addVaccination(
    actor: AuthUserContext,
    petId: string,
    input: {
      consultationId?: string;
      vaccineName: string;
      batchNumber?: string;
      appliedAt?: string;
      nextDueAt?: string;
      notes?: string;
    }
  ): Promise<Vaccination> {
    const bundle = await this.repo.getPetBundle(petId);
    if (!bundle) throw AppError.notFound('Mascota no encontrada.');

    const now = nowIso();
    const vaccination: Vaccination = {
      id: generateId(),
      version: 1,
      petId,
      consultationId: input.consultationId,
      vaccineName: input.vaccineName.trim(),
      batchNumber: input.batchNumber?.trim(),
      appliedAt: input.appliedAt ?? now,
      nextDueAt: input.nextDueAt,
      veterinarianId: actor.userId,
      notes: input.notes?.trim(),
      createdAt: now,
      updatedAt: now,
      createdBy: actor.userId,
    };
    bundle.vaccinations.unshift(vaccination);
    await this.repo.savePetBundle(bundle);
    return vaccination;
  }

  async addDeworming(
    actor: AuthUserContext,
    petId: string,
    input: {
      consultationId?: string;
      productName: string;
      dose?: string;
      appliedAt?: string;
      nextDueAt?: string;
      notes?: string;
    }
  ): Promise<Deworming> {
    const bundle = await this.repo.getPetBundle(petId);
    if (!bundle) throw AppError.notFound('Mascota no encontrada.');

    const now = nowIso();
    const deworming: Deworming = {
      id: generateId(),
      version: 1,
      petId,
      consultationId: input.consultationId,
      productName: input.productName.trim(),
      dose: input.dose?.trim(),
      appliedAt: input.appliedAt ?? now,
      nextDueAt: input.nextDueAt,
      veterinarianId: actor.userId,
      notes: input.notes?.trim(),
      createdAt: now,
      updatedAt: now,
      createdBy: actor.userId,
    };
    bundle.dewormings.unshift(deworming);
    await this.repo.savePetBundle(bundle);
    return deworming;
  }

  async addWeightEntry(
    actor: AuthUserContext,
    petId: string,
    weightKg: number,
    recordedAt?: string
  ): Promise<WeightEntry> {
    const bundle = await this.repo.getPetBundle(petId);
    if (!bundle) throw AppError.notFound('Mascota no encontrada.');

    const entry: WeightEntry = {
      id: generateId(),
      petId,
      recordedAt: recordedAt ?? nowIso(),
      weightKg,
      source: 'MANUAL',
      recordedBy: actor.userId,
    };
    bundle.weights.unshift(entry);
    await this.repo.savePetBundle(bundle);
    return entry;
  }

  async addProcedure(
    actor: AuthUserContext,
    petId: string,
    input: {
      consultationId?: string;
      type: string;
      description: string;
      performedAt?: string;
      outcome?: string;
    }
  ): Promise<Procedure> {
    const bundle = await this.repo.getPetBundle(petId);
    if (!bundle) throw AppError.notFound('Mascota no encontrada.');

    const now = nowIso();
    const performedAt = input.performedAt ?? now;
    const year = currentYear(performedAt);
    const procedure: Procedure = {
      id: generateId(),
      version: 1,
      petId,
      consultationId: input.consultationId,
      type: input.type.trim(),
      description: input.description.trim(),
      performedAt,
      veterinarianId: actor.userId,
      outcome: input.outcome?.trim(),
      createdAt: now,
      updatedAt: now,
      createdBy: actor.userId,
    };
    const yearly = await this.repo.getYearlyClinical(petId, year);
    yearly.procedures.unshift(procedure);
    await this.repo.saveYearlyClinical(petId, year, yearly);
    return procedure;
  }

  async uploadAttachment(
    actor: AuthUserContext,
    petId: string,
    file: { name: string; type: string; data: ArrayBuffer },
    consultationId?: string
  ): Promise<ClinicalAttachment> {
    const bundle = await this.repo.getPetBundle(petId);
    if (!bundle) throw AppError.notFound('Mascota no encontrada.');

    if (!ALLOWED_ATTACHMENT_MIMES.has(file.type)) {
      throw AppError.badRequest('Tipo de archivo no permitido (solo JPEG, PNG, WEBP o PDF).');
    }
    if (file.data.byteLength > MAX_ATTACHMENT_BYTES) {
      throw AppError.badRequest('El archivo supera el límite de 10 MB.');
    }

    const id = generateId();
    const safeExt = file.name.split('.').pop()?.replace(/[^a-zA-Z0-9]/g, '') || 'bin';
    const r2Key = `media/clinical/${petId}/${id}.${safeExt}`;
    await this.repo.saveBinaryAttachment(r2Key, file.data, file.type);

    const attachment: ClinicalAttachment = {
      id,
      petId,
      consultationId,
      fileName: file.name,
      mimeType: file.type,
      sizeBytes: file.data.byteLength,
      r2Key,
      uploadedAt: nowIso(),
      uploadedBy: actor.userId,
    };
    bundle.attachments.unshift(attachment);
    await this.repo.savePetBundle(bundle);
    return attachment;
  }

  async getAttachmentBinary(petId: string, attachmentId: string) {
    const bundle = await this.repo.getPetBundle(petId);
    if (!bundle) throw AppError.notFound('Mascota no encontrada.');
    const att = bundle.attachments.find((a) => a.id === attachmentId);
    if (!att) throw AppError.notFound('Adjunto no encontrado.');
    const bin = await this.repo.getBinaryAttachment(att.r2Key);
    if (!bin) throw AppError.notFound('Archivo binario no encontrado en almacenamiento.');
    return { attachment: att, binary: bin };
  }

  async listAppointments(yearMonth: string): Promise<Appointment[]> {
    return this.repo.listAppointments(yearMonth);
  }

  async createAppointment(
    actor: AuthUserContext,
    input: {
      clientId: string;
      petId?: string;
      veterinarianId?: string;
      scheduledAt: string;
      durationMinutes?: number;
      reason: string;
      notes?: string;
    }
  ): Promise<Appointment> {
    const client = await this.repo.getClient(input.clientId);
    if (!client || !client.isActive) {
      throw AppError.badRequest('Cliente inválido o inactivo.');
    }
    const ym = currentYearMonth(input.scheduledAt);
    const list = await this.repo.listAppointments(ym);
    const now = nowIso();
    const appointment: Appointment = {
      id: generateId(),
      version: 1,
      clientId: input.clientId,
      petId: input.petId,
      veterinarianId: input.veterinarianId,
      scheduledAt: input.scheduledAt,
      durationMinutes: input.durationMinutes ?? 30,
      reason: input.reason.trim(),
      status: 'SCHEDULED',
      notes: input.notes?.trim(),
      createdAt: now,
      updatedAt: now,
      createdBy: actor.userId,
    };
    list.push(appointment);
    await this.repo.saveAppointments(ym, list);
    return appointment;
  }

  async updateConsultation(
    actor: AuthUserContext,
    petId: string,
    year: string,
    consultationId: string,
    patch: Partial<{
      reason: string;
      anamnesis: string;
      physicalExam: string;
      temperatureC: number;
      weightKg: number;
      presumptiveDiagnosis: string;
      definitiveDiagnosis: string;
      observations: string;
    }>
  ): Promise<Consultation> {
    const [bundle, yearly] = await Promise.all([
      this.repo.getPetBundle(petId),
      this.repo.getYearlyClinical(petId, year),
    ]);
    if (!bundle) throw AppError.notFound('Mascota no encontrada.');
    const idx = yearly.consultations.findIndex((c) => c.id === consultationId);
    if (idx === -1) throw AppError.notFound('Consulta no encontrada.');

    const existing = yearly.consultations[idx]!;
    const updated: Consultation = {
      ...existing,
      ...patch,
      version: existing.version + 1,
      updatedAt: nowIso(),
    };
    yearly.consultations[idx] = updated;

    const saves: Promise<unknown>[] = [this.repo.saveYearlyClinical(petId, year, yearly)];
    if (patch.weightKg !== undefined && patch.weightKg > 0 && patch.weightKg !== existing.weightKg) {
      bundle.weights.unshift({
        id: generateId(),
        petId,
        recordedAt: nowIso(),
        weightKg: patch.weightKg,
        source: 'CONSULTATION',
        consultationId: updated.id,
        recordedBy: actor.userId,
      });
      saves.push(this.repo.savePetBundle(bundle));
    }
    await Promise.all(saves);
    return updated;
  }

  async updateAppointment(
    actor: AuthUserContext,
    yearMonth: string,
    appointmentId: string,
    patch: { status?: AppointmentStatus; scheduledAt?: string; notes?: string }
  ): Promise<{ appointment: Appointment; autoConsultation?: Consultation }> {
    const list = await this.repo.listAppointments(yearMonth);
    const idx = list.findIndex((a) => a.id === appointmentId);
    if (idx === -1) {
      throw AppError.notFound('Turno no encontrado.');
    }
    const existing = list[idx]!;
    if (patch.status && patch.status !== existing.status) {
      const allowed = VALID_APPOINTMENT_TRANSITIONS[existing.status];
      if (!allowed.includes(patch.status)) {
        throw AppError.conflict(
          `Transición de turno inválida: ${existing.status} -> ${patch.status}`
        );
      }
    }

    const updated: Appointment = {
      ...existing,
      status: patch.status ?? existing.status,
      scheduledAt: patch.scheduledAt ?? existing.scheduledAt,
      notes: patch.notes !== undefined ? patch.notes : existing.notes,
      version: existing.version + 1,
      updatedAt: nowIso(),
    };
    list[idx] = updated;
    await this.repo.saveAppointments(yearMonth, list);

    let autoConsultation: Consultation | undefined;
    if (patch.status === 'CONFIRMED' && updated.petId) {
      const now = nowIso();
      const year = currentYear(now);
      const yearly = await this.repo.getYearlyClinical(updated.petId, year);
      const alreadyExists = yearly.consultations.some((c) => c.appointmentId === updated.id);
      if (!alreadyExists) {
        autoConsultation = {
          id: generateId(),
          version: 1,
          petId: updated.petId,
          clientId: updated.clientId,
          appointmentId: updated.id,
          veterinarianId: actor.userId,
          veterinarianName: actor.fullName,
          date: now,
          reason: updated.reason,
          observations: 'Consulta generada automáticamente al confirmar llegada del turno.',
          createdAt: now,
          updatedAt: now,
          createdBy: actor.userId,
        };
        yearly.consultations.unshift(autoConsultation);
        await this.repo.saveYearlyClinical(updated.petId, year, yearly);
      }
    }

    return { appointment: updated, autoConsultation };
  }
}
