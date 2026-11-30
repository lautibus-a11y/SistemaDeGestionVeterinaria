# Bitácora de Cambios Seguros

## Cambio 2026-11-30 (12): Turno opcional en Nuevo Cliente y UX de Calendario con disponibilidad de días y horarios (✕)

### Alcance e Impacto
- `apps/web/src/components/CalendarGrid.tsx`: Indicadores visuales de días disponibles (verde), días con turnos agendados y días no disponibles/cerrados/completos con cruz (`✕`), más leyenda explicativa.
- `apps/web/src/modules/veterinary/VeterinaryPage.tsx`:
  - En el flujo unificado **Nuevo Cliente**, el turno es ahora opcional mediante la casilla `Agendar un turno ahora (opcional)` (por defecto desactivada al abrir desde `+ Nuevo Cliente`).
  - En la pestaña **Calendario** y en la modal **Agendar Turno**, panel interactivo de horarios (`09:00` a `19:00` cada 30 min) mostrando horarios disponibles en verde (clickeables para agendar) y horarios ocupados o en días cerrados con cruz (`✕`).
  - Normalización a fecha y hora local (`toLocalDateKey` / `toLocalTimeKey`) para coincidencia exacta entre turnos guardados y grilla de horarios.

### Análisis de riesgos y mitigaciones

| Riesgo identificado | Probabilidad | Impacto | Nivel | Mitigación |
|---|---:|---:|---|---|
| Desfase horario UTC vs local al comparar turnos | 2 | 4 | 8 - Moderado | Conversión explícita con `toLocalDateKey` y `toLocalTimeKey` |
| Días en otro mes al cambiar fecha en modal | 1 | 3 | 3 - Bajo | Carga automática de turnos del mes seleccionado al cambiar `<input type="date">` |

**Riesgo residual:** Muy bajo.
**Plan de recuperación:** Revertir el commit vía Git; sin cambios en backend ni en datos persistidos en R2.

---

## Cambio 2026-11-30 (11): Nuevo Cliente en barra principal, botón Cobrarle sobre Historia Clínica y gestión integral desde Ver Historia

### Alcance e Impacto
- `apps/web/src/modules/sales/PersistentSalePanel.tsx`: `zIndex: 1200` explícito en la modal de **Registrar Venta** y **Boleta generada** para que siempre se muestren por encima de otras modales abiertas (como **Ver Historia**).
- `apps/web/src/modules/veterinary/VeterinaryPage.tsx`:
  - Botón **+ Nuevo Cliente** en la barra superior de Clínica y Calendario abriendo directamente el flujo unificado (Cliente + Paciente + Turno).
  - Botón renombrado a **Cobrarle** dentro de **Ver Historia**, abriendo la modal de venta pre-cargada por encima de la ficha.
  - Botón **Agendar Turno** dentro de **Ver Historia** con cliente y paciente preseleccionados para programar próximas fechas.
  - Visualización y edición completa del historial de consultas (`anamnesis` / descripción de qué ocurrió, diagnóstico y observaciones).

### Análisis de riesgos y mitigaciones

| Riesgo identificado | Probabilidad | Impacto | Nivel | Mitigación |
|---|---:|---:|---|---|
| Superposición de modal de ventas con modal de Historia Clínica | 2 | 3 | 6 - Moderado | `zIndex: 1200` aplicado en `PersistentSalePanel` |
| Pérdida de compatibilidad con consultas antiguas sin `anamnesis`/`observations` | 1 | 2 | 2 - Bajo | Campos opcionales renderizados condicionalmente |

**Riesgo residual:** Muy bajo.
**Plan de recuperación:** Revertir el commit vía Git; sin cambios en backend ni en datos persistidos en R2.

---

## Cambio 2026-11-30 (10): Mejoras UX en Pacientes, Turnos y Ficha Clínica

