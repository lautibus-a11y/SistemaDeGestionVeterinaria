# Estándares de Calidad y Código

## 1. Principios de Ingeniería
- **TypeScript estricto:** `strict: true`, `noUncheckedIndexedAccess: true`, prohibido `any` injustificado.
- **Clean Code:** Funciones pequeñas y enfocadas, *early returns*, manejo centralizado de errores (`AppError` tipado por código de dominio), cero lógica de negocio en componentes React.
- **SOLID / DRY / KISS:** Reutilizar helpers compartidos en `packages/shared` y `apps/api/src/shared/` sin crear abstracciones prematuras.
- **Límites de archivo:** Evitar archivos monolíticos; dividir por responsabilidad cuando un archivo supere ~250–300 líneas.

## 2. Convenciones de API y Errores
Todas las respuestas de error siguen un formato uniforme:
```json
{
  "error": {
    "code": "INSUFFICIENT_STOCK",
    "message": "Stock insuficiente para el producto X.",
    "details": { "productId": "...", "available": 2, "requested": 5 }
  }
}
```

## 3. Estándares de UI / UX (Mobile-First)
- Diseño limpio, minimalista, alto contraste y tipografía legible.
- Estados obligatorios en toda vista: `loading`, `empty`, `error` (con acción de reintento) y `success`.
- Confirmación explícita para acciones destructivas o irreversibles (anular venta, cerrar caja, restaurar backup, desactivar registros).
- Navegación táctil con áreas de toque mínimas de `44x44px`.
