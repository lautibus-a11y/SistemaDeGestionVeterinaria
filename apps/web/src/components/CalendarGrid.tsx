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

export function shiftYearMonth(ym: string, deltaMonths: number): string {
  const [yStr, mStr] = ym.split('-');
  const date = new Date(Date.UTC(Number(yStr), Number(mStr) - 1 + deltaMonths, 1));
  return date.toISOString().slice(0, 7);
}

export function CalendarGrid({
  yearMonth,
  selectedDay,
  countsByDate,
  onPrevMonth,
  onNextMonth,
  onToday,
  onSelectDay,
}: {
  yearMonth: string;
  selectedDay: string | null;
  countsByDate: Record<string, number>;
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
  const todayIso = new Date().toISOString().slice(0, 10);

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
          const isSelected = selectedDay === isoDate;
          const isToday = todayIso === isoDate;

          return (
            <button
              key={isoDate}
              type="button"
              onClick={() => onSelectDay(isSelected ? null : isoDate)}
              style={{
                minHeight: 46,
                borderRadius: 8,
                border: isSelected
                  ? '2px solid var(--primary)'
                  : isToday
                    ? '1px solid var(--primary-border)'
                    : '1px solid var(--border)',
                background: isSelected
                  ? 'var(--primary-soft)'
                  : count > 0
                    ? '#f0f9ff'
                    : 'var(--surface)',
                color: 'var(--text)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 2,
                cursor: 'pointer',
                padding: '0.2rem',
              }}
            >
              <span style={{ fontSize: '0.84rem', fontWeight: isToday || isSelected ? 700 : 500 }}>
                {day}
              </span>
              {count > 0 && (
                <span
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    padding: '0 0.35rem',
                    borderRadius: 999,
                    background: 'var(--primary)',
                    color: '#fff',
                    lineHeight: 1.35,
                  }}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
