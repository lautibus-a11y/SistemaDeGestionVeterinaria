import { FormEvent, useEffect, useMemo, useState } from 'react';
import { AppointmentStatus, PetSpecies } from '@vet/shared';
import {
  CalendarGrid,
  CLINIC_TIME_SLOTS,
  getTodayLocalIso,
  isDayUnavailable,
  shiftYearMonth,
} from '../../components/CalendarGrid.js';
import {
  IconCalendar,
  IconDog,
  IconPaw,
  IconPlus,
  IconTrash,
  IconUser,
  PageHeader,
} from '../../components/Icons.js';
import { PetAvatar } from '../../components/PetAvatar.js';
import { Modal, SearchInput } from '../../components/ui.js';
import { ApiClientError, apiFetchBlob, apiRequest } from '../../shared/api-client.js';
import { useSalesDraft } from '../../shared/sales-draft-context.js';
import {
  APPOINTMENT_STATUS_BADGE,
  APPOINTMENT_STATUS_LABEL,
  labelOf,
  WEIGHT_SOURCE_LABEL,
} from '../../shared/labels.js';
import { useSubmitLock } from '../../shared/use-submit-lock.js';

interface ClientItem {
  id: string;
  fullName: string;
  phone: string;
  documentNumber?: string;
  isActive: boolean;
}

interface PetItem {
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

interface ClinicalRecord {
  pet: PetItem & { allergies: string[] };
  consultations: {
    id: string;
    date: string;
    reason: string;
    anamnesis?: string;
    physicalExam?: string;
    presumptiveDiagnosis?: string;
    definitiveDiagnosis?: string;
    observations?: string;
    weightKg?: number;
  }[];
  treatments: {
    id: string;
    name: string;
    dosage: string;
    frequency: string;
    startDate: string;
  }[];
  vaccinations: {
    id: string;
    vaccineName: string;
    batchNumber?: string;
    appliedAt: string;
    nextDueAt?: string;
  }[];
  dewormings: {
    id: string;
    productName: string;
    dose?: string;
    appliedAt: string;
    nextDueAt?: string;
  }[];
  weights: { id: string; weightKg: number; recordedAt: string; source: string }[];
  procedures: { id: string; type: string; description: string; performedAt: string }[];
  attachments: { id: string; fileName: string; mimeType: string; uploadedAt: string }[];
}

interface AppointmentItem {
  id: string;
  clientId: string;
  petId?: string;
  scheduledAt: string;
  reason: string;
  status: AppointmentStatus;
}

const SPECIES_LABEL: Record<PetSpecies, string> = {
  DOG: 'Perro',
  CAT: 'Gato',
  OTHER: 'Otro',
};

function formatAge(months?: number): string {
  if (months === undefined || months === null) return '—';
  if (months < 12) return `${months} ${months === 1 ? 'mes' : 'meses'}`;
  const years = Math.floor(months / 12);
  const rem = months % 12;
  return rem > 0 ? `${years}a ${rem}m` : `${years} ${years === 1 ? 'año' : 'años'}`;
}

function toLocalDateKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function toLocalTimeKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(11, 16);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function VeterinaryPage() {
  const [tab, setTab] = useState<'clients' | 'patients' | 'calendar'>('clients');
  const [clinicalTab, setClinicalTab] = useState<
    'consultations' | 'treatments' | 'vaccinations' | 'dewormings' | 'weights' | 'procedures' | 'attachments'
  >('consultations');
  const [search, setSearch] = useState('');
  const [clients, setClients] = useState<ClientItem[]>([]);
  const [pets, setPets] = useState<PetItem[]>([]);
  const [calendarMonth, setCalendarMonth] = useState(new Date().toISOString().slice(0, 7));
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [appointments, setAppointments] = useState<AppointmentItem[]>([]);
  const [selectedPet, setSelectedPet] = useState<ClinicalRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editingConsultId, setEditingConsultId] = useState<string | null>(null);
  const { openNewSale } = useSalesDraft();
  const { submitting, runLocked } = useSubmitLock();

  const [modal, setModal] = useState<
    | 'client'
    | 'editClient'
    | 'pet'
    | 'editPet'
    | 'appointment'
    | 'consultation'
    | 'editConsultation'
    | 'treatment'
    | 'vaccination'
    | 'deworming'
    | 'weight'
    | 'procedure'
    | 'attachment'
    | null
  >(null);

