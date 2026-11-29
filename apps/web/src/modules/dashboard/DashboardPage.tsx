import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  IconAlert,
  IconCalendar,
  IconPlus,
  IconReceipt,
  IconWallet,
  PageHeader,
} from '../../components/Icons.js';
import { StatCard } from '../../components/ui.js';
import { ApiClientError, apiRequest } from '../../shared/api-client.js';
import { useAuth } from '../../shared/auth-context.js';
import {
  APPOINTMENT_STATUS_BADGE,
  APPOINTMENT_STATUS_LABEL,
  labelOf,
} from '../../shared/labels.js';

interface DashboardData {
  today: string;
  appointmentsTodayCount: number;
  lowStockCount: number;
  expiringLotsCount: number;
  cashSessionOpen: boolean;
  cashExpectedAmount: number;
  salesTodayCount: number;
  todayRevenue: number;
  totalReceivables: number;
  appointmentsToday: { id: string; scheduledAt: string; reason: string; status: string }[];
}

export function DashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<DashboardData>('/api/dashboard');
      setData(res);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'No se pudo cargar el dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  if (loading) {
    return <div className="card">Cargando resumen operativo...</div>;
  }

  if (error) {
    return (
      <div className="alert-error">
        <span>{error}</span>
        <button type="button" className="btn btn-secondary btn-sm" onClick={load}>
          Reintentar
        </button>
      </div>
    );
  }

  if (!data) return null;

  const totalAlerts = data.lowStockCount + data.expiringLotsCount;

  return (
    <div>
      <PageHeader
        title={`Hola, ${user?.fullName.split(' ')[0] ?? 'Equipo'}`}
        subtitle={`Resumen operativo del día · ${data.today}`}
        actions={
          <>
            <Link to="/veterinary" className="btn btn-secondary">
              <IconCalendar size={16} />
              <span>Ver Calendario</span>
            </Link>
            <Link to="/sales" className="btn btn-primary">
              <IconPlus size={16} />
              <span>Nueva Venta</span>
            </Link>
          </>
        }
      />

      <div className="grid-kpis" style={{ marginBottom: '1.25rem' }}>
        <StatCard
          label="Caja Actual"
          value={data.cashSessionOpen ? `$${data.cashExpectedAmount.toLocaleString()}` : 'Cerrada'}
          hint={data.cashSessionOpen ? 'Sesión abierta' : 'Requiere apertura'}
          tone={data.cashSessionOpen ? 'success' : 'warning'}
          icon={<IconWallet size={20} />}
        />
        <StatCard
          label="Ventas de Hoy"
          value={`$${data.todayRevenue.toLocaleString()}`}
          hint={`${data.salesTodayCount} operaciones`}
          tone="primary"
          icon={<IconReceipt size={20} />}
        />
        <StatCard
          label="Turnos Hoy"
          value={data.appointmentsTodayCount}
          hint="Calendario clínico"
          tone="neutral"
          icon={<IconCalendar size={20} />}
        />
        <StatCard
          label="Alertas Inventario"
          value={totalAlerts}
          hint={`${data.lowStockCount} stock bajo · ${data.expiringLotsCount} venc.`}
          tone={totalAlerts > 0 ? 'danger' : 'success'}
          icon={<IconAlert size={20} />}
        />
      </div>

      <div className="card">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '0.75rem',
          }}
        >
          <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>Turnos de Hoy</h2>
          <Link to="/veterinary" className="btn btn-ghost btn-sm">
            Ir a Clínica
          </Link>
        </div>

        {data.appointmentsToday.length === 0 ? (
          <div className="empty-state">
            <IconCalendar size={28} />
            <div>No hay turnos programados para hoy.</div>
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Hora</th>
                  <th>Motivo</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {data.appointmentsToday.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <strong>{a.scheduledAt.slice(11, 16)}</strong>
                    </td>
                    <td>{a.reason}</td>
                    <td>
                      <span className={`badge ${APPOINTMENT_STATUS_BADGE[a.status] ?? 'badge-neutral'}`}>
                        {labelOf(APPOINTMENT_STATUS_LABEL, a.status)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
