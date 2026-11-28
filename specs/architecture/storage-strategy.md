# Estrategia de Almacenamiento JSON en Cloudflare R2

## 1. Organización de Claves (Key Layout)
Todas las entidades se almacenan en un bucket privado R2 bajo dos prefijos raíz: `data/` (JSON estructurado) y `media/` (binarios privados), más `backups/`.

```text
data/
├── admin/
│   ├── users.json
│   ├── roles.json
│   ├── settings.json
│   ├── sessions/{sessionId}.json          # Refresh tokens activos
│   └── audit/{YYYY-MM}.json
├── veterinary/
│   ├── indexes/clients-index.json         # [{ id, fullName, phone, isActive }]
│   ├── indexes/pets-index.json            # [{ id, name, species, clientIds, isActive }]
│   ├── clients/{clientId}.json
│   ├── pets/{petId}.json                  # Ficha + vacunas + desparasitaciones + pesos
│   ├── clinical/{petId}/{YYYY}.json       # Consultas + tratamientos + procedimientos
│   └── appointments/{YYYY-MM}.json
├── inventory/
│   ├── catalog.json                       # Categorías + proveedores + productos
│   ├── stock-state.json                   # Existencias y lotes actuales
│   ├── purchases/{YYYY-MM}.json
│   └── movements/{YYYY-MM}.json
├── sales/
│   ├── counters.json                      # Numerador correlativo interno
│   ├── receivables.json                   # Saldos pendientes por cliente
│   ├── sales/{YYYY-MM}.json
│   └── receipts/{saleId}.json
├── cash/
│   ├── current-session.json               # Sesión OPEN actual + movimientos de la sesión
│   └── sessions/{YYYY-MM}.json            # Sesiones cerradas históricas
└── system/
    ├── idempotency/{hashKey}.json
    └── wal/{operationId}.json

media/
├── pets/{petId}/photo.{webp|jpg|png}
└── clinical/{petId}/{attachmentId}.{ext}

backups/
└── {YYYY-MM-DDTHH-mm-ssZ}/
    ├── manifest.json
    └── data/...
```

## 2. Mecanismos de Consistencia en R2
1. **Lectura con ETag:** Todo repositorio lee `{ body, etag } = await bucket.get(key)`.
2. **Escritura Condicional (`If-Match`):** Toda actualización usa `bucket.put(key, json, { onlyIf: { etagMatches: etag } })`. Si R2 devuelve `412 Precondition Failed`:
   - En operaciones de baja contención (ej. actualizar ficha de cliente), se reintenta hasta 3 veces recargando el objeto.
   - En operaciones comerciales críticas, la serialización en `CommerceCoordinatorDO` garantiza que no haya escritores concurrentes compitiendo.
3. **WAL (Write-Ahead Log) para Operaciones Multi-Objeto:**
   - Estados del WAL: `PENDING` → `STOCK_APPLIED` → `SALE_APPLIED` → `CASH_APPLIED` → `COMMITTED` (o `COMPENSATING` → `COMPENSATED` / `FAILED_RECOVERY`).
   - Al iniciar el Durable Object (`blockConcurrencyWhile`), escanea `data/system/wal/` por registros no `COMMITTED` y completa o compensa automáticamente antes de aceptar nuevas peticiones.

## 3. Límites y Rendimiento
- Los archivos mensuales (`YYYY-MM.json`) evitan superar unos pocos MB por objeto.
- Los índices (`clients-index.json`, `pets-index.json`) permiten búsquedas en memoria en < 5 ms sin leer cientos de archivos individuales.
- Al crear/editar un cliente o mascota, se actualiza primero la entidad `{id}.json` y luego el índice correspondiente.
