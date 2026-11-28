# Decisiones Arquitectónicas (ADR)

## ADR-001: Monolito Modular sobre Cloudflare Workers
- **Estado:** Propuesto (Fase 2).
- **Contexto:** Sistema integral para una sola veterinaria con 4 dominios principales y transversales.
- **Decisión:** Implementar un único Worker modular organizado por dominios (`veterinary`, `inventory`, `sales`, `cash`, `administration`) y una única PWA.
- **Consecuencias:** Despliegue atómico, tipado compartido (`packages/shared`), cero latencia inter-servicios. Requiere disciplina estricta de límites de módulo.

## ADR-002: Persistencia exclusivamente en archivos JSON sobre Cloudflare R2
- **Estado:** Obligatorio por especificación del proyecto.
- **Contexto:** Prohibición de bases SQL/NoSQL tradicionales.
- **Decisión:** Almacenar entidades en archivos JSON particionados por módulo y período (`YYYY-MM.json`), complementados con archivos de índice livianos y control optimista por `ETag` (`If-Match`).
- **Consecuencias:** Costo mínimo y portabilidad total de datos en JSON; exige evitar archivos monolíticos gigantes y diseñar consistencia explícita.

## ADR-003: Durable Object único (`CommerceCoordinatorDO`) + WAL para operaciones comerciales
- **Estado:** Propuesto (Fase 2).
- **Contexto:** R2 no ofrece transacciones atómicas entre `stock-state.json`, `sales/YYYY-MM.json` y `cash/current-session.json`.
- **Decisión:** Enrutar las mutaciones críticas de inventario, ventas y caja a través de una única instancia de `CommerceCoordinatorDO` que serializa la ejecución, valida `Idempotency-Key` y registra un Write-Ahead Log (`wal/{opId}.json`) con compensación automática ante fallos parciales.
- **Consecuencias:** Elimina condiciones de carrera en stock y arqueo de caja para la clínica. No se usan Durable Objects en lecturas ni en módulos de baja contención (ej. fichas clínicas, donde basta `ETag`).

## ADR-004: Separación de Comprobantes Internos y Puerto Opcional ARCA
- **Estado:** Propuesto (Fase 2).
- **Contexto:** La facturación electrónica ARCA es opcional e independiente.
- **Decisión:** Todas las ventas generan un `InternalReceipt` propio. La emisión fiscal se abstrae tras `FiscalIntegrationPort` (`NoopFiscalAdapter` por defecto).
- **Consecuencias:** El sistema opera al 100% sin depender de servicios externos de AFIP/ARCA y permite enchufar la integración fiscal en el futuro sin tocar la lógica de ventas.

## ADR-005: Autenticación con JWT corto + Refresh Token en Cookie `HttpOnly`
- **Estado:** Propuesto (Fase 2).
- **Contexto:** PWA utilizada en móviles y escritorio con datos clínicos confidenciales.
- **Decisión:** Emitir Access Token de vida corta y Refresh Token rotativo en cookie `HttpOnly`, `Secure`, `SameSite=Lax`, con hash de contraseñas PBKDF2-SHA256 vía Web Crypto API.
- **Consecuencias:** Mitiga robo de sesión por XSS y permite revocación de sesiones desde el backend.
