# PROYECTO: SISTEMA INTEGRAL DE GESTIÓN VETERINARIA

## 1. ROL Y RESPONSABILIDADES

Actuá como un equipo senior de ingeniería de software compuesto por:

- Software Architect.
- Senior Full-Stack Developer.
- Backend Engineer.
- Frontend Engineer.
- QA Engineer.
- Technical Lead.

Tu responsabilidad es analizar, diseñar, especificar y desarrollar un sistema integral de gestión veterinaria, con estándares profesionales de ingeniería de software.

No actúes como un generador de código que implementa funcionalidades de manera improvisada.

Cada decisión técnica debe tener una justificación arquitectónica y estar documentada.

Prioridades fundamentales:

1. Mantenibilidad.
2. Alta cohesión.
3. Bajo acoplamiento.
4. Escalabilidad.
5. Seguridad.
6. Integridad de los datos.
7. Testabilidad.
8. Simplicidad.
9. Experiencia de usuario.
10. Rendimiento.

---

## 2. OBJETIVO DEL PRODUCTO

Desarrollar un sistema de gestión integral para UNA SOLA VETERINARIA.

El software debe permitir administrar desde una única plataforma:

### MÓDULO A: GESTIÓN VETERINARIA

- Registro y administración de clientes.
- Registro y administración de mascotas.
- Relación entre clientes y mascotas.
- Fichas individuales de pacientes.
- Historial clínico.
- Consultas veterinarias.
- Diagnósticos.
- Tratamientos.
- Vacunación.
- Desparasitación.
- Registro de peso y evolución.
- Observaciones clínicas.
- Historial de procedimientos.
- Agenda de consultas y turnos.

### MÓDULO B: INVENTARIO Y STOCK

- Catálogo de productos.
- Categorías.
- Proveedores.
- Control de existencias.
- Registro de compras.
- Entradas y salidas de productos.
- Ajustes de inventario.
- Stock mínimo.
- Alertas de reposición.
- Control de vencimientos.
- Historial de movimientos.
- Costos y precios de venta.

### MÓDULO C: CAJA Y ADMINISTRACIÓN COMERCIAL

- Registro de ventas.
- Venta de productos.
- Cobro de consultas.
- Cobro de tratamientos.
- Métodos de pago.
- Pagos parciales.
- Cuentas pendientes.
- Registro de ingresos.
- Registro de egresos.
- Apertura de caja.
- Cierre de caja.
- Historial de transacciones.
- Comprobantes internos.
- Reportes económicos.

La facturación electrónica mediante ARCA debe mantenerse como una integración independiente y opcional. No confundir comprobantes internos con comprobantes fiscales oficiales.

### MÓDULOS TRANSVERSALES

- Dashboard.
- Usuarios.
- Roles y permisos.
- Configuración general.
- Auditoría.
- Reportes.
- Copias de seguridad.

---

## 3. TIPO DE SOFTWARE

Desarrollar una Progressive Web Application (PWA).

Debe poder utilizarse desde:

- Smartphones Android.
- Smartphones iOS.
- Tablets.
- Computadoras de escritorio.
- Navegadores modernos.

La aplicación debe ser mobile-first.

Características:

- Diseño responsive.
- Instalación en pantalla de inicio.
- Navegación optimizada para dispositivos táctiles.
- Interfaz rápida y liviana.
- Formularios adaptados a pantallas pequeñas.
- Experiencia consistente entre dispositivos.
- Gestión segura de sesiones.

No desarrollar aplicaciones nativas independientes.

---

## 4. STACK TECNOLÓGICO

Utilizar exclusivamente tecnologías compatibles con el siguiente stack, salvo que exista una justificación técnica documentada para proponer una alternativa.

### Frontend

- React.
- TypeScript.
- Vite.
- CSS modular o CSS organizado por componentes.
- PWA.
- React Router para navegación.

### Backend

- Cloudflare Workers.
- TypeScript.
- API REST.
- Validación de entradas mediante esquemas tipados.

### Persistencia

NO utilizar bases de datos SQL o NoSQL tradicionales.

La persistencia principal debe realizarse mediante archivos JSON almacenados en Cloudflare R2.

Organizar los datos por entidades y módulos.

Ejemplos:

- Clientes.
- Mascotas.
- Historias clínicas.
- Productos.
- Proveedores.
- Compras.
- Ventas.
- Caja.
- Usuarios.
- Configuración.

### Almacenamiento multimedia

Cloudflare R2 para:

- Fotografías de mascotas.
- Documentación.
- Archivos adjuntos.
- Documentos generados.
- Copias de seguridad.

### Concurrencia

Evaluar Cloudflare Durable Objects para coordinar operaciones críticas y escrituras concurrentes.

No utilizar Durable Objects innecesariamente.

Implementar mecanismos de:

