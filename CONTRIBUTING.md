# Guía de Contribución

1. Seguir estrictamente **Spec-Driven Development**: toda nueva funcionalidad debe actualizar o referenciar `/specs/` antes de modificar código.
2. Respetar los límites de módulos definidos en `specs/architecture/module-boundaries.md` (prohibido acoplar `domain/` o `infrastructure/` entre módulos).
3. Antes de abrir PR o dar por terminada una tarea, ejecutar y verificar sin errores:
   - `npm run typecheck`
   - `npm run lint`
   - `npm run test`
   - `npm run build`