### Alcance e Impacto
- `apps/web/src/components/ui.tsx`: Prop opcional `maxWidth` en `Modal` para soportar vistas amplias como la historia clínica.
- `apps/web/src/modules/veterinary/VeterinaryPage.tsx`:
  - Selector de unidad de edad (`Meses` / `Años`) en alta y edición de mascotas y en alta unificada desde turnos, manteniendo `estimatedAgeMonths` intacto en API.
  - Selectores de archivo personalizados en español (`Seleccionar fotografía` / `Seleccionar archivo`) reemplazando el texto nativo en inglés del navegador.
  - Flujo unificado `+ Nuevo cliente` dentro de `Agendar Turno` para crear Cliente, Paciente (con foto opcional) y Turno en una sola operación.
  - `Ver Historia` en Pacientes ahora se abre dentro de un `<Modal maxWidth={840}>` en lugar de renderizarse debajo de la tabla.

### Análisis de riesgos y mitigaciones

| Riesgo identificado | Probabilidad | Impacto | Nivel | Mitigación |
|---|---:|---:|---|---|
| Fallo parcial en flujo unificado Cliente + Paciente + Turno | 2 | 3 | 6 - Moderado | Cada paso actualiza el estado local al completarse y el error se muestra claramente sin perder los datos del formulario |
| Conversión imprecisa entre años y meses al editar mascota | 1 | 2 | 2 - Bajo | Conversión con `Math.round(val * 12)` y detección automática de múltiplos exactos de 12 al editar |
| Superposición de modales al abrir sub-formularios desde Historia Clínica | 1 | 3 | 3 - Bajo | Los sub-modales clínicos se renderizan después del modal de Historia Clínica para mantener el orden de apilamiento |

**Riesgo residual:** Muy bajo.
**Plan de recuperación:** Revertir el commit vía Git; sin cambios en backend ni en datos persistidos en R2.

---

## Cambio 2026-11-29 (9): Panel persistente de ventas, optimización R2, consulta automática y soft delete

### Alcance e Impacto
- `apps/api/src/shared/wal.ts`, `r2-veterinary.repository.ts`, `sales.service.ts`, `inventory.service.ts`: Paralelización de lecturas y escrituras independientes en R2 (`Promise.all`) y reducción de round-trips intermedios en WAL, disminuyendo la latencia en creación/venta.
- `apps/api/src/modules/veterinary/`: Registro automático e idempotente de `Consultation` al confirmar llegada del turno (`appointmentId`), edición/completado de consulta (`PATCH /pets/:id/consultations/:consultationId`), y eliminación lógica segura (`DELETE /clients/:id`, `DELETE /pets/:id`) validando dependencias.
- `apps/api/src/modules/inventory/`: Eliminación lógica segura (`DELETE /categories/:id`, `DELETE /products/:id`) validando productos asociados o stock > 0.
- `apps/api/src/modules/sales/`: Asociación opcional de `petId` y `petName` en `Sale` e `InternalReceipt`.
- `apps/web/src/shared/sales-draft-context.tsx` y `PersistentSalePanel.tsx`: Panel persistente de ventas (minimizable/restaurable entre rutas) con buscador dinámico de clientes y selector de paciente.
- `apps/web/src/modules/veterinary/VeterinaryPage.tsx`: Iconos SVG (`IconUser`, `IconDog`, `IconCalendar`) sin contadores en pestañas, botones de eliminación segura y completado de consultas.

### Análisis de riesgos y mitigaciones

| Riesgo identificado | Probabilidad | Impacto | Nivel | Mitigación |
|---|---:|---:|---|---|
| Eliminación de cliente/categoría/producto con dependencias activas | 2 | 5 | 10 - Alto | Validación explícita en backend (`409 Conflict`) + confirmación en UI + soft delete |
| Consultas duplicadas al confirmar turno | 2 | 4 | 8 - Moderado | Verificación idempotente por `appointmentId` antes de insertar |
| Pérdida de estado de venta al navegar | 2 | 3 | 6 - Moderado | Estado elevado a `SalesDraftProvider` en raíz de la App |

