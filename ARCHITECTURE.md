# Arquitectura — Sistema Integral de Gestión Veterinaria

Este proyecto implementa un **Monolito Modular con Arquitectura por Capas** sobre Cloudflare Workers (API REST), Cloudflare R2 (persistencia JSON y multimedia privada), Cloudflare Durable Objects (`CommerceCoordinatorDO`) y React + TypeScript + Vite (PWA Mobile-First).

Para el detalle completo de decisiones arquitectónicas, límites de módulos, modelo de datos y estrategia de almacenamiento/concurrencia, ver:
- [specs/architecture/architecture.md](specs/architecture/architecture.md)
- [specs/architecture/architecture-decisions.md](specs/architecture/architecture-decisions.md)
- [specs/architecture/module-boundaries.md](specs/architecture/module-boundaries.md)
- [specs/architecture/storage-strategy.md](specs/architecture/storage-strategy.md)
- [specs/architecture/security.md](specs/architecture/security.md)
