# Especificación de Módulo A: Gestión Veterinaria (`veterinary`)

## 1. Responsabilidades
Gestionar el ciclo completo de clientes, mascotas, turnos e historia clínica veterinaria.

## 2. Casos de Uso Principales
- `CreateClient`, `UpdateClient`, `SearchClients`, `GetClientDetail`
- `CreatePet`, `UpdatePet`, `GetPetClinicalSheet`, `SearchPets`, `UploadPetPhoto`
- `CreateConsultation` (incluye diagnóstico, observaciones y registro automático de peso si se informa)
- `AddTreatment`, `AddVaccination`, `AddDeworming`, `AddWeightEntry`, `AddProcedure`
- `UploadClinicalAttachment`, `GetClinicalAttachment`
- `CreateAppointment`, `UpdateAppointmentStatus`, `ListAppointmentsByRange`

## 3. Reglas de Negocio
- **RV-01:** Toda mascota debe estar vinculada a al menos un `clientId` activo.
- **RV-02:** El historial clínico es cronológico e inmutable en cuanto a eliminaciones destructivas; las correcciones clínicas se registran como adendas/actualizaciones auditadas.
- **RV-03:** Al registrar una consulta con `weightKg > 0`, se inserta automáticamente un `WeightEntry` con `source: 'CONSULTATION'`.
- **RV-04:** Las transiciones válidas de `Appointment.status`:
  - `SCHEDULED` → `CONFIRMED | IN_PROGRESS | CANCELLED | NO_SHOW`
  - `CONFIRMED` → `IN_PROGRESS | CANCELLED | NO_SHOW`
  - `IN_PROGRESS` → `COMPLETED | CANCELLED`
  - Estados finales (`COMPLETED`, `CANCELLED`, `NO_SHOW`) no transicionan a activos.

## 4. Contratos HTTP (`/api/veterinary`)
- `GET/POST /clients`, `GET/PATCH /clients/:id`
- `GET/POST /pets`, `GET/PATCH /pets/:id`, `POST /pets/:id/photo`
- `GET /pets/:id/clinical-record`
- `POST /pets/:id/consultations`, `POST /pets/:id/treatments`, `POST /pets/:id/vaccinations`, `POST /pets/:id/dewormings`, `POST /pets/:id/weights`, `POST /pets/:id/procedures`
- `POST /pets/:id/attachments`, `GET /attachments/:attachmentId`
- `GET/POST /appointments`, `PATCH /appointments/:id`