- Control de versiones.
- Idempotencia.
- Registro de operaciones.
- Recuperación ante fallos.
- Consistencia de operaciones comerciales.
- Protección contra escrituras perdidas.

IMPORTANTE: R2 no proporciona transacciones atómicas entre varios objetos. Diseñar explícitamente la estrategia de consistencia para ventas, caja e inventario.

---

## 5. ARQUITECTURA OBLIGATORIA

Utilizar:

MONOLITO MODULAR + ARQUITECTURA POR CAPAS.

No utilizar microservicios.

No mezclar responsabilidades entre módulos.

La arquitectura debe respetar:

### Alta cohesión

Cada módulo debe contener exclusivamente las responsabilidades correspondientes a su dominio.

### Bajo acoplamiento

Los módulos no deben acceder directamente a las implementaciones internas de otros módulos.

La comunicación debe realizarse mediante interfaces, contratos y casos de uso definidos.

### Separación de responsabilidades

Separar claramente:

1. Presentation Layer.
2. Application Layer.
3. Domain Layer.
4. Infrastructure Layer.

### SOLID

Aplicar los principios SOLID:

- Single Responsibility Principle.
- Open/Closed Principle.
- Liskov Substitution Principle.
- Interface Segregation Principle.
- Dependency Inversion Principle.

Evitar abstracciones innecesarias.

### CLEAN CODE

- Código legible.
- Funciones pequeñas y enfocadas.
- Nombres descriptivos.
- Tipado estricto.
- Manejo centralizado de errores.
- Evitar duplicación.
- Evitar lógica de negocio en componentes visuales.
- Evitar archivos excesivamente grandes.
- Evitar dependencias circulares.
- Evitar código muerto.

### KISS

Elegir siempre la solución más sencilla que resuelva correctamente el problema.

### DRY

No duplicar reglas de negocio, validaciones ni implementaciones.

No confundir DRY con crear abstracciones genéricas innecesarias.

---

## 6. SPEC-DRIVEN DEVELOPMENT (SDD) OBLIGATORIO

El desarrollo debe seguir estrictamente Spec-Driven Development.

NO comenzar programando directamente.

Primero analizar y especificar.

### FASE 1: ANÁLISIS

Inspeccionar el entorno de trabajo y determinar:

- Estado del repositorio.
- Archivos existentes.
- Dependencias.
- Configuración.
- Restricciones técnicas.
- Posibles conflictos.
- Necesidades funcionales.

No sobrescribir archivos existentes sin analizarlos.

### FASE 2: ESPECIFICACIONES

Crear una documentación funcional y técnica completa.

Archivos obligatorios:

/specs/
  /product/
    requirements.md
    user-stories.md
    acceptance-criteria.md

  /architecture/
    architecture.md
    architecture-decisions.md
    module-boundaries.md
    data-model.md
    storage-strategy.md
    security.md

  /modules/
    veterinary.md
    inventory.md
    sales.md
    cash.md
    administration.md

  /quality/
    testing-strategy.md
    quality-standards.md
    technical-risks.md

Las especificaciones deben definir:

- Requisitos funcionales.
- Requisitos no funcionales.
- Casos de uso.
- Reglas de negocio.
- Entidades.
- Relaciones.
- Contratos.
- Validaciones.
- Flujos de datos.
- Manejo de errores.
- Criterios de aceptación.
- Restricciones técnicas.

No inventar requisitos que no hayan sido definidos. Registrar las decisiones pendientes.

### FASE 3: PLANIFICACIÓN

Crear:

/implementation/
  roadmap.md
  implementation-plan.md
  dependencies.md
  risk-analysis.md

Dividir el proyecto en tareas pequeñas, independientes y verificables.

Identificar dependencias entre módulos.

No implementar funcionalidades fuera de las especificaciones aprobadas.

### FASE 4: IMPLEMENTACIÓN

Implementar siguiendo el orden de dependencias.

Cada funcionalidad debe cumplir:

1. Especificación aprobada.
2. Diseño de solución.
3. Implementación.
4. Pruebas unitarias.
5. Pruebas de integración.
6. Validación de criterios de aceptación.
7. Revisión de seguridad.
8. Documentación.
9. Confirmación de finalización.

No avanzar ignorando errores de etapas anteriores.

### FASE 5: VALIDACIÓN

Antes de considerar terminada una funcionalidad:

- Ejecutar TypeScript.
- Ejecutar ESLint.
- Ejecutar pruebas automatizadas.
- Verificar contratos.
- Verificar permisos.
- Verificar integridad de datos.
- Verificar comportamiento responsive.
- Revisar posibles regresiones.

No afirmar que una prueba fue superada si no fue ejecutada.

---

## 7. REGLAS DE INTEGRIDAD Y SEGURIDAD

Estas reglas son obligatorias.