**Riesgo residual:** Bajo.
**Plan de recuperación:** Revertir el commit vía Git; los datos históricos en R2 son 100% compatibles.

---

## Cambio 2026-11-29 (8): Calendario, ficha extendida de pacientes, categorías navegables y POS multi-concepto

### Alcance e Impacto
- `apps/api/src/modules/veterinary/`: `PetIndexEntry` ampliado con `breed`, `estimatedAgeMonths`, `lastWeightKg`, `photoKey`; endpoints `POST/GET /pets/:id/photo` en R2 privado; `weightKg` opcional en alta/edición de mascota.
- `apps/api/src/modules/sales/application/sales.service.ts`: Validación obligatoria de `referenceId` en ítems `PRODUCT` y consolidación de cantidades por `productId` para garantizar descuento exacto de inventario.
- `apps/web/src/components/{PetAvatar,CalendarGrid}.tsx` y `VeterinaryPage.tsx`: Renombrado Agenda → **Calendario** con navegación mensual, buscador dinámico de clientes + selector de paciente al agendar, estados limitados a Confirmado/Cancelado y visualización completa de cliente/paciente.
- `apps/web/src/modules/inventory/InventoryPage.tsx`: Categorías clicables con vista filtrada de productos y columna Categoría en Catálogo.
- `apps/web/src/modules/sales/SalesPage.tsx`: Modal multi-concepto (servicios + productos), cálculo automático de subtotales/total, validación de stock disponible y descuento inmediato.

### Análisis de riesgos y mitigaciones

| Riesgo identificado | Probabilidad | Impacto | Nivel | Mitigación |
|---|---:|---:|---|---|
| Productos sin `referenceId` saltando descuento de stock | 2 | 5 | 10 - Alto | Validación estricta en `SalesService.createSale` (`400 Bad Request`) y en UI |
| Incompatibilidad con `pets-index.json` existente | 1 | 4 | 4 - Bajo | Nuevos campos en `PetIndexEntry` son opcionales |
| Fuga de memoria por `URL.createObjectURL` en fotos | 2 | 2 | 4 - Bajo | Limpieza en `useEffect` (`URL.revokeObjectURL`) dentro de `PetAvatar` |

**Riesgo residual:** Bajo.
**Plan de recuperación:** Revertir el commit vía Git; los datos históricos en R2 son 100% compatibles.

---

## Cambio 2026-11-28 (7): Traducción completa de estados y etiquetas de UI al español

### Alcance e Impacto
- `apps/web/src/shared/labels.ts`: Diccionarios centralizados de traducción al español para estados de turnos, estados de ventas, métodos de pago, movimientos de caja/stock, origen de peso y roles.
- `apps/web/src/modules/{dashboard,veterinary,inventory,sales,cash,admin}` y `Layout.tsx`: Renderizado en español preservando los valores canónicos de la API.

### Análisis de riesgos y mitigaciones

| Riesgo identificado | Probabilidad | Impacto | Nivel | Mitigación |
|---|---:|---:|---|---|
| Alterar valores enviados al backend | 1 | 4 | 4 - Bajo | Traducción aplicada únicamente en capa de presentación (`labelOf(...)`) sin tocar `value` de selects ni payloads |

**Riesgo residual:** Muy bajo.
**Plan de recuperación:** Revertir `labels.ts` y las referencias en las vistas desde Git.

---

## Cambio 2026-11-28 (6): Stock Inicial al crear producto y acceso rápido `+ Stock`

### Alcance e Impacto
- `apps/api/src/modules/inventory/presentation/inventory.routes.ts` y `inventory.service.ts`: Campo opcional `initialStock` al crear un producto, inicializando `stock-state.json` y registrando el `StockMovement` tipo `IN`.
- `apps/web/src/modules/inventory/InventoryPage.tsx`: Campo **Stock Inicial** en "Nuevo Producto", etiqueta aclaratoria **Stock Mínimo (alerta)** y botón rápido `+ Stock` por producto.

