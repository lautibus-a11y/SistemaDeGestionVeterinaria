import { currentYear } from '../../../shared/id.js';
import { BinaryObject, ObjectStoragePort, updateJsonWithOcc } from '../../../shared/storage.js';
import {
  Appointment,
  Client,
  ClientIndexEntry,
  PetIndexEntry,
  PetSheetBundle,
  YearlyClinicalRecord,
} from '../domain/entities.js';
import { VeterinaryRepositoryPort } from '../domain/ports.js';

const CLIENTS_INDEX_KEY = 'data/veterinary/indexes/clients-index.json';
const PETS_INDEX_KEY = 'data/veterinary/indexes/pets-index.json';

export class R2VeterinaryRepository implements VeterinaryRepositoryPort {
  constructor(private readonly storage: ObjectStoragePort) {}

  async listClientIndex(): Promise<ClientIndexEntry[]> {
    const obj = await this.storage.getJson<ClientIndexEntry[]>(CLIENTS_INDEX_KEY);
    return obj?.data ?? [];
  }

  async getClient(id: string): Promise<Client | null> {
    const obj = await this.storage.getJson<Client>(`data/veterinary/clients/${id}.json`);
    return obj?.data ?? null;
  }

  async saveClient(client: Client): Promise<void> {
    await Promise.all([
      updateJsonWithOcc<Client>(
        this.storage,
        `data/veterinary/clients/${client.id}.json`,
        () => client,
        () => client
      ),
      updateJsonWithOcc<ClientIndexEntry[]>(
        this.storage,
        CLIENTS_INDEX_KEY,
        () => [],
        (list) => {
          const entry: ClientIndexEntry = {
            id: client.id,
            fullName: client.fullName,
            phone: client.phone,
            documentNumber: client.documentNumber,
            isActive: client.isActive,
          };
          const idx = list.findIndex((c) => c.id === client.id);
          if (idx === -1) return [...list, entry];
          const copy = [...list];
          copy[idx] = entry;
          return copy;
        }
      ),
    ]);
  }

  async listPetIndex(): Promise<PetIndexEntry[]> {
    const obj = await this.storage.getJson<PetIndexEntry[]>(PETS_INDEX_KEY);
    return obj?.data ?? [];
  }

  async getPetBundle(petId: string): Promise<PetSheetBundle | null> {
    const obj = await this.storage.getJson<PetSheetBundle>(`data/veterinary/pets/${petId}.json`);
    return obj?.data ?? null;
  }

  async savePetBundle(bundle: PetSheetBundle): Promise<void> {
    await Promise.all([
      updateJsonWithOcc<PetSheetBundle>(
        this.storage,
        `data/veterinary/pets/${bundle.pet.id}.json`,
        () => bundle,
        () => bundle
      ),
      updateJsonWithOcc<PetIndexEntry[]>(
        this.storage,
        PETS_INDEX_KEY,
        () => [],
        (list) => {
          const entry: PetIndexEntry = {
            id: bundle.pet.id,
            name: bundle.pet.name,
            species: bundle.pet.species,
            breed: bundle.pet.breed,
            estimatedAgeMonths: bundle.pet.estimatedAgeMonths,
            lastWeightKg: bundle.weights[0]?.weightKg,
            photoKey: bundle.pet.photoKey,
            clientIds: bundle.pet.clientIds,
            isActive: bundle.pet.isActive,
          };
          const idx = list.findIndex((p) => p.id === bundle.pet.id);
          if (idx === -1) return [...list, entry];
          const copy = [...list];
          copy[idx] = entry;
          return copy;
        }
      ),
    ]);
  }

  async getYearlyClinical(petId: string, year = currentYear()): Promise<YearlyClinicalRecord> {
    const obj = await this.storage.getJson<YearlyClinicalRecord>(
      `data/veterinary/clinical/${petId}/${year}.json`
    );
    return obj?.data ?? { consultations: [], treatments: [], procedures: [] };
  }

  async saveYearlyClinical(petId: string, year: string, record: YearlyClinicalRecord): Promise<void> {
    await updateJsonWithOcc<YearlyClinicalRecord>(
      this.storage,
      `data/veterinary/clinical/${petId}/${year}.json`,
      () => ({ consultations: [], treatments: [], procedures: [] }),
      () => record
    );
  }

  async listAppointments(yearMonth: string): Promise<Appointment[]> {
    const obj = await this.storage.getJson<Appointment[]>(
      `data/veterinary/appointments/${yearMonth}.json`
    );
    return obj?.data ?? [];
  }

  async saveAppointments(yearMonth: string, appointments: Appointment[]): Promise<void> {
    await updateJsonWithOcc<Appointment[]>(
      this.storage,
      `data/veterinary/appointments/${yearMonth}.json`,
      () => [],
      () => appointments
    );
  }

  async saveBinaryAttachment(key: string, body: ArrayBuffer, contentType: string): Promise<void> {
    await this.storage.putBinary(key, body, contentType);
  }

  async getBinaryAttachment(key: string): Promise<BinaryObject | null> {
    return this.storage.getBinary(key);
  }
}
