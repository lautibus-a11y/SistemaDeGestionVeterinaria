# Mapa de Dependencias de Implementación

## 1. Dependencias entre Módulos (Orden de Construcción)
```text
[T0: Kernel Shared + R2Store + CommerceCoordinatorDO + PWA Shell]
       │
       ▼
[T1: Administration (Auth, RBAC, Settings, Audit)]
       │
       ├──────────────────────────┬──────────────────────────┐
       ▼                          ▼                          ▼
[T2: Veterinary]           [T3: Inventory]             [T4.1: Cash]
       │                          │                          │
       └──────────────────────────┴──────────────────────────┘
                                  │
                                  ▼
                   [T4.2: Sales (integra A + B + C)]
                                  │
                                  ▼
             [T5: Dashboard, Reportes, Backups y Cierre]
```

## 2. Dependencias de Paquetes (Propuestas para Fase 4)
- **Raíz (dev):** `typescript`, `eslint`, `vitest`, `@types/node`
- **`apps/api`:** `hono`, `zod` (runtime); `wrangler`, `@cloudflare/workers-types` (dev)
- **`apps/web`:** `react`, `react-dom`, `react-router-dom` (runtime); `vite`, `@vitejs/plugin-react`, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom` (dev)
- **`packages/shared`:** `zod` (para compartir esquemas de validación entre frontend y backend sin duplicación).

*Nota:* No se instalarán dependencias hasta que el usuario apruebe el inicio de la Fase 4.