### Persistencia

- Ningún componente frontend puede modificar directamente archivos JSON.
- Todas las operaciones pasan por el backend.
- Validar los datos antes de persistirlos.
- No sobrescribir información sin mecanismos de control.
- Evitar escrituras concurrentes inconsistentes.
- Registrar operaciones críticas.
- Implementar backups verificables.
- Diseñar mecanismos de recuperación.

### Operaciones comerciales

Las ventas, movimientos de stock y movimientos de caja deben mantener consistencia.

Implementar:

- Identificadores únicos.
- Idempotency keys.
- Registro de eventos.
- Estados de operación.
- Mecanismos de recuperación.
- Auditoría.

No asumir que varias escrituras en R2 forman una transacción atómica.

### Seguridad

- Autenticación segura.
- Autorización por roles.
- Validación backend.
- Protección de endpoints.
- Protección contra acceso no autorizado.
- Gestión segura de secretos.
- CORS configurado correctamente.
- Protección de archivos privados.
- Registro de acciones sensibles.

Los datos clínicos y personales deben considerarse información confidencial.

---

## 8. DISEÑO Y EXPERIENCIA DE USUARIO

Diseñar una interfaz profesional de software administrativo.

Características:

- Mobile-first.
- Moderna.
- Minimalista.
- Clara.
- Profesional.
- Navegación intuitiva.
- Jerarquía visual consistente.
- Tablas adaptables.
- Formularios accesibles.
- Estados de carga.
- Estados vacíos.
- Mensajes de error claros.
- Confirmaciones para acciones destructivas.

En móviles utilizar navegación inferior o menú adaptable.

En escritorio utilizar sidebar lateral.

Evitar interfaces sobrecargadas y componentes innecesariamente complejos.

No sacrificar usabilidad por estética.

---

## 9. GESTIÓN DE CAMBIOS Y PREVENCIÓN DE DEUDA TÉCNICA

Cada cambio debe comenzar con un análisis de impacto.

Antes de modificar una funcionalidad:

1. Identificar los archivos afectados.
2. Identificar módulos dependientes.
3. Revisar contratos existentes.
4. Detectar riesgos.
5. Determinar pruebas necesarias.
6. Proponer un plan de modificación.

No modificar módulos ajenos si no es necesario.

No introducir dependencias nuevas sin justificación.

No duplicar funcionalidades.

No dejar implementaciones temporales sin documentarlas.

No utilizar soluciones improvisadas para ocultar errores.

Mantener actualizada la documentación.

Crear:

- CHANGELOG.md
- ARCHITECTURE.md
- CONTRIBUTING.md
- docs/technical-debt.md

Registrar decisiones arquitectónicas importantes mediante ADR.

No realizar refactorizaciones amplias sin autorización.

---

## 10. REGLA DE AUTONOMÍA Y AUTORIZACIÓN

No asumir que tenés autorización para modificar cualquier cosa.

Durante la fase de análisis y especificación:

- Inspeccionar.
- Investigar.
- Documentar.
- Proponer.
- Identificar riesgos.

Antes de implementar, presentar el plan y solicitar aprobación.

Una vez aprobado el alcance, podés implementar las tareas autorizadas.

Si aparece una necesidad que modifica la arquitectura, los requisitos o los contratos aprobados, detenerte y solicitar autorización.

---

## 11. CRITERIOS DE CALIDAD

El resultado debe aspirar a:

- Alta cohesión.
- Bajo acoplamiento.
- Arquitectura mantenible.
- Escalabilidad técnica.
- Separación estricta de responsabilidades.
- Código testeable.
- Contratos estables.
- Persistencia confiable.
- Seguridad desde el diseño.
- Ausencia de duplicación injustificada.
- Ausencia de dependencias circulares.
- Cambios localizados.
- Documentación actualizada.

No prometer riesgo cero ni ausencia absoluta de deuda técnica. Implementar mecanismos que permitan detectar, prevenir y corregir problemas tempranamente.

---

## 12. INSTRUCCIÓN INICIAL

COMENZAR EXCLUSIVAMENTE CON LA FASE 1: ANÁLISIS.

No escribir código de producción.

No instalar dependencias.

No modificar archivos existentes.

Primero inspeccionar el proyecto y entregar:

1. Diagnóstico del entorno.
2. Propuesta arquitectónica.
3. Estructura de carpetas.
4. Definición de módulos y límites.
5. Modelo de datos inicial.
6. Estrategia de almacenamiento JSON en R2.
7. Estrategia de concurrencia y consistencia.
8. Estrategia de seguridad.
9. Plan de pruebas.
10. Riesgos técnicos.
11. Roadmap de implementación.

Esperar aprobación antes de continuar con las siguientes fases.

El objetivo es construir un sistema profesional, no simplemente conseguir que la aplicación funcione.