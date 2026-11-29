import { AppointmentStatus, BaseEntity, PetSex, PetSpecies } from '@vet/shared';

export interface Client extends BaseEntity {
  fullName: string;
  documentNumber?: string;
  phone: string;
  email?: string;
  address?: string;
  notes?: string;
  isActive: boolean;
}

export interface ClientIndexEntry {
  id: string;
  fullName: string;
  phone: string;
  documentNumber?: string;
  isActive: boolean;
}

export interface Pet extends BaseEntity {
  name: string;
  species: PetSpecies;
  breed?: string;
  sex: PetSex;
  birthDate?: string;
  estimatedAgeMonths?: number;
  color?: string;
  isNeutered?: boolean;
  microchip?: string;
  allergies: string[];
  photoKey?: string;
  clientIds: string[];
  isActive: boolean;
}

export interface PetIndexEntry {
  id: string;
  name: string;
  species: PetSpecies;
  breed?: string;
  estimatedAgeMonths?: number;
  lastWeightKg?: number;
  photoKey?: string;
  clientIds: string[];
  isActive: boolean;
}

export interface Consultation extends BaseEntity {
  petId: string;
  clientId: string;
  appointmentId?: string;
  veterinarianId: string;
  veterinarianName: string;
  date: string;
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

export interface Treatment extends BaseEntity {
  petId: string;
  consultationId?: string;
  name: string;
  dosage: string;
  frequency: string;
  durationDays?: number;
  notes?: string;
  startDate: string;
  endDate?: string;
}

export interface Vaccination extends BaseEntity {
  petId: string;
  consultationId?: string;
  vaccineName: string;
  batchNumber?: string;
  appliedAt: string;
  nextDueAt?: string;
  veterinarianId: string;
  notes?: string;
}

export interface Deworming extends BaseEntity {
  petId: string;
  consultationId?: string;
  productName: string;
  dose?: string;
  appliedAt: string;
  nextDueAt?: string;
  veterinarianId: string;
  notes?: string;
}

export interface WeightEntry {
  id: string;
  petId: string;
  recordedAt: string;
  weightKg: number;
  source: 'CONSULTATION' | 'MANUAL';
  consultationId?: string;
  recordedBy: string;
}

export interface Procedure extends BaseEntity {
  petId: string;
  consultationId?: string;
  type: string;
  description: string;
  performedAt: string;
  veterinarianId: string;
  outcome?: string;
}

export interface ClinicalAttachment {
  id: string;
  petId: string;
  consultationId?: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  r2Key: string;
  uploadedAt: string;
  uploadedBy: string;
}

export interface PetSheetBundle {
  pet: Pet;
  vaccinations: Vaccination[];
  dewormings: Deworming[];
  weights: WeightEntry[];
  attachments: ClinicalAttachment[];
}

export interface YearlyClinicalRecord {
  consultations: Consultation[];
  treatments: Treatment[];
  procedures: Procedure[];
}

export interface Appointment extends BaseEntity {
  petId?: string;
  clientId: string;
  veterinarianId?: string;
  scheduledAt: string;
  durationMinutes: number;
  reason: string;
  status: AppointmentStatus;
  notes?: string;
}