### Análisis de riesgos y mitigaciones

| Riesgo identificado | Probabilidad | Impacto | Nivel | Mitigación |
|---|---:|---:|---|---|
| Incompatibilidad con clientes/tests que no envían `initialStock` | 1 | 3 | 3 - Bajo | `initialStock` es opcional y por defecto `0` |
| Stock inicial sin trazabilidad en historial | 1 | 4 | 4 - Bajo | Registro automático de `StockMovement` tipo `IN` |

**Riesgo residual:** Muy bajo.
**Plan de recuperación:** Revertir los archivos modificados desde Git.

---

## Cambio 2026-11-28 (5): SKU opcional en API y removido de la UI de Inventario

### Alcance e Impacto
- `apps/api/src/modules/inventory/presentation/inventory.routes.ts`: `productSchema.sku` pasa a ser opcional.
- `apps/api/src/modules/inventory/application/inventory.service.ts`: `createProduct` genera automáticamente un código interno (`PRD-...`) cuando no se envía `sku`, preservando compatibilidad con datos históricos y pruebas existentes.
- `apps/web/src/modules/inventory/InventoryPage.tsx`: Se quitó el campo `SKU` del modal de producto y la columna `SKU` de la tabla de catálogo.

### Análisis de riesgos y mitigaciones

| Riesgo identificado | Probabilidad | Impacto | Nivel | Mitigación |
|---|---:|---:|---|---|
| Incompatibilidad con productos existentes o pruebas (`VAC-01`, `ALI-01`) | 1 | 4 | 4 - Bajo | `sku` se mantiene en `Product` y es opcional en la API con autogeneración interna |
| Regresión de tipos o variables sin uso en UI | 1 | 3 | 3 - Bajo | Limpieza de estado `sku` y verificación con `typecheck`, `lint`, `test` y `build` |

**Riesgo residual:** Muy bajo.
**Plan de recuperación:** Revertir los 3 archivos modificados desde Git.

---

## Cambio 2026-11-28 (4): Simplificación de pestaña Inventario y Stock

### Alcance e Impacto
- `apps/web/src/modules/inventory/InventoryPage.tsx`: Se quitaron las pestañas, botones y modales de **Compras** y **Proveedores**, manteniendo **Catálogo**, **Categorías** y **Movimientos**. Sin cambios en el backend (`apps/api`) ni en los datos persistidos en R2.

### Análisis de riesgos y mitigaciones

| Riesgo identificado | Probabilidad | Impacto | Nivel | Mitigación |
|---|---:|---:|---|---|
| Variables/estados sin uso al remover secciones | 2 | 2 | 4 - Bajo | Limpieza de estados/handlers no utilizados y verificación con `tsc` y `eslint` |
| Pérdida de compatibilidad con backend | 1 | 1 | 1 - Bajo | Contratos y endpoints de inventario intactos |

**Riesgo residual:** Muy bajo.
**Plan de recuperación:** Restaurar `InventoryPage.tsx` desde Git si se requiere volver a habilitar Compras y Proveedores en la UI.

---

## Cambio 2026-11-28 (3): Deshabilitación temporal de login para pruebas locales (`DISABLE_AUTH`)

### Alcance e Impacto
- `apps/api/wrangler.toml`: Variable `DISABLE_AUTH = "true"` en `[vars]`.
- `apps/api/src/shared/env.ts` y `apps/api/src/app.ts`: Cuando `DISABLE_AUTH === "true"` y no hay token Bearer, se asigna el contexto `local-admin`.
- `apps/api/src/modules/administration/presentation/admin.routes.ts`: `/api/auth/status` informa `authDisabled`.
- `apps/web/src/shared/auth-context.tsx`: Si `authDisabled === true`, omite la pantalla de login.

