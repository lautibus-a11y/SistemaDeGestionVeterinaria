# Registro de Deuda Técnica

| ID | Descripción | Módulo | Severidad | Plan de Resolución |
| :--- | :--- | :--- | :--- | :--- |
| **TD-01** | `DurableObjectCoordinatorAdapter` en `apps/api/src/index.ts` usa un barrier fetch hacia `CommerceCoordinatorDO` mientras la lógica R2 corre en el Worker; migrar la ejecución completa de `runWithWal` a RPC directo dentro del DO en producción de alta concurrencia. | `apps/api` | Media | Exponer métodos RPC tipados en `CommerceCoordinatorDO` con acceso directo a `this.env.VET_BUCKET`. |
| **TD-02** | Agregar pruebas de componentes UI con `@testing-library/react` en `apps/web` para formularios de venta y login. | `apps/web` | Baja | Incorporar suite de pruebas frontend en el siguiente incremento. |
| **TD-03** | Implementar adaptador concreto de `FiscalIntegrationPort` para ARCA cuando la clínica disponga de certificados y punto de venta fiscal. | `sales` | Baja | Implementar `ArcaFiscalAdapter` detrás de `FiscalIntegrationPort`. |