  // Client forms
  const [editingClientId, setEditingClientId] = useState<string | null>(null);
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientDoc, setClientDoc] = useState('');

  // Pet forms
  const [petName, setPetName] = useState('');
  const [petSpecies, setPetSpecies] = useState<PetSpecies>('DOG');
  const [petBreed, setPetBreed] = useState('');
  const [petAgeMonths, setPetAgeMonths] = useState('');
  const [petAgeUnit, setPetAgeUnit] = useState<'months' | 'years'>('months');
  const [petWeightKg, setPetWeightKg] = useState('');
  const [petPhotoFile, setPetPhotoFile] = useState<File | null>(null);
  const [petClientId, setPetClientId] = useState('');
  const [petAllergies, setPetAllergies] = useState('');

  // Clinical forms
  const [consultReason, setConsultReason] = useState('');
  const [consultWeight, setConsultWeight] = useState('');
  const [consultAnamnesis, setConsultAnamnesis] = useState('');
  const [consultDiagnosis, setConsultDiagnosis] = useState('');
  const [consultObservations, setConsultObservations] = useState('');
  const [treatName, setTreatName] = useState('');
  const [treatDosage, setTreatDosage] = useState('');
  const [treatFreq, setTreatFreq] = useState('');
  const [vacName, setVacName] = useState('');
  const [vacBatch, setVacBatch] = useState('');
  const [vacNext, setVacNext] = useState('');
  const [dewProduct, setDewProduct] = useState('');
  const [dewDose, setDewDose] = useState('');
  const [dewNext, setDewNext] = useState('');
  const [manualWeight, setManualWeight] = useState('');
  const [procType, setProcType] = useState('');
  const [procDesc, setProcDesc] = useState('');
  const [attachFile, setAttachFile] = useState<File | null>(null);

  // Appointment form (with dynamic client search + pet selector + unified new client)
  const [apptNewClientMode, setApptNewClientMode] = useState(false);
  const [apptScheduleNow, setApptScheduleNow] = useState(true);
  const [apptClientQuery, setApptClientQuery] = useState('');
  const [apptClientId, setApptClientId] = useState('');
  const [apptPetId, setApptPetId] = useState('');
  const [apptDay, setApptDay] = useState(getTodayLocalIso());
  const [apptTime, setApptTime] = useState('09:00');
  const [apptReason, setApptReason] = useState('');

  const loadBase = async () => {
    try {
      const [cRes, pRes] = await Promise.all([
        apiRequest<{ clients: ClientItem[] }>('/api/veterinary/clients'),
        apiRequest<{ pets: PetItem[] }>('/api/veterinary/pets'),
      ]);
      setClients(cRes.clients);
      setPets(pRes.pets);
      if (!petClientId && cRes.clients[0]) setPetClientId(cRes.clients[0].id);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Error al cargar datos clínicos.');
    }
  };

  const loadAppointments = async (monthToLoad: string) => {
    try {
      const aRes = await apiRequest<{ appointments: AppointmentItem[] }>(
        `/api/veterinary/appointments?month=${monthToLoad}`
      );
      setAppointments(aRes.appointments);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Error al cargar calendario.');
    }
  };

  useEffect(() => {
    void loadBase();
  }, []);

  useEffect(() => {
    void loadAppointments(calendarMonth);
  }, [calendarMonth]);

  const clientMap = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);
  const petMap = useMemo(() => new Map(pets.map((p) => [p.id, p])), [pets]);

  const filteredPets = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return pets;
    return pets.filter((p) => {
      const owner = p.clientIds.map((id) => clientMap.get(id)?.fullName ?? '').join(' ');
      return (
        p.name.toLowerCase().includes(q) ||
        (p.breed?.toLowerCase().includes(q) ?? false) ||
        owner.toLowerCase().includes(q)
      );
    });
  }, [pets, search, clientMap]);

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (c) => c.fullName.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q)
    );
  }, [clients, search]);

  const apptClientMatches = useMemo(() => {
    const q = apptClientQuery.trim().toLowerCase();
    if (!q) return clients.slice(0, 8);
    return clients
      .filter((c) => c.fullName.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q))
      .slice(0, 10);
  }, [clients, apptClientQuery]);

  const apptClientPets = useMemo(() => {
    if (!apptClientId) return [];
    return pets.filter((p) => p.clientIds.includes(apptClientId));
  }, [pets, apptClientId]);

  const countsByDate = useMemo(() => {
    const map: Record<string, number> = {};
    for (const a of appointments) {
      const day = toLocalDateKey(a.scheduledAt);
      map[day] = (map[day] ?? 0) + 1;
    }
    return map;
  }, [appointments]);

  const activeCountsByDate = useMemo(() => {
    const map: Record<string, number> = {};
    for (const a of appointments) {
      if (a.status === 'CANCELLED') continue;
      const day = toLocalDateKey(a.scheduledAt);
      map[day] = (map[day] ?? 0) + 1;
    }
    return map;
  }, [appointments]);

  const occupiedSlotsByDate = useMemo(() => {
    const map: Record<string, Map<string, AppointmentItem>> = {};
    for (const a of appointments) {
      if (a.status === 'CANCELLED') continue;
      const day = toLocalDateKey(a.scheduledAt);
      const time = toLocalTimeKey(a.scheduledAt);
      if (!map[day]) map[day] = new Map();
      map[day].set(time, a);
    }
    return map;
  }, [appointments]);

  const visibleAppointments = useMemo(() => {
    const list = selectedDay
      ? appointments.filter((a) => toLocalDateKey(a.scheduledAt) === selectedDay)
      : appointments;
    return [...list].sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  }, [appointments, selectedDay]);

  const openClinicalRecord = async (petId: string) => {
    try {
      const rec = await apiRequest<ClinicalRecord>(`/api/veterinary/pets/${petId}/clinical-record`);
      setSelectedPet(rec);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Error al cargar ficha.');
    }
  };

  const openModal = (m: typeof modal) => {
    setError(null);
    if (m === 'pet') {
      setPetAgeUnit('months');
    }
    setModal(m);
  };

  const openAppointmentModal = (
    newClientMode: boolean,
    prefillClientId = '',
    prefillPetId = '',
    prefillDay?: string,
    prefillTime?: string
  ) => {
    setError(null);
    setApptNewClientMode(newClientMode);
    setApptScheduleNow(!newClientMode);
    setApptClientQuery('');
    setApptClientId(prefillClientId);
    setApptPetId(prefillPetId);
    setApptDay(prefillDay ?? getTodayLocalIso());
    setApptTime(prefillTime ?? '09:00');
    setApptReason('');
    if (newClientMode) {
      setClientName('');
      setClientPhone('');
      setClientDoc('');
      setPetName('');
      setPetBreed('');
      setPetAgeMonths('');
      setPetAgeUnit('months');
      setPetWeightKg('');
      setPetPhotoFile(null);
    }
    setModal('appointment');
  };

  const toEstimatedAgeMonths = (rawValue: string, unit: 'months' | 'years'): number | undefined => {
    const trimmed = rawValue.trim();
    if (!trimmed) return undefined;
    const num = Number(trimmed);
    if (!Number.isFinite(num) || num < 0) return undefined;
    return unit === 'years' ? Math.round(num * 12) : Math.round(num);
  };

  const uploadPetPhotoIfSelected = async (petId: string): Promise<PetItem | null> => {
    if (!petPhotoFile) return null;
    const form = new FormData();
    form.append('file', petPhotoFile);
    const res = await apiRequest<{ pet: PetItem }>(`/api/veterinary/pets/${petId}/photo`, {
      method: 'POST',
      body: form,
    });
    return res.pet;
  };

  const handleCreateClient = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    await runLocked(async () => {
      try {
        const res = await apiRequest<{ client: ClientItem }>('/api/veterinary/clients', {
          method: 'POST',
          body: JSON.stringify({
            fullName: clientName,
            phone: clientPhone,
            documentNumber: clientDoc || undefined,
          }),
        });
        setClients((prev) => [...prev, res.client]);
        if (!petClientId) setPetClientId(res.client.id);
        setClientName('');
        setClientPhone('');
        setClientDoc('');
        setModal(null);
        void loadBase();
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : 'Error al crear cliente.');
      }
    });
  };

  const handleEditClient = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingClientId) return;
    setError(null);
    await runLocked(async () => {
      try {
        await apiRequest(`/api/veterinary/clients/${editingClientId}`, {
          method: 'PATCH',
          body: JSON.stringify({
            fullName: clientName,
            phone: clientPhone,
            documentNumber: clientDoc || undefined,
          }),
        });
        setModal(null);
        void loadBase();
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : 'Error al actualizar cliente.');
      }
    });
  };

  const handleCreatePet = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    await runLocked(async () => {
      try {
        const res = await apiRequest<{ pet: PetItem }>('/api/veterinary/pets', {
          method: 'POST',
          body: JSON.stringify({
            name: petName,
            species: petSpecies,
            breed: petBreed || undefined,
            estimatedAgeMonths: toEstimatedAgeMonths(petAgeMonths, petAgeUnit),
            weightKg: petWeightKg ? Number(petWeightKg) : undefined,
            sex: 'UNKNOWN',
            allergies: petAllergies.split(',').map((s) => s.trim()).filter(Boolean),
            clientIds: [petClientId],
          }),
        });
        let createdPet = res.pet;
        const withPhoto = await uploadPetPhotoIfSelected(createdPet.id);
        if (withPhoto) createdPet = withPhoto;

        setPets((prev) => [
          ...prev,
          { ...createdPet, lastWeightKg: petWeightKg ? Number(petWeightKg) : undefined },
        ]);
        setPetName('');
        setPetBreed('');
        setPetAgeMonths('');
        setPetAgeUnit('months');
        setPetWeightKg('');
        setPetPhotoFile(null);
        setPetAllergies('');
        setModal(null);
        void loadBase();
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : 'Error al registrar mascota.');
      }
    });
  };

  const handleEditPet = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedPet) return;
    setError(null);
    await runLocked(async () => {
      try {
        await apiRequest(`/api/veterinary/pets/${selectedPet.pet.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            name: petName,
            species: petSpecies,
            breed: petBreed || undefined,
            estimatedAgeMonths: toEstimatedAgeMonths(petAgeMonths, petAgeUnit),
            weightKg: petWeightKg ? Number(petWeightKg) : undefined,
            allergies: petAllergies.split(',').map((s) => s.trim()).filter(Boolean),
          }),
        });
        await uploadPetPhotoIfSelected(selectedPet.pet.id);
        setPetPhotoFile(null);
        setModal(null);
        await Promise.all([loadBase(), openClinicalRecord(selectedPet.pet.id)]);
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : 'Error al actualizar mascota.');
      }
    });
  };

  const handleAddConsultation = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedPet) return;
    setError(null);
    await runLocked(async () => {
      try {
        await apiRequest(`/api/veterinary/pets/${selectedPet.pet.id}/consultations`, {
          method: 'POST',
          body: JSON.stringify({
            clientId: selectedPet.pet.clientIds[0],
            reason: consultReason,
            weightKg: consultWeight ? Number(consultWeight) : undefined,
            anamnesis: consultAnamnesis || undefined,
            definitiveDiagnosis: consultDiagnosis || undefined,
            observations: consultObservations || undefined,
          }),
        });
        setConsultReason('');
        setConsultWeight('');
        setConsultAnamnesis('');
        setConsultDiagnosis('');
        setConsultObservations('');
        setModal(null);
        await Promise.all([loadBase(), openClinicalRecord(selectedPet.pet.id)]);
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : 'Error al registrar consulta.');
      }
    });
  };

  const handleAddTreatment = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedPet) return;
    setError(null);
    await runLocked(async () => {
      try {
        await apiRequest(`/api/veterinary/pets/${selectedPet.pet.id}/treatments`, {
          method: 'POST',
          body: JSON.stringify({ name: treatName, dosage: treatDosage, frequency: treatFreq }),
        });
        setTreatName('');
        setTreatDosage('');
        setTreatFreq('');
        setModal(null);
        await openClinicalRecord(selectedPet.pet.id);
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : 'Error al registrar tratamiento.');
      }
    });
  };

  const handleAddVaccination = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedPet) return;
    setError(null);
    await runLocked(async () => {
      try {
        await apiRequest(`/api/veterinary/pets/${selectedPet.pet.id}/vaccinations`, {
          method: 'POST',
          body: JSON.stringify({
            vaccineName: vacName,
            batchNumber: vacBatch || undefined,
            nextDueAt: vacNext ? new Date(vacNext).toISOString() : undefined,
          }),
        });
        setVacName('');
        setVacBatch('');
        setVacNext('');
        setModal(null);
        await openClinicalRecord(selectedPet.pet.id);
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : 'Error al registrar vacuna.');
      }
    });
  };

  const handleAddDeworming = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedPet) return;
    setError(null);
    await runLocked(async () => {
      try {
        await apiRequest(`/api/veterinary/pets/${selectedPet.pet.id}/dewormings`, {
          method: 'POST',
          body: JSON.stringify({
            productName: dewProduct,
            dose: dewDose || undefined,
            nextDueAt: dewNext ? new Date(dewNext).toISOString() : undefined,
          }),
        });
        setDewProduct('');
        setDewDose('');
        setDewNext('');
        setModal(null);
        await openClinicalRecord(selectedPet.pet.id);
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : 'Error al registrar desparasitación.');
      }
    });
  };

  const handleAddWeight = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedPet) return;
    setError(null);
    await runLocked(async () => {
      try {
        await apiRequest(`/api/veterinary/pets/${selectedPet.pet.id}/weights`, {
          method: 'POST',
          body: JSON.stringify({ weightKg: Number(manualWeight) }),
        });
        setManualWeight('');
        setModal(null);
        await Promise.all([loadBase(), openClinicalRecord(selectedPet.pet.id)]);
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : 'Error al registrar peso.');
      }
    });
  };

  const handleAddProcedure = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedPet) return;
    setError(null);
    await runLocked(async () => {
      try {
        await apiRequest(`/api/veterinary/pets/${selectedPet.pet.id}/procedures`, {
          method: 'POST',
          body: JSON.stringify({ type: procType, description: procDesc }),
        });
        setProcType('');
        setProcDesc('');
        setModal(null);
        await openClinicalRecord(selectedPet.pet.id);
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : 'Error al registrar procedimiento.');
      }
    });
  };

  const handleUploadAttachment = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedPet || !attachFile) return;
    setError(null);
    await runLocked(async () => {
      try {
        const form = new FormData();
        form.append('file', attachFile);
        await apiRequest(`/api/veterinary/pets/${selectedPet.pet.id}/attachments`, {
          method: 'POST',
          body: form,
        });
        setAttachFile(null);
        setModal(null);
        await openClinicalRecord(selectedPet.pet.id);
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : 'Error al subir adjunto.');
      }
    });
  };

  const handleViewAttachment = async (petId: string, attachmentId: string, fileName: string) => {
    try {
      const blob = await apiFetchBlob(`/api/veterinary/pets/${petId}/attachments/${attachmentId}`);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.target = '_blank';
      a.download = fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Error al descargar adjunto.');
    }
  };

  const handleCreateAppointment = async (e: FormEvent) => {
    e.preventDefault();
    if (!apptNewClientMode && !apptClientId) {
      setError('Seleccioná un cliente de la lista.');
      return;
    }
    setError(null);
    await runLocked(async () => {
      try {
        let targetClientId = apptClientId;
        let targetPetId = apptPetId || undefined;

        if (apptNewClientMode) {
          const clientRes = await apiRequest<{ client: ClientItem }>('/api/veterinary/clients', {
            method: 'POST',
            body: JSON.stringify({
              fullName: clientName,
              phone: clientPhone,
              documentNumber: clientDoc || undefined,
            }),
          });
          targetClientId = clientRes.client.id;
          setClients((prev) => [...prev, clientRes.client]);

          const petRes = await apiRequest<{ pet: PetItem }>('/api/veterinary/pets', {
            method: 'POST',
            body: JSON.stringify({
              name: petName,
              species: petSpecies,
              breed: petBreed || undefined,
              estimatedAgeMonths: toEstimatedAgeMonths(petAgeMonths, petAgeUnit),
              weightKg: petWeightKg ? Number(petWeightKg) : undefined,
              sex: 'UNKNOWN',
              allergies: [],
              clientIds: [targetClientId],
            }),
          });
          let createdPet = petRes.pet;
          const withPhoto = await uploadPetPhotoIfSelected(createdPet.id);
          if (withPhoto) createdPet = withPhoto;
          targetPetId = createdPet.id;
          setPets((prev) => [
            ...prev,
            { ...createdPet, lastWeightKg: petWeightKg ? Number(petWeightKg) : undefined },
          ]);

          setClientName('');
          setClientPhone('');
          setClientDoc('');
          setPetName('');
          setPetBreed('');
          setPetAgeMonths('');
          setPetAgeUnit('months');
          setPetWeightKg('');
          setPetPhotoFile(null);
        }

        if (!apptNewClientMode || apptScheduleNow) {
          const isoDate = new Date(`${apptDay}T${apptTime}`).toISOString();
          const res = await apiRequest<{ appointment: AppointmentItem }>('/api/veterinary/appointments', {
            method: 'POST',
            body: JSON.stringify({
              clientId: targetClientId,
              petId: targetPetId,
              scheduledAt: isoDate,
              reason: apptReason,
            }),
          });
          const apptMonth = apptDay.slice(0, 7);
          if (apptMonth === calendarMonth) {
            setAppointments((prev) => [...prev, res.appointment]);
          } else {
            setCalendarMonth(apptMonth);
          }
          void loadAppointments(apptMonth);
        } else {
          setNotice('Cliente y paciente registrados correctamente.');
        }
        setApptNewClientMode(false);
        setApptReason('');
        setModal(null);
        if (apptNewClientMode) void loadBase();
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : 'Error al agendar turno.');
      }
    });
  };

  const handleChangeApptStatus = async (appt: AppointmentItem, status: AppointmentStatus) => {
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{
        appointment: AppointmentItem;
        autoConsultation?: { id: string };
      }>(`/api/veterinary/appointments/${appt.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          month: appt.scheduledAt.slice(0, 7),
          status,
        }),
      });
      setAppointments((prev) => prev.map((a) => (a.id === appt.id ? res.appointment : a)));
      if (res.autoConsultation) {
        setNotice('Llegada confirmada: se registró automáticamente la consulta en el historial del paciente.');
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'No se pudo cambiar el estado del turno.');
    }
  };

  const handleDeleteClient = async (c: ClientItem) => {
    if (!window.confirm(`¿Eliminar al cliente "${c.fullName}"?`)) return;
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/api/veterinary/clients/${c.id}`, { method: 'DELETE' });
      setClients((prev) => prev.filter((item) => item.id !== c.id));
      setNotice(`Cliente "${c.fullName}" eliminado.`);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'No se pudo eliminar el cliente.');
    }
  };

  const handleDeletePet = async (p: PetItem) => {
    if (!window.confirm(`¿Eliminar al paciente "${p.name}"?`)) return;
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/api/veterinary/pets/${p.id}`, { method: 'DELETE' });
      setPets((prev) => prev.filter((item) => item.id !== p.id));
      if (selectedPet?.pet.id === p.id) setSelectedPet(null);
      setNotice(`Paciente "${p.name}" eliminado.`);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'No se pudo eliminar el paciente.');
    }
  };

  const handleEditConsultation = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedPet || !editingConsultId) return;
    setError(null);
    await runLocked(async () => {
      try {
        await apiRequest(
          `/api/veterinary/pets/${selectedPet.pet.id}/consultations/${editingConsultId}`,
          {
            method: 'PATCH',
            body: JSON.stringify({
              reason: consultReason,
              weightKg: consultWeight ? Number(consultWeight) : undefined,
              anamnesis: consultAnamnesis || undefined,
              definitiveDiagnosis: consultDiagnosis || undefined,
              observations: consultObservations || undefined,
            }),
          }
        );
        setModal(null);
        setEditingConsultId(null);
        await Promise.all([loadBase(), openClinicalRecord(selectedPet.pet.id)]);
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : 'Error al actualizar consulta.');
      }
    });
  };

  return (
    <div>
      <PageHeader
        title="Clínica y Calendario"
        subtitle="Gestión de clientes, pacientes, historias clínicas y calendario de turnos"
        actions={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => openAppointmentModal(true)}>
              <IconPlus size={16} /> <span>Nuevo Cliente</span>
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => {
              setPetName(''); setPetBreed(''); setPetAgeMonths(''); setPetWeightKg(''); setPetPhotoFile(null); setPetAllergies('');
              openModal('pet');
            }}>
              <IconPlus size={16} /> <span>Mascota</span>
            </button>
            <button type="button" className="btn btn-primary" onClick={() => openAppointmentModal(false)}>
              <IconCalendar size={16} /> <span>Nuevo Turno</span>
            </button>
          </>
        }
      />

      {error && !modal && <div className="alert-error">{error}</div>}
      {notice && <div className="alert-success">{notice}</div>}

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
        <div className="segmented">
          <button
            type="button"
            className={`segmented-btn ${tab === 'clients' ? 'active' : ''}`}
            onClick={() => setTab('clients')}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
          >
            <IconUser size={16} />
            <span>Clientes</span>
          </button>
          <button
            type="button"
            className={`segmented-btn ${tab === 'patients' ? 'active' : ''}`}
            onClick={() => setTab('patients')}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
          >
            <IconDog size={16} />
            <span>Pacientes</span>
          </button>
          <button
            type="button"
            className={`segmented-btn ${tab === 'calendar' ? 'active' : ''}`}
            onClick={() => setTab('calendar')}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
          >
            <IconCalendar size={16} />
            <span>Calendario</span>
          </button>
        </div>

        {tab !== 'calendar' && (
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder={tab === 'patients' ? 'Buscar mascota, raza o tutor...' : 'Buscar cliente o teléfono...'}
          />
        )}
      </div>

      {tab === 'clients' && (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          {filteredClients.length === 0 ? (
            <div className="empty-state">No hay clientes registrados.</div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Nombre</th><th>Teléfono</th><th>Documento</th><th style={{ textAlign: 'right' }}>Acciones</th></tr></thead>
                <tbody>
                  {filteredClients.map((c) => (
                    <tr key={c.id}>
                      <td><strong>{c.fullName}</strong></td>
                      <td>{c.phone}</td>
                      <td style={{ color: 'var(--text-muted)' }}>{c.documentNumber || '—'}</td>
                      <td style={{ textAlign: 'right', display: 'flex', gap: '0.35rem', justifyContent: 'flex-end' }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            setEditingClientId(c.id);
                            setClientName(c.fullName);
                            setClientPhone(c.phone);
                            setClientDoc(c.documentNumber ?? '');
                            openModal('editClient');
                          }}
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ color: 'var(--danger)' }}
                          aria-label={`Eliminar ${c.fullName}`}
                          onClick={() => handleDeleteClient(c)}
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

      {tab === 'patients' && (
        <div style={{ display: 'grid', gap: '1rem' }}>
          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            {filteredPets.length === 0 ? (
              <div className="empty-state">
                <IconPaw size={28} />
                <div>No se encontraron mascotas.</div>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => openModal('pet')}>
                  Registrar Mascota
                </button>
              </div>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr><th>Paciente</th><th>Especie / Raza</th><th>Edad / Peso</th><th>Tutor</th><th style={{ textAlign: 'right' }}>Ficha</th></tr>
                  </thead>
                  <tbody>
                    {filteredPets.map((p) => {
                      const owner = p.clientIds.map((id) => clientMap.get(id)?.fullName).filter(Boolean).join(', ');
                      return (
                        <tr key={p.id}>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                              <PetAvatar petId={p.id} photoKey={p.photoKey} name={p.name} size={40} />
                              <strong>{p.name}</strong>
                            </div>
                          </td>
                          <td>
                            <span className="badge badge-info">{SPECIES_LABEL[p.species]}</span>
                            {p.breed && <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: 2 }}>{p.breed}</div>}
                          </td>
                          <td style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                            <div>{formatAge(p.estimatedAgeMonths)}</div>
                            <div>{p.lastWeightKg ? `${p.lastWeightKg} kg` : '—'}</div>
                          </td>
                          <td style={{ color: 'var(--text-secondary)' }}>{owner || '—'}</td>
                          <td style={{ textAlign: 'right', display: 'flex', gap: '0.35rem', justifyContent: 'flex-end' }}>
                            <button type="button" className="btn btn-secondary btn-sm" onClick={() => openClinicalRecord(p.id)}>
                              Ver Historia
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              style={{ color: 'var(--danger)' }}
                              aria-label={`Eliminar ${p.name}`}
                              onClick={() => handleDeletePet(p)}
                            >
                              <IconTrash size={15} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'calendar' && (
        <div style={{ display: 'grid', gap: '1rem' }}>
          <CalendarGrid
            yearMonth={calendarMonth}
            selectedDay={selectedDay}
            countsByDate={countsByDate}
            activeCountsByDate={activeCountsByDate}
            onPrevMonth={() => {
              setSelectedDay(null);
              setCalendarMonth((m) => shiftYearMonth(m, -1));
            }}
            onNextMonth={() => {
              setSelectedDay(null);
              setCalendarMonth((m) => shiftYearMonth(m, 1));
            }}
            onToday={() => {
              const today = getTodayLocalIso();
              setSelectedDay(today);
              setCalendarMonth(today.slice(0, 7));
            }}
            onSelectDay={setSelectedDay}
          />

          {selectedDay ? (
            <div className="card" style={{ display: 'grid', gap: '0.75rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                <div>
                  <strong style={{ fontSize: '1rem' }}>Horarios del {selectedDay}</strong>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                    {isDayUnavailable(selectedDay, activeCountsByDate[selectedDay] ?? 0)
                      ? 'Día no disponible para nuevos turnos (pasado, domingo o completo).'
                      : 'Tocá un horario disponible para agendar un turno.'}
                  </div>
                </div>
                <span className={`badge ${isDayUnavailable(selectedDay, activeCountsByDate[selectedDay] ?? 0) ? 'badge-danger' : 'badge-success'}`}>
                  {isDayUnavailable(selectedDay, activeCountsByDate[selectedDay] ?? 0) ? '✕ No disponible' : 'Disponible'}
                </span>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))',
                  gap: '0.45rem',
                }}
              >
                {CLINIC_TIME_SLOTS.map((slot) => {
                  const booked = occupiedSlotsByDate[selectedDay]?.get(slot);
                  const dayClosed = selectedDay < getTodayLocalIso() || new Date(`${selectedDay}T12:00:00`).getDay() === 0;
                  const unavailable = Boolean(booked) || dayClosed;
                  const bookedClient = booked ? clientMap.get(booked.clientId)?.fullName : undefined;

                  return (
                    <button
                      key={slot}
                      type="button"
                      disabled={unavailable}
                      title={
                        booked
                          ? `Ocupado: ${bookedClient ?? 'Turno'} — ${booked.reason}`
                          : dayClosed
                            ? 'Día no disponible'
                            : `Agendar a las ${slot}`
                      }
                      onClick={() => openAppointmentModal(false, '', '', selectedDay, slot)}
                      style={{
                        padding: '0.5rem 0.55rem',
                        borderRadius: 8,
                        border: unavailable ? '1px solid #fecdd3' : '1px solid #a7f3d0',
                        background: unavailable ? '#fff1f2' : '#f0fdf4',
                        color: unavailable ? '#be123c' : '#047857',
                        cursor: unavailable ? 'not-allowed' : 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 2,
                        fontSize: '0.84rem',
                        fontWeight: 600,
                        opacity: dayClosed && !booked ? 0.65 : 1,
                      }}
                    >
                      <span>{unavailable ? `✕ ${slot}` : slot}</span>
                      {booked && (
                        <span style={{ fontSize: '0.68rem', fontWeight: 500, maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {bookedClient ?? 'Ocupado'}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', padding: '0 0.25rem' }}>
              Seleccioná un día del calendario para ver sus horarios disponibles y ocupados (✕).
            </div>
          )}

          <div style={{ display: 'grid', gap: '0.75rem' }}>
            {visibleAppointments.length === 0 ? (
              <div className="card">
                <div className="empty-state">
                  <IconCalendar size={28} />
                  <div>
                    {selectedDay
                      ? `No hay turnos para el ${selectedDay}.`
                      : 'No hay turnos registrados en este mes.'}
                  </div>
                </div>
              </div>
            ) : (
              visibleAppointments.map((a) => {
                const client = clientMap.get(a.clientId);
                const pet = a.petId ? petMap.get(a.petId) : undefined;
                const canConfirm = a.status === 'SCHEDULED';
                const canCancel = a.status === 'SCHEDULED' || a.status === 'CONFIRMED';

                return (
                  <div key={a.id} className="card" style={{ display: 'grid', gap: '0.75rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.5rem' }}>
                      <div>
                        <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                          {toLocalDateKey(a.scheduledAt)} {toLocalTimeKey(a.scheduledAt)}
                        </div>
                        <strong style={{ fontSize: '1.05rem' }}>{a.reason}</strong>
                      </div>
                      <span className={`badge ${APPOINTMENT_STATUS_BADGE[a.status] ?? 'badge-neutral'}`}>
                        {labelOf(APPOINTMENT_STATUS_LABEL, a.status)}
                      </span>
                    </div>

                    <div className="grid-2">
                      <div className="card" style={{ background: 'var(--surface-subtle)', padding: '0.75rem' }}>
                        <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 4 }}>
                          Cliente
                        </div>
                        <div style={{ fontWeight: 600 }}>{client?.fullName ?? '—'}</div>
                        <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                          Tel: {client?.phone ?? '—'}{client?.documentNumber ? ` · Doc: ${client.documentNumber}` : ''}
                        </div>
                      </div>

                      <div className="card" style={{ background: 'var(--surface-subtle)', padding: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        {pet ? (
                          <>
                            <PetAvatar petId={pet.id} photoKey={pet.photoKey} name={pet.name} size={48} />
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                                Paciente
                              </div>
                              <div style={{ fontWeight: 600 }}>
                                {pet.name} · {SPECIES_LABEL[pet.species]}{pet.breed ? ` (${pet.breed})` : ''}
                              </div>
                              <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                                Edad: {formatAge(pet.estimatedAgeMonths)} · Peso: {pet.lastWeightKg ? `${pet.lastWeightKg} kg` : '—'}
                              </div>
                            </div>
                          </>
                        ) : (
                          <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>Sin paciente asociado</div>
                        )}
                      </div>
                    </div>

                    {(canConfirm || canCancel) && (
                      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                        {canConfirm && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => handleChangeApptStatus(a, 'CONFIRMED')}
                          >
                            Confirmado
                          </button>
                        )}
                        {canCancel && (
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => handleChangeApptStatus(a, 'CANCELLED')}
                          >
                            Cancelado
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Modal Historia Clínica (pantalla completa / modal amplia) */}
      <Modal
        open={Boolean(selectedPet)}
        title={selectedPet ? `Historia Clínica — ${selectedPet.pet.name}` : 'Historia Clínica'}
        onClose={() => setSelectedPet(null)}
        maxWidth={840}
      >
        {selectedPet && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                <PetAvatar petId={selectedPet.pet.id} photoKey={selectedPet.pet.photoKey} name={selectedPet.pet.name} size={64} />
                <div>
                  <span className="badge badge-success" style={{ marginBottom: '0.25rem' }}>
                    {SPECIES_LABEL[selectedPet.pet.species]}{selectedPet.pet.breed ? ` · ${selectedPet.pet.breed}` : ''}
                  </span>
                  <h2 style={{ margin: 0, fontSize: '1.2rem' }}>{selectedPet.pet.name}</h2>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                    Edad: {formatAge(selectedPet.pet.estimatedAgeMonths)} · Peso: {selectedPet.weights[0]?.weightKg ? `${selectedPet.weights[0].weightKg} kg` : 'Sin registro'}
                  </div>
                  {selectedPet.pet.allergies.length > 0 && (
                    <div style={{ marginTop: '0.35rem', display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                      {selectedPet.pet.allergies.map((a) => (<span key={a} className="badge badge-danger">Alergia: {a}</span>))}
                    </div>
                  )}
                </div>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    const ownerId = selectedPet.pet.clientIds[0] ?? '';
                    const ownerName = clientMap.get(ownerId)?.fullName ?? '';
                    openNewSale({
                      clientId: ownerId,
                      clientName: ownerName,
                      petId: selectedPet.pet.id,
                      petName: selectedPet.pet.name,
                      item: {
                        itemType: 'CONSULTATION',
                        description: `Consulta - ${selectedPet.pet.name}`,
                        quantity: 1,
                        unitPrice: 10000,
                      },
                    });
                  }}
                >
                  Cobrarle
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    const ownerId = selectedPet.pet.clientIds[0] ?? '';
                    openAppointmentModal(false, ownerId, selectedPet.pet.id);
                  }}
                >
                  <IconCalendar size={14} /> <span>Agendar Turno</span>
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    const months = selectedPet.pet.estimatedAgeMonths;
                    setPetName(selectedPet.pet.name);
                    setPetSpecies(selectedPet.pet.species);
                    setPetBreed(selectedPet.pet.breed ?? '');
                    if (months !== undefined && months >= 12 && months % 12 === 0) {
                      setPetAgeUnit('years');
                      setPetAgeMonths(String(months / 12));
                    } else {
                      setPetAgeUnit('months');
                      setPetAgeMonths(months !== undefined ? String(months) : '');
                    }
                    setPetWeightKg(selectedPet.weights[0]?.weightKg !== undefined ? String(selectedPet.weights[0].weightKg) : '');
                    setPetPhotoFile(null);
                    setPetAllergies(selectedPet.pet.allergies.join(', '));
                    openModal('editPet');
                  }}
                >
                  Editar Mascota
                </button>
              </div>
            </div>

            <div className="segmented" style={{ marginBottom: '1rem', flexWrap: 'wrap' }}>
              {(
                [
                  ['consultations', `Consultas (${selectedPet.consultations.length})`],
                  ['treatments', `Tratamientos (${selectedPet.treatments.length})`],
                  ['vaccinations', `Vacunas (${selectedPet.vaccinations.length})`],
                  ['dewormings', `Desparasit. (${selectedPet.dewormings.length})`],
                  ['weights', `Peso (${selectedPet.weights.length})`],
                  ['procedures', `Procedimientos (${selectedPet.procedures.length})`],
                  ['attachments', `Adjuntos (${selectedPet.attachments.length})`],
                ] as const
              ).map(([key, label]) => (
                <button key={key} type="button" className={`segmented-btn ${clinicalTab === key ? 'active' : ''}`} onClick={() => setClinicalTab(key)}>
                  {label}
                </button>
              ))}
            </div>

            {clinicalTab === 'consultations' && (
              <div>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  style={{ marginBottom: '0.75rem' }}
                  onClick={() => {
                    setConsultReason('');
                    setConsultWeight('');
                    setConsultAnamnesis('');
                    setConsultDiagnosis('');
                    setConsultObservations('');
                    openModal('consultation');
                  }}
                >
                  <IconPlus size={14} /> <span>Nueva Consulta</span>
                </button>
                {selectedPet.consultations.length === 0 ? (
                  <div style={{ fontSize: '0.86rem', color: 'var(--text-muted)' }}>No hay consultas registradas para este paciente.</div>
                ) : (
                  selectedPet.consultations.map((c) => (
                    <div key={c.id} className="card" style={{ marginBottom: '0.5rem', background: 'var(--surface-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem' }}>
                      <div style={{ display: 'grid', gap: '0.25rem', minWidth: 0 }}>
                        <div>
                          <strong>{c.reason}</strong>{' '}
                          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                            ({c.date.slice(0, 10)}{c.weightKg !== undefined ? ` · ${c.weightKg} kg` : ''})
                          </span>
                        </div>
                        {c.anamnesis && (
                          <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                            <strong>Descripción / Qué ocurrió:</strong> {c.anamnesis}
                          </div>
                        )}
                        {(c.definitiveDiagnosis || c.presumptiveDiagnosis) && (
                          <div style={{ fontSize: '0.84rem' }}>
                            <strong>Diagnóstico:</strong> {c.definitiveDiagnosis ?? c.presumptiveDiagnosis}
                          </div>
                        )}
                        {c.observations && (
                          <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                            <strong>Observaciones:</strong> {c.observations}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => {
                          setEditingConsultId(c.id);
                          setConsultReason(c.reason);
                          setConsultWeight(c.weightKg !== undefined ? String(c.weightKg) : '');
                          setConsultAnamnesis(c.anamnesis ?? '');
                          setConsultDiagnosis(c.definitiveDiagnosis ?? '');
                          setConsultObservations(c.observations ?? '');
                          openModal('editConsultation');
                        }}
                      >
                        Editar / Completar
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}

            {clinicalTab === 'treatments' && (
              <div>
                <button type="button" className="btn btn-primary btn-sm" style={{ marginBottom: '0.75rem' }} onClick={() => openModal('treatment')}>
                  <IconPlus size={14} /> <span>Nuevo Tratamiento</span>
                </button>
                {selectedPet.treatments.map((t) => (
                  <div key={t.id} className="card" style={{ marginBottom: '0.5rem', background: 'var(--surface-subtle)' }}>
                    <strong>{t.name}</strong> — {t.dosage} · {t.frequency}
                  </div>
                ))}
              </div>
            )}

            {clinicalTab === 'vaccinations' && (
              <div>
                <button type="button" className="btn btn-primary btn-sm" style={{ marginBottom: '0.75rem' }} onClick={() => openModal('vaccination')}>
                  <IconPlus size={14} /> <span>Registrar Vacuna</span>
                </button>
                {selectedPet.vaccinations.map((v) => (
                  <div key={v.id} className="card" style={{ marginBottom: '0.5rem', background: 'var(--surface-subtle)' }}>
                    <strong>{v.vaccineName}</strong> ({v.appliedAt.slice(0, 10)})
                    {v.nextDueAt && <span style={{ fontSize: '0.82rem' }}> · Próxima: {v.nextDueAt.slice(0, 10)}</span>}
                  </div>
                ))}
              </div>
            )}

            {clinicalTab === 'dewormings' && (
              <div>
                <button type="button" className="btn btn-primary btn-sm" style={{ marginBottom: '0.75rem' }} onClick={() => openModal('deworming')}>
                  <IconPlus size={14} /> <span>Registrar Desparasitación</span>
                </button>
                {selectedPet.dewormings.map((d) => (
                  <div key={d.id} className="card" style={{ marginBottom: '0.5rem', background: 'var(--surface-subtle)' }}>
                    <strong>{d.productName}</strong> {d.dose ? `(${d.dose})` : ''} · {d.appliedAt.slice(0, 10)}
                  </div>
                ))}
              </div>
            )}

            {clinicalTab === 'weights' && (
              <div>
                <button type="button" className="btn btn-primary btn-sm" style={{ marginBottom: '0.75rem' }} onClick={() => openModal('weight')}>
                  <IconPlus size={14} /> <span>Registrar Peso</span>
                </button>
                {selectedPet.weights.map((w) => (
                  <div key={w.id} className="card" style={{ marginBottom: '0.5rem', background: 'var(--surface-subtle)' }}>
                    <strong>{w.weightKg} kg</strong> — {w.recordedAt.slice(0, 10)} ({labelOf(WEIGHT_SOURCE_LABEL, w.source)})
                  </div>
                ))}
              </div>
            )}

            {clinicalTab === 'procedures' && (
              <div>
                <button type="button" className="btn btn-primary btn-sm" style={{ marginBottom: '0.75rem' }} onClick={() => openModal('procedure')}>
                  <IconPlus size={14} /> <span>Registrar Procedimiento</span>
                </button>
                {selectedPet.procedures.map((p) => (
                  <div key={p.id} className="card" style={{ marginBottom: '0.5rem', background: 'var(--surface-subtle)' }}>
                    <strong>{p.type}</strong> ({p.performedAt.slice(0, 10)}) — {p.description}
                  </div>
                ))}
              </div>
            )}

            {clinicalTab === 'attachments' && (
              <div>
                <button type="button" className="btn btn-primary btn-sm" style={{ marginBottom: '0.75rem' }} onClick={() => openModal('attachment')}>
                  <IconPlus size={14} /> <span>Subir Adjunto</span>
                </button>
                {selectedPet.attachments.map((att) => (
                  <div key={att.id} className="card" style={{ marginBottom: '0.5rem', background: 'var(--surface-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span>{att.fileName}</span>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleViewAttachment(selectedPet.pet.id, att.id, att.fileName)}>
                      Descargar
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Modals */}
      <Modal open={modal === 'client'} title="Nuevo Cliente" onClose={() => setModal(null)}>
        <form onSubmit={handleCreateClient}>
          {error && <div className="alert-error">{error}</div>}
          <div className="field"><label>Nombre completo</label><input value={clientName} onChange={(e) => setClientName(e.target.value)} minLength={2} required /></div>
          <div className="field"><label>Teléfono (mínimo 4 caracteres)</label><input value={clientPhone} onChange={(e) => setClientPhone(e.target.value)} minLength={4} required /></div>
          <div className="field"><label>Documento (opcional)</label><input value={clientDoc} onChange={(e) => setClientDoc(e.target.value)} /></div>
          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={submitting}>
            {submitting ? 'Guardando...' : 'Guardar Cliente'}
          </button>
        </form>
      </Modal>

      <Modal open={modal === 'editClient'} title="Editar Cliente" onClose={() => setModal(null)}>
        <form onSubmit={handleEditClient}>
          {error && <div className="alert-error">{error}</div>}
          <div className="field"><label>Nombre completo</label><input value={clientName} onChange={(e) => setClientName(e.target.value)} minLength={2} required /></div>
          <div className="field"><label>Teléfono</label><input value={clientPhone} onChange={(e) => setClientPhone(e.target.value)} minLength={4} required /></div>
          <div className="field"><label>Documento</label><input value={clientDoc} onChange={(e) => setClientDoc(e.target.value)} /></div>
          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={submitting}>
            {submitting ? 'Guardando...' : 'Actualizar Cliente'}
          </button>
        </form>
      </Modal>

      <Modal open={modal === 'pet' || modal === 'editPet'} title={modal === 'editPet' ? 'Editar Mascota' : 'Nueva Mascota'} onClose={() => setModal(null)}>
        <form onSubmit={modal === 'editPet' ? handleEditPet : handleCreatePet}>
          {error && <div className="alert-error">{error}</div>}
          <div className="field"><label>Nombre</label><input value={petName} onChange={(e) => setPetName(e.target.value)} required /></div>
          <div className="grid-2">
            <div className="field">
              <label>Especie</label>
              <select value={petSpecies} onChange={(e) => setPetSpecies(e.target.value as PetSpecies)}>
                <option value="DOG">Perro</option><option value="CAT">Gato</option><option value="OTHER">Otro</option>
              </select>
            </div>
            <div className="field"><label>Raza</label><input value={petBreed} onChange={(e) => setPetBreed(e.target.value)} placeholder="Ej. Labrador" /></div>
          </div>
          <div className="grid-2">
            <div className="field">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <label style={{ margin: 0 }}>Edad</label>
                <div className="segmented">
                  <button
                    type="button"
                    className={`segmented-btn ${petAgeUnit === 'months' ? 'active' : ''}`}
                    style={{ padding: '0.2rem 0.55rem', fontSize: '0.75rem' }}
                    onClick={() => setPetAgeUnit('months')}
                  >
                    Meses
                  </button>
                  <button
                    type="button"
                    className={`segmented-btn ${petAgeUnit === 'years' ? 'active' : ''}`}
                    style={{ padding: '0.2rem 0.55rem', fontSize: '0.75rem' }}
                    onClick={() => setPetAgeUnit('years')}
                  >
                    Años
                  </button>
                </div>
              </div>
              <input
                type="number"
                min="0"
                max={petAgeUnit === 'years' ? '40' : '480'}
                step={petAgeUnit === 'years' ? '0.5' : '1'}
                value={petAgeMonths}
                onChange={(e) => setPetAgeMonths(e.target.value)}
                placeholder={petAgeUnit === 'years' ? 'Ej. 2' : 'Ej. 24'}
              />
            </div>
            <div className="field"><label>Peso (kg)</label><input type="number" step="0.1" min="0.1" max="300" value={petWeightKg} onChange={(e) => setPetWeightKg(e.target.value)} placeholder="Ej. 12.5" /></div>
          </div>
          {modal === 'pet' && (
            <div className="field">
              <label>Responsable</label>
              <select value={petClientId} onChange={(e) => setPetClientId(e.target.value)} required>
                <option value="">Seleccionar cliente...</option>
                {clients.map((c) => (<option key={c.id} value={c.id}>{c.fullName}</option>))}
              </select>
            </div>
          )}
          <div className="field">
            <label>Fotografía del paciente (opcional)</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
              <input
                id="pet-photo-upload"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                style={{ display: 'none' }}
                onChange={(e) => setPetPhotoFile(e.target.files?.[0] ?? null)}
              />
              <label htmlFor="pet-photo-upload" className="btn btn-secondary btn-sm" style={{ margin: 0, cursor: 'pointer' }}>
                Seleccionar fotografía
              </label>
              <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                {petPhotoFile ? petPhotoFile.name : 'Ningún archivo seleccionado'}
              </span>
            </div>
          </div>
          <div className="field"><label>Alergias (separadas por coma)</label><input value={petAllergies} onChange={(e) => setPetAllergies(e.target.value)} /></div>
          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={(modal === 'pet' && !petClientId) || submitting}>
            {submitting ? 'Guardando...' : modal === 'editPet' ? 'Actualizar Mascota' : 'Registrar Mascota'}
          </button>
        </form>
      </Modal>

      <Modal
        open={modal === 'appointment'}
        title={
          apptNewClientMode
            ? apptScheduleNow
              ? 'Nuevo Cliente, Paciente y Turno'
              : 'Nuevo Cliente y Paciente'
            : 'Agendar Turno'
        }
        onClose={() => setModal(null)}
      >
        <form onSubmit={handleCreateAppointment}>
          {error && <div className="alert-error">{error}</div>}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', gap: '0.5rem', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
              {apptNewClientMode ? 'Registrar cliente y paciente nuevos' : 'Seleccionar cliente'}
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setError(null);
                setApptNewClientMode((prev) => !prev);
              }}
            >
              {apptNewClientMode ? 'Usar cliente existente' : '+ Nuevo cliente'}
            </button>
          </div>

          {!apptNewClientMode ? (
            <>
              <div className="field">
                <label>Buscar cliente por nombre, apellido o teléfono</label>
                <input
                  type="search"
                  placeholder="Escribí para filtrar clientes..."
                  value={apptClientQuery}
                  onChange={(e) => setApptClientQuery(e.target.value)}
                />
              </div>
              <div style={{ maxHeight: 150, overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 8, marginBottom: '0.9rem' }}>
                {apptClientMatches.length === 0 ? (
                  <div style={{ padding: '0.6rem', fontSize: '0.84rem', color: 'var(--text-muted)' }}>Sin coincidencias</div>
                ) : (
                  apptClientMatches.map((c) => {
                    const selected = apptClientId === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setApptClientId(c.id);
                          setApptPetId('');
                        }}
                        style={{
                          width: '100%',
                          textAlign: 'left',
                          padding: '0.55rem 0.75rem',
                          border: 'none',
                          borderBottom: '1px solid var(--border)',
                          background: selected ? 'var(--primary-soft)' : 'transparent',
                          cursor: 'pointer',
                          display: 'flex',
                          justifyContent: 'space-between',
                        }}
                      >
                        <strong>{c.fullName}</strong>
                        <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>{c.phone}</span>
                      </button>
                    );
                  })
                )}
              </div>

              {apptClientId && (
                <div className="field">
                  <label>Paciente ({clientMap.get(apptClientId)?.fullName})</label>
                  <select value={apptPetId} onChange={(e) => setApptPetId(e.target.value)}>
                    <option value="">Sin paciente específico</option>
                    {apptClientPets.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({SPECIES_LABEL[p.species]})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </>
          ) : (
            <div style={{ display: 'grid', gap: '0.25rem', marginBottom: '0.75rem', padding: '0.75rem', background: 'var(--surface-subtle)', borderRadius: 10 }}>
              <div style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 4 }}>
                Datos del Cliente
              </div>
              <div className="field"><label>Nombre completo</label><input value={clientName} onChange={(e) => setClientName(e.target.value)} minLength={2} required /></div>
              <div className="grid-2">
                <div className="field"><label>Teléfono</label><input value={clientPhone} onChange={(e) => setClientPhone(e.target.value)} minLength={4} required /></div>
                <div className="field"><label>Documento (opcional)</label><input value={clientDoc} onChange={(e) => setClientDoc(e.target.value)} /></div>
              </div>

              <div style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', margin: '0.35rem 0' }}>
                Datos del Paciente
              </div>
              <div className="field"><label>Nombre del paciente</label><input value={petName} onChange={(e) => setPetName(e.target.value)} required /></div>
              <div className="grid-2">
                <div className="field">
                  <label>Especie</label>
                  <select value={petSpecies} onChange={(e) => setPetSpecies(e.target.value as PetSpecies)}>
                    <option value="DOG">Perro</option><option value="CAT">Gato</option><option value="OTHER">Otro</option>
                  </select>
                </div>
                <div className="field"><label>Raza</label><input value={petBreed} onChange={(e) => setPetBreed(e.target.value)} placeholder="Ej. Labrador" /></div>
              </div>
              <div className="grid-2">
                <div className="field">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <label style={{ margin: 0 }}>Edad</label>
                    <div className="segmented">
                      <button
                        type="button"
                        className={`segmented-btn ${petAgeUnit === 'months' ? 'active' : ''}`}
                        style={{ padding: '0.2rem 0.5rem', fontSize: '0.72rem' }}
                        onClick={() => setPetAgeUnit('months')}
                      >
                        Meses
                      </button>
                      <button
                        type="button"
                        className={`segmented-btn ${petAgeUnit === 'years' ? 'active' : ''}`}
                        style={{ padding: '0.2rem 0.5rem', fontSize: '0.72rem' }}
                        onClick={() => setPetAgeUnit('years')}
                      >
                        Años
                      </button>
                    </div>
                  </div>
                  <input
                    type="number"
                    min="0"
                    max={petAgeUnit === 'years' ? '40' : '480'}
                    step={petAgeUnit === 'years' ? '0.5' : '1'}
                    value={petAgeMonths}
                    onChange={(e) => setPetAgeMonths(e.target.value)}
                    placeholder={petAgeUnit === 'years' ? 'Ej. 2' : 'Ej. 24'}
                  />
                </div>
                <div className="field"><label>Peso (kg)</label><input type="number" step="0.1" min="0.1" max="300" value={petWeightKg} onChange={(e) => setPetWeightKg(e.target.value)} placeholder="Ej. 12.5" /></div>
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label>Fotografía (opcional)</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                  <input
                    id="appt-pet-photo-upload"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    style={{ display: 'none' }}
                    onChange={(e) => setPetPhotoFile(e.target.files?.[0] ?? null)}
                  />
                  <label htmlFor="appt-pet-photo-upload" className="btn btn-secondary btn-sm" style={{ margin: 0, cursor: 'pointer' }}>
                    Seleccionar fotografía
                  </label>
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                    {petPhotoFile ? petPhotoFile.name : 'Ningún archivo seleccionado'}
                  </span>
                </div>
              </div>
            </div>
          )}

          {apptNewClientMode && (
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                cursor: 'pointer',
                marginBottom: '0.85rem',
                fontWeight: 600,
                fontSize: '0.88rem',
              }}
            >
              <input
                type="checkbox"
                checked={apptScheduleNow}
                onChange={(e) => setApptScheduleNow(e.target.checked)}
                style={{ width: 16, height: 16 }}
              />
              <span>Agendar un turno ahora (opcional)</span>
            </label>
          )}

          {(!apptNewClientMode || apptScheduleNow) && (
            <>
              <div className="field">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                  <label style={{ margin: 0 }}>Fecha</label>
                  <span
                    className={`badge ${
                      isDayUnavailable(apptDay, activeCountsByDate[apptDay] ?? 0)
                        ? 'badge-danger'
                        : 'badge-success'
                    }`}
                  >
                    {isDayUnavailable(apptDay, activeCountsByDate[apptDay] ?? 0)
                      ? '✕ Día no disponible'
                      : 'Día disponible'}
                  </span>
                </div>
                <input
                  type="date"
                  value={apptDay}
                  onChange={(e) => {
                    const nextDay = e.target.value;
                    setApptDay(nextDay);
                    if (nextDay && nextDay.slice(0, 7) !== calendarMonth) {
                      void loadAppointments(nextDay.slice(0, 7));
                    }
                  }}
                  required
                />
              </div>

              <div className="field">
                <label>Horario (disponibles / ocupados con ✕)</label>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(76px, 1fr))',
                    gap: '0.35rem',
                  }}
                >
                  {CLINIC_TIME_SLOTS.map((slot) => {
                    const booked = occupiedSlotsByDate[apptDay]?.get(slot);
                    const dayClosed = apptDay < getTodayLocalIso() || new Date(`${apptDay}T12:00:00`).getDay() === 0;
                    const unavailable = Boolean(booked) || dayClosed;
                    const isSelected = apptTime === slot && !unavailable;

                    return (
                      <button
                        key={slot}
                        type="button"
                        disabled={unavailable}
                        onClick={() => setApptTime(slot)}
                        style={{
                          padding: '0.4rem 0.25rem',
                          borderRadius: 7,
                          fontSize: '0.8rem',
                          fontWeight: 600,
                          cursor: unavailable ? 'not-allowed' : 'pointer',
                          border: isSelected
                            ? '2px solid var(--primary)'
                            : unavailable
                              ? '1px solid #fecdd3'
                              : '1px solid #a7f3d0',
                          background: isSelected
                            ? 'var(--primary)'
                            : unavailable
                              ? '#fff1f2'
                              : '#f0fdf4',
                          color: isSelected
                            ? '#fff'
                            : unavailable
                              ? '#be123c'
                              : '#047857',
                        }}
                      >
                        {unavailable ? `✕ ${slot}` : slot}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="field"><label>Motivo</label><input value={apptReason} onChange={(e) => setApptReason(e.target.value)} minLength={2} required /></div>
            </>
          )}

          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={(!apptNewClientMode && !apptClientId) || submitting}>
            {submitting
              ? 'Guardando...'
              : apptNewClientMode
                ? apptScheduleNow
                  ? 'Crear Cliente, Paciente y Turno'
                  : 'Guardar Cliente y Paciente'
                : 'Confirmar Turno'}
          </button>
        </form>
      </Modal>

      <Modal open={modal === 'consultation' || modal === 'editConsultation'} title={modal === 'editConsultation' ? 'Completar / Editar Consulta' : 'Nueva Consulta'} onClose={() => setModal(null)}>
        <form onSubmit={modal === 'editConsultation' ? handleEditConsultation : handleAddConsultation}>
          {error && <div className="alert-error">{error}</div>}
          <div className="field"><label>Motivo</label><input value={consultReason} onChange={(e) => setConsultReason(e.target.value)} minLength={2} required /></div>
          <div className="field"><label>Peso (kg)</label><input type="number" step="0.1" value={consultWeight} onChange={(e) => setConsultWeight(e.target.value)} /></div>
          <div className="field"><label>Descripción / Qué ocurrió</label><textarea value={consultAnamnesis} onChange={(e) => setConsultAnamnesis(e.target.value)} placeholder="Síntomas, evolución, detalles de la atención..." /></div>
          <div className="field"><label>Diagnóstico</label><textarea value={consultDiagnosis} onChange={(e) => setConsultDiagnosis(e.target.value)} /></div>
          <div className="field"><label>Observaciones</label><textarea value={consultObservations} onChange={(e) => setConsultObservations(e.target.value)} placeholder="Indicaciones adicionales..." /></div>
          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={submitting}>
            {submitting ? 'Guardando...' : 'Guardar Consulta'}
          </button>
        </form>
      </Modal>

      <Modal open={modal === 'treatment'} title="Nuevo Tratamiento" onClose={() => setModal(null)}>
        <form onSubmit={handleAddTreatment}>
          {error && <div className="alert-error">{error}</div>}
          <div className="field"><label>Fármaco / Indicación</label><input value={treatName} onChange={(e) => setTreatName(e.target.value)} required /></div>
          <div className="field"><label>Dosis</label><input value={treatDosage} onChange={(e) => setTreatDosage(e.target.value)} required /></div>
          <div className="field"><label>Frecuencia</label><input value={treatFreq} onChange={(e) => setTreatFreq(e.target.value)} required /></div>
          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={submitting}>
            {submitting ? 'Guardando...' : 'Guardar Tratamiento'}
          </button>
        </form>
      </Modal>

      <Modal open={modal === 'vaccination'} title="Registrar Vacuna" onClose={() => setModal(null)}>
        <form onSubmit={handleAddVaccination}>
          {error && <div className="alert-error">{error}</div>}
          <div className="field"><label>Vacuna</label><input value={vacName} onChange={(e) => setVacName(e.target.value)} required /></div>
          <div className="field"><label>Lote (opcional)</label><input value={vacBatch} onChange={(e) => setVacBatch(e.target.value)} /></div>
          <div className="field"><label>Próximo refuerzo (opcional)</label><input type="date" value={vacNext} onChange={(e) => setVacNext(e.target.value)} /></div>
          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={submitting}>
            {submitting ? 'Guardando...' : 'Guardar Vacuna'}
          </button>
        </form>
      </Modal>

      <Modal open={modal === 'deworming'} title="Registrar Desparasitación" onClose={() => setModal(null)}>
        <form onSubmit={handleAddDeworming}>
          {error && <div className="alert-error">{error}</div>}
          <div className="field"><label>Producto</label><input value={dewProduct} onChange={(e) => setDewProduct(e.target.value)} required /></div>
          <div className="field"><label>Dosis</label><input value={dewDose} onChange={(e) => setDewDose(e.target.value)} /></div>
          <div className="field"><label>Próximo refuerzo</label><input type="date" value={dewNext} onChange={(e) => setDewNext(e.target.value)} /></div>
          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={submitting}>
            {submitting ? 'Guardando...' : 'Guardar Desparasitación'}
          </button>
        </form>
      </Modal>

      <Modal open={modal === 'weight'} title="Registrar Peso" onClose={() => setModal(null)}>
        <form onSubmit={handleAddWeight}>
          {error && <div className="alert-error">{error}</div>}
          <div className="field"><label>Peso (kg)</label><input type="number" step="0.1" min="0.1" value={manualWeight} onChange={(e) => setManualWeight(e.target.value)} required /></div>
          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={submitting}>
            {submitting ? 'Guardando...' : 'Guardar Peso'}
          </button>
        </form>
      </Modal>

      <Modal open={modal === 'procedure'} title="Registrar Procedimiento" onClose={() => setModal(null)}>
        <form onSubmit={handleAddProcedure}>
          {error && <div className="alert-error">{error}</div>}
          <div className="field"><label>Tipo (ej. Cirugía, Radiografía)</label><input value={procType} onChange={(e) => setProcType(e.target.value)} required /></div>
          <div className="field"><label>Descripción</label><textarea value={procDesc} onChange={(e) => setProcDesc(e.target.value)} required /></div>
          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={submitting}>
            {submitting ? 'Guardando...' : 'Guardar Procedimiento'}
          </button>
        </form>
      </Modal>

      <Modal open={modal === 'attachment'} title="Subir Adjunto Clínico" onClose={() => setModal(null)}>
        <form onSubmit={handleUploadAttachment}>
          {error && <div className="alert-error">{error}</div>}
          <div className="field">
            <label>Archivo (JPEG, PNG, WEBP o PDF — máx 10 MB)</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
              <input
                id="clinical-attachment-upload"
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                style={{ display: 'none' }}
                onChange={(e) => setAttachFile(e.target.files?.[0] ?? null)}
              />
              <label htmlFor="clinical-attachment-upload" className="btn btn-secondary btn-sm" style={{ margin: 0, cursor: 'pointer' }}>
                Seleccionar archivo
              </label>
              <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                {attachFile ? attachFile.name : 'Ningún archivo seleccionado'}
              </span>
            </div>
          </div>
          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={!attachFile || submitting}>
            {submitting ? 'Subiendo...' : 'Subir Adjunto'}
          </button>
        </form>
      </Modal>
    </div>
  );
}
