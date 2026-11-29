import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  AppointmentStatus,
  PetSpecies,
  VALID_APPOINTMENT_TRANSITIONS,
} from '@vet/shared';
import { IconCalendar, IconPaw, IconPlus, PageHeader } from '../../components/Icons.js';
import { Modal, SearchInput } from '../../components/ui.js';
import { ApiClientError, apiFetchBlob, apiRequest } from '../../shared/api-client.js';
import { useSubmitLock } from '../../shared/use-submit-lock.js';
import {
  APPOINTMENT_STATUS_BADGE,
  APPOINTMENT_STATUS_LABEL,
  labelOf,
  WEIGHT_SOURCE_LABEL,
} from '../../shared/labels.js';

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
  clientIds: string[];
  isActive: boolean;
}

interface ClinicalRecord {
  pet: PetItem & { breed?: string; allergies: string[] };
  consultations: {
    id: string;
    date: string;
    reason: string;
    definitiveDiagnosis?: string;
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

export function VeterinaryPage() {
  const [tab, setTab] = useState<'clients' | 'patients' | 'appointments'>('clients');
  const [clinicalTab, setClinicalTab] = useState<
    'consultations' | 'treatments' | 'vaccinations' | 'dewormings' | 'weights' | 'procedures' | 'attachments'
  >('consultations');
  const [search, setSearch] = useState('');
  const [clients, setClients] = useState<ClientItem[]>([]);
  const [pets, setPets] = useState<PetItem[]>([]);
  const [appointments, setAppointments] = useState<AppointmentItem[]>([]);
  const [selectedPet, setSelectedPet] = useState<ClinicalRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { submitting, runLocked } = useSubmitLock();

  const [modal, setModal] = useState<
    | 'client'
    | 'editClient'
    | 'pet'
    | 'editPet'
    | 'appointment'
    | 'consultation'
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
  const [petClientId, setPetClientId] = useState('');
  const [petAllergies, setPetAllergies] = useState('');

  // Clinical forms
  const [consultReason, setConsultReason] = useState('');
  const [consultWeight, setConsultWeight] = useState('');
  const [consultDiagnosis, setConsultDiagnosis] = useState('');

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

  // Appointment form
  const [apptClientId, setApptClientId] = useState('');
  const [apptDate, setApptDate] = useState(new Date().toISOString().slice(0, 16));
  const [apptReason, setApptReason] = useState('');

  const currentMonth = new Date().toISOString().slice(0, 7);

  const loadAll = async () => {
    try {
      const [cRes, pRes, aRes] = await Promise.all([
        apiRequest<{ clients: ClientItem[] }>('/api/veterinary/clients'),
        apiRequest<{ pets: PetItem[] }>('/api/veterinary/pets'),
        apiRequest<{ appointments: AppointmentItem[] }>(
          `/api/veterinary/appointments?month=${currentMonth}`
        ),
      ]);
      setClients(cRes.clients);
      setPets(pRes.pets);
      setAppointments(aRes.appointments);
      if (!petClientId && cRes.clients[0]) setPetClientId(cRes.clients[0].id);
      if (!apptClientId && cRes.clients[0]) setApptClientId(cRes.clients[0].id);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Error al cargar datos clínicos.');
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const clientMap = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);

  const filteredPets = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return pets;
    return pets.filter((p) => {
      const owner = p.clientIds.map((id) => clientMap.get(id)?.fullName ?? '').join(' ');
      return p.name.toLowerCase().includes(q) || owner.toLowerCase().includes(q);
    });
  }, [pets, search, clientMap]);

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (c) => c.fullName.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q)
    );
  }, [clients, search]);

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
    setModal(m);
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
        if (!apptClientId) setApptClientId(res.client.id);
        setClientName('');
        setClientPhone('');
        setClientDoc('');
        setModal(null);
        void loadAll();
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
        await loadAll();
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
            sex: 'UNKNOWN',
            allergies: petAllergies
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
            clientIds: [petClientId],
          }),
        });
        setPets((prev) => [...prev, res.pet]);
        setPetName('');
        setPetAllergies('');
        setModal(null);
        void loadAll();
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
            allergies: petAllergies
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
          }),
        });
        setModal(null);
        await Promise.all([loadAll(), openClinicalRecord(selectedPet.pet.id)]);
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
            definitiveDiagnosis: consultDiagnosis || undefined,
          }),
        });
        setConsultReason('');
        setConsultWeight('');
        setConsultDiagnosis('');
        setModal(null);
        await openClinicalRecord(selectedPet.pet.id);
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
        await openClinicalRecord(selectedPet.pet.id);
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
    setError(null);
    await runLocked(async () => {
      try {
        const res = await apiRequest<{ appointment: AppointmentItem }>('/api/veterinary/appointments', {
          method: 'POST',
          body: JSON.stringify({
            clientId: apptClientId,
            scheduledAt: new Date(apptDate).toISOString(),
            reason: apptReason,
          }),
        });
        setAppointments((prev) => [...prev, res.appointment]);
        setApptReason('');
        setModal(null);
        void loadAll();
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : 'Error al agendar turno.');
      }
    });
  };

  const handleChangeApptStatus = async (appt: AppointmentItem, status: AppointmentStatus) => {
    setError(null);
    try {
      await apiRequest(`/api/veterinary/appointments/${appt.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          month: appt.scheduledAt.slice(0, 7),
          status,
        }),
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'No se pudo cambiar el estado del turno.');
    }
  };

  return (
    <div>
      <PageHeader
        title="Clínica y Turnos"
        subtitle="Gestión de clientes, pacientes, historias clínicas y agenda"
        actions={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => {
              setClientName(''); setClientPhone(''); setClientDoc(''); openModal('client');
            }}>
              <IconPlus size={16} />
              <span>Cliente</span>
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => {
              setPetName(''); setPetAllergies(''); openModal('pet');
            }}>
              <IconPlus size={16} />
              <span>Mascota</span>
            </button>
            <button type="button" className="btn btn-primary" onClick={() => openModal('appointment')}>
              <IconCalendar size={16} />
              <span>Nuevo Turno</span>
            </button>
          </>
        }
      />

      {error && !modal && <div className="alert-error">{error}</div>}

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
          >
            Clientes ({clients.length})
          </button>
          <button
            type="button"
            className={`segmented-btn ${tab === 'patients' ? 'active' : ''}`}
            onClick={() => setTab('patients')}
          >
            Pacientes ({pets.length})
          </button>
          <button
            type="button"
            className={`segmented-btn ${tab === 'appointments' ? 'active' : ''}`}
            onClick={() => setTab('appointments')}
          >
            Agenda ({appointments.length})
          </button>
        </div>

        {tab !== 'appointments' && (
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder={tab === 'patients' ? 'Buscar mascota o tutor...' : 'Buscar cliente o teléfono...'}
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
                <thead>
                  <tr>
                    <th>Nombre</th>
                    <th>Teléfono</th>
                    <th>Documento</th>
                    <th style={{ textAlign: 'right' }}>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredClients.map((c) => (
                    <tr key={c.id}>
                      <td><strong>{c.fullName}</strong></td>
                      <td>{c.phone}</td>
                      <td style={{ color: 'var(--text-muted)' }}>{c.documentNumber || '—'}</td>
                      <td style={{ textAlign: 'right' }}>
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
                    <tr>
                      <th>Paciente</th>
                      <th>Especie</th>
                      <th>Tutor</th>
                      <th style={{ textAlign: 'right' }}>Ficha</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredPets.map((p) => {
                      const owner = p.clientIds
                        .map((id) => clientMap.get(id)?.fullName)
                        .filter(Boolean)
                        .join(', ');
                      return (
                        <tr key={p.id}>
                          <td><strong>{p.name}</strong></td>
                          <td><span className="badge badge-info">{SPECIES_LABEL[p.species]}</span></td>
                          <td style={{ color: 'var(--text-secondary)' }}>{owner || '—'}</td>
                          <td style={{ textAlign: 'right' }}>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => openClinicalRecord(p.id)}
                            >
                              Ver Historia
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

          {selectedPet && (
            <div className="card" style={{ borderColor: 'var(--primary-border)' }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '0.75rem',
                  marginBottom: '1rem',
                }}
              >
                <div>
                  <span className="badge badge-success" style={{ marginBottom: '0.35rem' }}>
                    {SPECIES_LABEL[selectedPet.pet.species]}
                  </span>
                  <h2 style={{ margin: 0, fontSize: '1.2rem' }}>{selectedPet.pet.name}</h2>
                  {selectedPet.pet.allergies.length > 0 && (
                    <div style={{ marginTop: '0.35rem', display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                      {selectedPet.pet.allergies.map((a) => (
                        <span key={a} className="badge badge-danger">Alergia: {a}</span>
                      ))}
                    </div>
                  )}
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      setPetName(selectedPet.pet.name);
                      setPetSpecies(selectedPet.pet.species);
                      setPetAllergies(selectedPet.pet.allergies.join(', '));
                      openModal('editPet');
                    }}
                  >
                    Editar Mascota
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSelectedPet(null)}>
                    Cerrar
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
                  <button
                    key={key}
                    type="button"
                    className={`segmented-btn ${clinicalTab === key ? 'active' : ''}`}
                    onClick={() => setClinicalTab(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {clinicalTab === 'consultations' && (
                <div>
                  <button type="button" className="btn btn-primary btn-sm" style={{ marginBottom: '0.75rem' }} onClick={() => openModal('consultation')}>
                    <IconPlus size={14} /> <span>Nueva Consulta</span>
                  </button>
                  {selectedPet.consultations.map((c) => (
                    <div key={c.id} className="card" style={{ marginBottom: '0.5rem', background: 'var(--surface-subtle)' }}>
                      <strong>{c.reason}</strong> <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>({c.date.slice(0, 10)})</span>
                      {c.definitiveDiagnosis && <div style={{ fontSize: '0.85rem' }}>Dx: {c.definitiveDiagnosis}</div>}
                    </div>
                  ))}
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
                    <div
                      key={att.id}
                      className="card"
                      style={{
                        marginBottom: '0.5rem',
                        background: 'var(--surface-subtle)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <span>{att.fileName}</span>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleViewAttachment(selectedPet.pet.id, att.id, att.fileName)}
                      >
                        Descargar
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {tab === 'appointments' && (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          {appointments.length === 0 ? (
            <div className="empty-state">
              <IconCalendar size={28} />
              <div>No hay turnos en el mes actual.</div>
            </div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Fecha y Hora</th>
                    <th>Cliente</th>
                    <th>Motivo</th>
                    <th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {appointments.map((a) => (
                    <tr key={a.id}>
                      <td><strong>{a.scheduledAt.replace('T', ' ').slice(0, 16)}</strong></td>
                      <td>{clientMap.get(a.clientId)?.fullName ?? '—'}</td>
                      <td>{a.reason}</td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                          <span className={`badge ${APPOINTMENT_STATUS_BADGE[a.status] ?? 'badge-neutral'}`}>
                            {labelOf(APPOINTMENT_STATUS_LABEL, a.status)}
                          </span>
                          {VALID_APPOINTMENT_TRANSITIONS[a.status].length > 0 && (
                            <select
                              aria-label="Cambiar estado del turno"
                              value=""
                              onChange={(e) => {
                                if (e.target.value) {
                                  void handleChangeApptStatus(a, e.target.value as AppointmentStatus);
                                }
                              }}
                              style={{ minHeight: 32, padding: '0.15rem 0.45rem', borderRadius: 6, fontSize: '0.82rem' }}
                            >
                              <option value="">Cambiar a...</option>
                              {VALID_APPOINTMENT_TRANSITIONS[a.status].map((st) => (
                                <option key={st} value={st}>{labelOf(APPOINTMENT_STATUS_LABEL, st)}</option>
                              ))}
                            </select>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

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

      <Modal open={modal === 'pet'} title="Nueva Mascota" onClose={() => setModal(null)}>
        <form onSubmit={handleCreatePet}>
          {error && <div className="alert-error">{error}</div>}
          <div className="field"><label>Nombre</label><input value={petName} onChange={(e) => setPetName(e.target.value)} required /></div>
          <div className="field">
            <label>Especie</label>
            <select value={petSpecies} onChange={(e) => setPetSpecies(e.target.value as PetSpecies)}>
              <option value="DOG">Perro</option><option value="CAT">Gato</option><option value="OTHER">Otro</option>
            </select>
          </div>
          <div className="field">
            <label>Responsable</label>
            <select value={petClientId} onChange={(e) => setPetClientId(e.target.value)} required>
              <option value="">Seleccionar cliente...</option>
              {clients.map((c) => (<option key={c.id} value={c.id}>{c.fullName}</option>))}
            </select>
          </div>
          <div className="field"><label>Alergias (separadas por coma)</label><input value={petAllergies} onChange={(e) => setPetAllergies(e.target.value)} /></div>
          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={!petClientId || submitting}>
            {submitting ? 'Guardando...' : 'Registrar Mascota'}
          </button>
        </form>
      </Modal>

      <Modal open={modal === 'editPet'} title="Editar Mascota" onClose={() => setModal(null)}>
        <form onSubmit={handleEditPet}>
          {error && <div className="alert-error">{error}</div>}
          <div className="field"><label>Nombre</label><input value={petName} onChange={(e) => setPetName(e.target.value)} required /></div>
          <div className="field">
            <label>Especie</label>
            <select value={petSpecies} onChange={(e) => setPetSpecies(e.target.value as PetSpecies)}>
              <option value="DOG">Perro</option><option value="CAT">Gato</option><option value="OTHER">Otro</option>
            </select>
          </div>
          <div className="field"><label>Alergias (separadas por coma)</label><input value={petAllergies} onChange={(e) => setPetAllergies(e.target.value)} /></div>
          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={submitting}>
            {submitting ? 'Guardando...' : 'Actualizar Mascota'}
          </button>
        </form>
      </Modal>

      <Modal open={modal === 'appointment'} title="Agendar Turno" onClose={() => setModal(null)}>
        <form onSubmit={handleCreateAppointment}>
          {error && <div className="alert-error">{error}</div>}
          <div className="field">
            <label>Cliente</label>
            <select value={apptClientId} onChange={(e) => setApptClientId(e.target.value)} required>
              <option value="">Seleccionar cliente...</option>
              {clients.map((c) => (<option key={c.id} value={c.id}>{c.fullName}</option>))}
            </select>
          </div>
          <div className="field"><label>Fecha y hora</label><input type="datetime-local" value={apptDate} onChange={(e) => setApptDate(e.target.value)} required /></div>
          <div className="field"><label>Motivo</label><input value={apptReason} onChange={(e) => setApptReason(e.target.value)} minLength={2} required /></div>
          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={!apptClientId || submitting}>
            {submitting ? 'Guardando...' : 'Confirmar Turno'}
          </button>
        </form>
      </Modal>

      <Modal open={modal === 'consultation'} title="Nueva Consulta" onClose={() => setModal(null)}>
        <form onSubmit={handleAddConsultation}>
          {error && <div className="alert-error">{error}</div>}
          <div className="field"><label>Motivo</label><input value={consultReason} onChange={(e) => setConsultReason(e.target.value)} minLength={2} required /></div>
          <div className="field"><label>Peso (kg)</label><input type="number" step="0.1" value={consultWeight} onChange={(e) => setConsultWeight(e.target.value)} /></div>
          <div className="field"><label>Diagnóstico</label><textarea value={consultDiagnosis} onChange={(e) => setConsultDiagnosis(e.target.value)} /></div>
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
            <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => setAttachFile(e.target.files?.[0] ?? null)} required />
          </div>
          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={!attachFile || submitting}>
            {submitting ? 'Subiendo...' : 'Subir Adjunto'}
          </button>
        </form>
      </Modal>
    </div>
  );
}
