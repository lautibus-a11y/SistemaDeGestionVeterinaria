# Arquitectura del Sistema

## 1. Estilo Arquitectónico
**Monolito Modular + Arquitectura por Capas** sobre Cloudflare Workers (backend) y React PWA (frontend).

- **Por qué Monolito Modular:** Se trata de una única clínica veterinaria con un equipo acotado; evita la latencia de red, duplicación de despliegues y complejidad operativa de microservicios, manteniendo aislamiento estricto por dominio.
- **Por qué Arquitectura por Capas:** Separa reglas de negocio puras (`Domain`) de detalles de Cloudflare R2, Durable Objects o HTTP (`Infrastructure` / `Presentation`).

## 2. Diagrama Lógico de Capas y Flujo

```text
[ PWA React (Mobile-First) ]
            │ HTTPS REST (JSON + Cookies HttpOnly)
            ▼
[ Cloudflare Worker - Presentation Layer ]
  - Router, CORS, Rate/Body guards, Auth & RBAC Middleware, Zod Validation
            │
            ▼
[ Application Layer (Use Cases) ]
  - Orquestación, Idempotencia, DTO Mapping, Llamadas a Puertos
            │
     ┌──────┴──────────────────────────┐
     ▼                                 ▼
[ Domain Layer ]              [ CommerceCoordinatorDO (Durable Object) ]
  - Entidades, Invariantes      - Serialización de operaciones críticas
  - Puertos (Interfaces)        - WAL / Saga multi-objeto (Venta+Stock+Caja)
     │                                 │
     └──────┬──────────────────────────┘
            ▼
[ Infrastructure Layer ]
  - Repositorios JSON sobre Cloudflare R2 (ETag / If-Match)
  - Almacenamiento multimedia privado R2
  - Web Crypto (PBKDF2 / JWT / SHA-256)
  - Puerto opcional ARCA (FiscalIntegrationPort)
```

## 3. Reglas de Dependencia entre Capas
1. `Presentation` → depende de `Application` y `Shared`.
2. `Application` → depende de `Domain` y contratos públicos de otros módulos.
3. `Domain` → **cero dependencias externas** (ni HTTP, ni R2, ni Workers types).
4. `Infrastructure` → implementa interfaces definidas en `Domain` / `Application`.

## 4. Diseño Frontend (PWA)
- **Layout adaptable:**
  - `< 768px`: Barra superior compacta + navegación inferior fija (*bottom navigation*) con acceso directo a módulos principales y menú "Más".
  - `>= 768px`: Sidebar lateral persistente + área de trabajo amplia con tablas adaptables.
- **Gestión de estado:** Estado de servidor mediante capa de servicios tipada con manejo uniforme de errores, estados de carga (*skeletons/spinners*) y estados vacíos accionables.
- **Estrategia PWA:** `manifest.webmanifest` + Service Worker para caché de *App Shell* y activos estáticos; aviso explícito ante pérdida de conexión en operaciones críticas de escritura.