### Análisis de riesgos y mitigaciones

| Riesgo identificado | Probabilidad | Impacto | Nivel | Mitigación |
|---|---:|---:|---|---|
| Despliegue accidental a producción sin autenticación | 3 | 5 | 15 - Alto | Aislado tras `DISABLE_AUTH = "true"` en `wrangler.toml`; debe cambiarse a `"false"` o eliminarse antes de producción |
| Regresión de pruebas de seguridad existentes | 1 | 4 | 4 - Bajo | Los tests de integración no activan `DISABLE_AUTH` y siguen validando `401 Unauthorized` y JWT |

**Riesgo residual:** Alto si se publica en internet con `DISABLE_AUTH = "true"`. Solo apto para `localhost`.
**Plan de recuperación:** Cambiar `DISABLE_AUTH = "false"` o eliminar esa línea en `apps/api/wrangler.toml`.

---

## Cambio 2026-11-28 (2): Completitud de lógica de negocio en la SPA (`apps/web`)

### Alcance e Impacto
- `apps/web/src/shared/api-client.ts`: Helper `apiFetchBlob` para descarga autenticada de adjuntos clínicos privados desde R2.
- `apps/web/src/modules/veterinary/VeterinaryPage.tsx`: Edición de clientes/mascotas, ficha clínica completa (consultas, tratamientos, vacunas, desparasitaciones, peso, procedimientos, adjuntos) y cambio de estado de turnos.
- `apps/web/src/modules/inventory/InventoryPage.tsx`: Edición de productos, alta de proveedores, registro de compras con lotes/vencimientos e historial de movimientos.
- `apps/web/src/modules/sales/SalesPage.tsx`: Carrito multi-ítem, pagos parciales/combinados, cobro de cuentas pendientes, anulación con motivo y boleta descargable.
- `apps/web/src/modules/cash/CashPage.tsx`: Historial de cierres de caja y reporte económico mensual.
- `apps/web/src/modules/admin/AdminPage.tsx`: Activación/desactivación de usuarios, visor de roles, configuración general de la clínica y visor de auditoría.

### Análisis de riesgos y mitigaciones

| Riesgo identificado | Probabilidad | Impacto | Nivel | Mitigación |
|---|---:|---:|---|---|
| Desincronización de tipos entre respuestas API y vistas SPA | 2 | 3 | 6 - Moderado | Validación estricta `tsc --noEmit` en todo el monorepo |
| Errores en formularios dentro de modales sin feedback visible | 2 | 2 | 4 - Bajo | Bloque `.alert-error` renderizado dentro de cada modal |
| Exposición de archivos clínicos privados sin autorización | 1 | 5 | 5 - Moderado | Descarga mediante `fetch` con cabecera `Authorization: Bearer` vía `apiFetchBlob` |
| Regresión en build o pruebas existentes | 1 | 3 | 3 - Bajo | Ejecución de `typecheck`, `lint`, `test` y `build` |

**Riesgo residual:** Bajo.
**Plan de recuperación:** Revertir archivos en `apps/web/src/` vía Git sin afectar datos persistidos en R2.
**Limitaciones del análisis:** Verificado mediante compilación, linter y pruebas de integración del backend; la interacción completa en navegador se valida en ejecución local (`npm run dev:api` + `npm run dev:web`).

---

## Cambio 2026-11-28 (1): Orden de tabs en Clínica y visualización/descarga de boleta en Ventas

### Alcance e Impacto
- `apps/web/src/modules/veterinary/VeterinaryPage.tsx`: Reordenamiento de tabs (`Clientes`, `Pacientes`, `Agenda`) y tab inicial `clients`. Sin impacto en API ni persistencia.
- `apps/web/src/modules/sales/SalesPage.tsx`: Visualización completa de `InternalReceipt`, descarga local en HTML (`Blob`) e impresión/PDF (`window.print()`). Sin cambios en contratos backend ni almacenamiento R2.
