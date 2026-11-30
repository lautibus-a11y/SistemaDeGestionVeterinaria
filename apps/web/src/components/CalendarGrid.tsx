const MONTH_NAMES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

export const CLINIC_TIME_SLOTS = [
  '09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '12:00', '12:30',
  '14:00', '14:30', '15:00', '15:30', '16:00', '16:30', '17:00', '17:30', '18:00', '18:30', '19:00',
];

export function getTodayLocalIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function isDayUnavailable(isoDate: string, activeBookedCount = 0): boolean {
  if (isoDate < getTodayLocalIso()) return true;
  const dayOfWeek = new Date(`${isoDate}T12:00:00`).getDay();
  if (dayOfWeek === 0) return true; // Domingo cerrado
  return activeBookedCount >= CLINIC_TIME_SLOTS.length;
}

export function shiftYearMonth(ym: string, deltaMonths: number): string {
  const [yStr, mStr] = ym.split('-');
  const date = new Date(Date.UTC(Number(yStr), Number(mStr) - 1 + deltaMonths, 1));
  return date.toISOString().slice(0, 7);
}

export function CalendarGrid({
  yearMonth,
  selectedDay,
  countsByDate,
  activeCountsByDate,
  onPrevMonth,
  onNextMonth,
  onToday,
  onSelectDay,
}: {
  yearMonth: string;
  selectedDay: string | null;
  countsByDate: Record<string, number>;
  activeCountsByDate?: Record<string, number>;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onToday: () => void;
  onSelectDay: (isoDate: string | null) => void;
}) {
  const [yStr, mStr] = yearMonth.split('-');
  const year = Number(yStr);
  const monthIdx = Number(mStr) - 1;
  const firstDay = new Date(Date.UTC(year, monthIdx, 1));
  const daysInMonth = new Date(Date.UTC(year, monthIdx + 1, 0)).getUTCDate();
  const startOffset = (firstDay.getUTCDay() + 6) % 7; // Monday = 0
  const todayIso = getTodayLocalIso();

  const cells: (number | null)[] = [
    ...Array.from({ length: startOffset }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  return (
    <div className="card">
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.5rem',
          flexWrap: 'wrap',
          marginBottom: '0.85rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onPrevMonth}>
            ‹ Anterior
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onToday}>
            Hoy
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onNextMonth}>
            Siguiente ›
          </button>
        </div>

        <strong style={{ fontSize: '1.05rem' }}>
          {MONTH_NAMES[monthIdx]} {year}
        </strong>

        {selectedDay && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onSelectDay(null)}>
            Ver todo el mes
          </button>
        )}
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
          gap: '0.3rem',
          textAlign: 'center',
        }}
      >
        {WEEKDAYS.map((w) => (
          <div
            key={w}
            style={{
              fontSize: '0.75rem',
              fontWeight: 600,
              color: 'var(--text-muted)',
              paddingBottom: '0.35rem',
            }}
          >
            {w}
          </div>
        ))}

        {cells.map((day, idx) => {
          if (day === null) {
            return <div key={`empty-${idx}`} />;
          }
          const isoDate = `${yearMonth}-${String(day).padStart(2, '0')}`;
          const count = countsByDate[isoDate] ?? 0;
          const activeCount = activeCountsByDate?.[isoDate] ?? count;
          const unavailable = isDayUnavailable(isoDate, activeCount);
          const partiallyBooked = !unavailable && activeCount > 0;
          const isSelected = selectedDay === isoDate;
          const isToday = todayIso === isoDate;

          return (
            <button
              key={isoDate}
              type="button"
              title={
                unavailable
                  ? `${isoDate} — No disponible (${count > 0 ? `${count} turnos` : 'cerrado o pasado'})`
                  : partiallyBooked
                    ? `${isoDate} — Con turnos (${Math.max(0, CLINIC_TIME_SLOTS.length - activeCount)} horarios libres)`
                    : `${isoDate} — Disponible (${CLINIC_TIME_SLOTS.length} horarios libres)`
              }
              onClick={() => onSelectDay(isSelected ? null : isoDate)}
              style={{
                minHeight: 54,
                borderRadius: 10,
                border: isSelected
                  ? '2px solid var(--primary)'
                  : isToday
                    ? '1.5px solid var(--primary)'
                    : unavailable
                      ? '1px solid #fecdd3'
                      : partiallyBooked
                        ? '1px solid #fde047'
                        : '1px solid #a7f3d0',
                background: isSelected
                  ? 'var(--primary-soft)'
                  : unavailable
                    ? '#fff1f2'
                    : partiallyBooked
                      ? '#fefce8'
                      : '#f0fdf4',
                color: unavailable && !isSelected ? 'var(--text-muted)' : 'var(--text)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 3,
                cursor: 'pointer',
                padding: '0.25rem',
                transition: 'transform 0.1s ease, border-color 0.1s ease',
              }}
            >
              <span style={{ fontSize: '0.85rem', fontWeight: isToday || isSelected ? 700 : 600 }}>
                {day}
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                {unavailable ? (
                  <span
                    style={{
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      color: '#e11d48',
                      lineHeight: 1,
                    }}
                    aria-label="No disponible"
                  >
                    ✕
                  </span>
                ) : (
                  <span
                    style={{
                      width: 7,
                      height: 7,
                      borderRadius: '50%',
                      background: partiallyBooked ? '#eab308' : '#10b981',
                      display: 'inline-block',
                    }}
                    aria-label={partiallyBooked ? 'Con turnos y horarios disponibles' : 'Disponible'}
                  />
                )}
                {count > 0 && (
                  <span
                    style={{
                      fontSize: '0.66rem',
                      fontWeight: 700,
                      padding: '0 0.35rem',
                      borderRadius: 999,
                      background: partiallyBooked ? '#ca8a04' : 'var(--primary)',
                      color: '#fff',
                      lineHeight: 1.35,
                    }}
                  >
                    {count}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '0.85rem',
          marginTop: '0.85rem',
          paddingTop: '0.75rem',
          borderTop: '1px solid var(--border)',
          fontSize: '0.78rem',
          color: 'var(--text-secondary)',
        }}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#10b981', display: 'inline-block' }} />
          Día disponible
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#eab308', display: 'inline-block' }} />
          Con turnos (horarios libres)
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <strong style={{ color: '#e11d48' }}>✕</strong>
          No disponible / Completo
        </span>
      </div>
    </div>
  );
}
