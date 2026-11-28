# Requisitos del Sistema (SRS) — Sistema Integral de Gestión Veterinaria

## 1. Propósito y Alcance
Sistema web progresivo (PWA) para la gestión integral de **una única clínica veterinaria**. Centraliza la operación clínica (Módulo A), inventario y compras (Módulo B), ventas y caja (Módulo C) y administración transversal.

### Fuera de alcance (v1)
- Arquitectura multi-tenant / múltiples sucursales.
- Aplicaciones móviles nativas independientes (iOS/Android).
- Emisión fiscal obligatoria acoplada (la integración con ARCA se define como puerto opcional desacoplado).
- Mensajería automática externa (WhatsApp/SMS/Email) en v1; la agenda es de uso interno.

---

## 2. Requisitos Funcionales (RF)

### 2.1 Módulo A — Gestión Veterinaria
- **RF-VET-01:** Registrar, consultar, editar y desactivar clientes (nombre, apellido, documento opcional, teléfono, email opcional, dirección, notas).
- **RF-VET-02:** Registrar, consultar, editar y desactivar mascotas (nombre, especie, raza, sexo, fecha nacimiento/edad estimada, color/señas, estado reproductivo, microchip opcional, foto).
- **RF-VET-03:** Asociar uno o más clientes responsables a una mascota y visualizar las mascotas de un cliente.
- **RF-VET-04:** Mantener una ficha individual de paciente con acceso rápido a resumen clínico, alertas/alergias y evolución de peso.
- **RF-VET-05:** Registrar consultas veterinarias (motivo, anamnesis, examen físico, temperatura, peso, diagnóstico presuntivo/definitivo, observaciones clínicas, veterinario responsable).
- **RF-VET-06:** Registrar tratamientos asociados a consultas o pacientes (fármaco/indicación, dosis, frecuencia, duración, notas).
- **RF-VET-07:** Registrar vacunaciones (vacuna, lote, fecha de aplicación, próxima dosis recomendada, profesional).
- **RF-VET-08:** Registrar desparasitaciones (producto, dosis, fecha, próximo refuerzo).
- **RF-VET-09:** Registrar historial de peso y visualizar su evolución cronológica.
- **RF-VET-10:** Registrar historial de procedimientos (cirugías, curaciones, estudios, internaciones breves).
- **RF-VET-11:** Adjuntar archivos/documentos clínicos e imágenes a la ficha de la mascota o consulta (almacenamiento privado en R2).
- **RF-VET-12:** Gestionar agenda de consultas y turnos (crear, reprogramar, cambiar estado: `SCHEDULED`, `CONFIRMED`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`, `NO_SHOW`).

### 2.2 Módulo B — Inventario y Stock
- **RF-INV-01:** Administrar catálogo de productos (SKU/código interno, código de barras opcional, nombre, descripción, categoría, unidad de medida, costo unitario, precio de venta, stock mínimo, flag `tracksExpiration`, activo/inactivo).
- **RF-INV-02:** Administrar categorías de productos y proveedores (razón social, CUIT/ID fiscal opcional, teléfono, email, notas).
- **RF-INV-03:** Registrar compras a proveedores con detalle de ítems, costos, cantidades, lotes y fechas de vencimiento (si aplica), incrementando el stock.
- **RF-INV-04:** Registrar entradas, salidas y ajustes manuales de inventario con motivo obligatorio y usuario responsable.
- **RF-INV-05:** Descontar stock automáticamente al confirmarse una venta de productos (coordinado con Módulo C).
- **RF-INV-06:** Generar alertas de reposición cuando `stockActual <= stockMinimo`.
- **RF-INV-07:** Controlar lotes con fecha de vencimiento y emitir alertas de productos próximos a vencer o vencidos.
- **RF-INV-08:** Consultar historial completo e inmutable de movimientos de stock por producto, fecha o tipo.

### 2.3 Módulo C — Caja y Administración Comercial
- **RF-SAL-01:** Registrar ventas compuestas por ítems de producto (desde Inventario), consultas o tratamientos (servicios veterinarios).
- **RF-SAL-02:** Soportar múltiples métodos de pago (Efectivo, Débito, Crédito, Transferencia, Otro configurable) incluso combinados en una misma venta.
- **RF-SAL-03:** Soportar pagos parciales y generación automática de cuentas pendientes (cuenta corriente por cliente), permitiendo registrar cobros posteriores hasta saldar.
- **RF-SAL-04:** Emitir comprobante interno no fiscal por cada venta o cobro (numeración interna correlativa).
- **RF-SAL-05:** Permitir anulación de ventas con motivo obligatorio, generando reversión de stock y contra-asiento de caja según corresponda.
- **RF-SAL-06:** Mantener un puerto opcional e independiente para facturación electrónica ARCA, sin bloquear ni confundir la operación de comprobantes internos.
- **RF-CSH-01:** Registrar apertura de caja con monto inicial y usuario responsable (solo una sesión de caja abierta a la vez).
- **RF-CSH-02:** Registrar ingresos y egresos manuales de caja con categoría/motivo y método de pago.
- **RF-CSH-03:** Registrar automáticamente en la sesión de caja abierta los cobros de ventas y de cuentas pendientes.
- **RF-CSH-04:** Realizar cierre de caja con arqueo (monto teórico vs. monto real contado, diferencia y observaciones).
- **RF-CSH-05:** Consultar historial de transacciones y cierres de caja, y generar reportes económicos por período.

### 2.4 Módulos Transversales
- **RF-ADM-01:** Autenticación segura de usuarios con inicio/cierre de sesión y rotación de tokens.
- **RF-ADM-02:** Gestión de usuarios, roles y permisos granulares (RBAC).
- **RF-ADM-03:** Configuración general de la veterinaria (nombre, dirección, teléfono, moneda por defecto, días de alerta de vencimiento, etc.).
- **RF-ADM-04:** Dashboard operativo con indicadores clave del día (turnos, ventas, estado de caja, alertas de stock/vencimiento).
- **RF-ADM-05:** Auditoría de acciones sensibles (log append-only).
- **RF-ADM-06:** Generación y descarga/verificación de copias de seguridad (backups) en R2 con checksum SHA-256.
- **RF-ADM-07:** Reportes clínicos, de inventario y económicos exportables.

---

## 3. Requisitos No Funcionales (RNF)

- **RNF-01 (PWA & Mobile-First):** Instalable en Android, iOS y escritorio; usable cómodamente desde viewports de 360px de ancho con navegación táctil optimizada (bottom-nav en móvil, sidebar en escritorio).
- **RNF-02 (Arquitectura):** Monolito modular con separación estricta Presentation / Application / Domain / Infrastructure.
- **RNF-03 (Persistencia):** Exclusivamente archivos JSON en Cloudflare R2 (sin SQL/NoSQL tradicional). Multimedia en R2 privado.
- **RNF-04 (Consistencia y Concurrencia):** Control de versiones optimista (`ETag` + `version`), idempotency keys y `CommerceCoordinatorDO` + WAL para operaciones multi-objeto (ventas/stock/caja).
- **RNF-05 (Seguridad):** Validación de entrada en backend con esquemas tipados, contraseñas hasheadas, cookies `HttpOnly`, RBAC en cada endpoint, CORS estricto, datos clínicos confidenciales nunca públicos.
- **RNF-06 (Mantenibilidad y Calidad):** TypeScript estricto, ESLint sin advertencias críticas, cobertura de pruebas unitarias y de integración sobre dominio y concurrencia.
- **RNF-07 (Rendimiento):** Particionado temporal de colecciones crecientes (`YYYY-MM.json`) e índices livianos para mantener respuestas API ágiles en Workers.

---

## 4. Decisiones Pendientes (Registradas)
- **DEC-01:** Moneda única inicial (propuesta por defecto: `ARS`, configurable en `ClinicSettings`).
- **DEC-02:** Catálogo de roles iniciales (`ADMIN`, `VETERINARIAN`, `RECEPTIONIST`).
- **DEC-03:** Alcance de ARCA en v1: interfaz/puerto definido y desacoplado, sin credenciales productivas hasta habilitación explícita.
