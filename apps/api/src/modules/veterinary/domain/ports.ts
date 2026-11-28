import { BinaryObject } from '../../../shared/storage.js';
import {
  Appointment,
  Client,
  ClientIndexEntry,
  PetIndexEntry,
  PetSheetBundle,
  YearlyClinicalRecord,
} from './entities.js';

export interface VeterinaryRepositoryPort {
  listClientIndex(): Promise<ClientIndexEntry[]>;
  getClient(id: string): Promise<Client | null>;
  saveClient(client: Client): Promise<void>;

  listPetIndex(): Promise<PetIndexEntry[]>;
  getPetBundle(petId: string): Promise<PetSheetBundle | null>;
  savePetBundle(bundle: PetSheetBundle): Promise<void>;

  getYearlyClinical(petId: string, year: string): Promise<YearlyClinicalRecord>;
  saveYearlyClinical(petId: string, year: string, record: YearlyClinicalRecord): Promise<void>;

  listAppointments(yearMonth: string): Promise<Appointment[]>;
  saveAppointments(yearMonth: string, appointments: Appointment[]): Promise<void>;

  saveBinaryAttachment(key: string, body: ArrayBuffer, contentType: string): Promise<void>;
  getBinaryAttachment(key: string): Promise<BinaryObject | null>;
}
