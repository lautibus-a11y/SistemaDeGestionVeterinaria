import { FormEvent, useEffect, useState } from 'react';
import { IconPlus, IconShield, PageHeader } from '../../components/Icons.js';
import { Modal } from '../../components/ui.js';
import { ApiClientError, apiRequest } from '../../shared/api-client.js';
import { labelOf, ROLE_LABEL } from '../../shared/labels.js';
import { useSubmitLock } from '../../shared/use-submit-lock.js';

interface UserRow {
  id: string;
  username: string;
  fullName: string;
  roleIds: string[];
  isActive: boolean;
}

interface RoleRow {
  id: string;
  code: string;
  name: string;
  permissions: string[];
}

interface ClinicSettings {
  clinicName: string;
  address: string;
  phone: string;
  currency: string;
  expirationAlertDays: number;
  allowNegativeStock: boolean;
  arcaEnabled: boolean;
}

interface AuditRow {
  id: string;
  timestamp: string;
  username: string;
  action: string;
  module: string;
  entityType: string;
}

interface BackupRow {
  id: string;
  createdAt: string;
  fileCount: number;
  totalBytes: number;
}

export function AdminPage() {
  const [tab, setTab] = useState<'users' | 'roles' | 'settings' | 'audit' | 'backups'>('users');
  const [users, setUsers] = useState<UserRow[]>([]);
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [settings, setSettings] = useState<ClinicSettings | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditRow[]>([]);
  const [backups, setBackups] = useState<BackupRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const { submitting, runLocked } = useSubmitLock();
  const [openNewUser, setOpenNewUser] = useState(false);

  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [roleId, setRoleId] = useState('veterinarian');

  const month = new Date().toISOString().slice(0, 7);

  const load = async () => {
    try {
      const [uRes, rRes, sRes, aRes, bRes] = await Promise.all([
        apiRequest<{ users: UserRow[] }>('/api/admin/users').catch(() => ({ users: [] })),
        apiRequest<{ roles: RoleRow[] }>('/api/admin/roles').catch(() => ({ roles: [] })),
        apiRequest<{ settings: ClinicSettings }>('/api/admin/settings').catch(() => ({ settings: null })),
        apiRequest<{ logs: AuditRow[] }>(`/api/admin/audit?month=${month}`).catch(() => ({ logs: [] })),
        apiRequest<{ backups: BackupRow[] }>('/api/admin/backups').catch(() => ({ backups: [] })),
      ]);
      setUsers(uRes.users);
      setRoles(rRes.roles);
      setSettings(sRes.settings);
      setAuditLogs(aRes.logs);
      setBackups(bRes.backups);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Error al cargar administración.');
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    await runLocked(async () => {
      try {
        await apiRequest('/api/admin/users', {
          method: 'POST',
          body: JSON.stringify({ username, fullName, password, roleIds: [roleId] }),
        });
        setUsername('');
        setFullName('');
        setPassword('');
        setOpenNewUser(false);
        setMessage('Usuario creado correctamente.');
        void load();
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : 'Error al crear usuario.');
      }
    });
  };

  const handleToggleUser = async (u: UserRow) => {
    setError(null);
    setMessage(null);
    try {
      await apiRequest(`/api/admin/users/${u.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !u.isActive }),
      });
      setMessage(`Usuario ${u.username} ${!u.isActive ? 'activado' : 'desactivado'}.`);
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'No se pudo actualizar el usuario.');
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setError(null);
    setMessage(null);
    try {
      await apiRequest('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify(settings),
      });
      setMessage('Configuración guardada correctamente.');
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Error al guardar configuración.');
    }
  };

  const handleCreateBackup = async () => {
    setError(null);
    setMessage(null);
    try {
      await apiRequest('/api/admin/backups', { method: 'POST' });
      setMessage('Copia de seguridad generada en Cloudflare R2.');
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Error al generar backup.');
    }
  };

  const handleVerifyBackup = async (id: string) => {
    setError(null);
    try {
      const res = await apiRequest<{ verification: { valid: boolean; checkedFiles: number } }>(
        `/api/admin/backups/${id}/verify`,
        { method: 'POST' }
      );
      setMessage(
        res.verification.valid
          ? `Backup verificado (${res.verification.checkedFiles} archivos íntegros).`
          : 'El backup presenta inconsistencias.'
      );
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Error al verificar backup.');
    }
  };

  return (
    <div>
      <PageHeader
        title="Administración"
        subtitle="Usuarios, roles, configuración general, auditoría y copias de seguridad"
        actions={
          tab === 'users' ? (
            <button type="button" className="btn btn-primary" onClick={() => { setError(null); setOpenNewUser(true); }}>
              <IconPlus size={16} /> <span>Nuevo Usuario</span>
            </button>
          ) : tab === 'backups' ? (
            <button type="button" className="btn btn-primary" onClick={handleCreateBackup}>
              <IconShield size={16} /> <span>Generar Backup</span>
            </button>
          ) : undefined
        }
      />

      {error && !openNewUser && <div className="alert-error">{error}</div>}
      {message && <div className="alert-success">{message}</div>}

      <div style={{ marginBottom: '1rem' }}>
        <div className="segmented" style={{ flexWrap: 'wrap' }}>
          <button type="button" className={`segmented-btn ${tab === 'users' ? 'active' : ''}`} onClick={() => setTab('users')}>
            Usuarios ({users.length})
          </button>
          <button type="button" className={`segmented-btn ${tab === 'roles' ? 'active' : ''}`} onClick={() => setTab('roles')}>
            Roles ({roles.length})
          </button>
          <button type="button" className={`segmented-btn ${tab === 'settings' ? 'active' : ''}`} onClick={() => setTab('settings')}>
            Configuración
          </button>
          <button type="button" className={`segmented-btn ${tab === 'audit' ? 'active' : ''}`} onClick={() => setTab('audit')}>
            Auditoría ({auditLogs.length})
          </button>
          <button type="button" className={`segmented-btn ${tab === 'backups' ? 'active' : ''}`} onClick={() => setTab('backups')}>
            Backups ({backups.length})
          </button>
        </div>
      </div>

      {tab === 'users' && (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Usuario</th><th>Nombre</th><th>Rol</th><th>Estado</th><th style={{ textAlign: 'right' }}>Acción</th></tr></thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td><strong>{u.username}</strong></td>
                    <td>{u.fullName}</td>
                    <td><span className="badge badge-info">{u.roleIds.map((r) => labelOf(ROLE_LABEL, r)).join(', ')}</span></td>
                    <td><span className={`badge ${u.isActive ? 'badge-success' : 'badge-danger'}`}>{u.isActive ? 'Activo' : 'Inactivo'}</span></td>
                    <td style={{ textAlign: 'right' }}>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleToggleUser(u)}>
                        {u.isActive ? 'Desactivar' : 'Activar'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'roles' && (
        <div style={{ display: 'grid', gap: '0.75rem' }}>
          {roles.map((r) => (
            <div key={r.id} className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                <strong>{r.name} ({r.code})</strong>
                <span className="badge badge-neutral">{r.permissions.length} permisos</span>
              </div>
              <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                {r.permissions.map((p) => (
                  <span key={p} className="badge badge-info">{p}</span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'settings' && settings && (
        <form className="card" style={{ maxWidth: '560px' }} onSubmit={handleSaveSettings}>
          <h2 style={{ marginTop: 0, fontSize: '1.05rem' }}>Configuración de la Veterinaria</h2>
          <div className="field"><label>Nombre de la Clínica</label><input value={settings.clinicName} onChange={(e) => setSettings({ ...settings, clinicName: e.target.value })} required /></div>
          <div className="grid-2">
            <div className="field"><label>Teléfono</label><input value={settings.phone} onChange={(e) => setSettings({ ...settings, phone: e.target.value })} /></div>
            <div className="field"><label>Moneda</label><input value={settings.currency} onChange={(e) => setSettings({ ...settings, currency: e.target.value })} required /></div>
          </div>
          <div className="field"><label>Dirección</label><input value={settings.address} onChange={(e) => setSettings({ ...settings, address: e.target.value })} /></div>
          <div className="field"><label>Días de alerta de vencimiento</label><input type="number" min="1" max="365" value={settings.expirationAlertDays} onChange={(e) => setSettings({ ...settings, expirationAlertDays: Number(e.target.value) })} required /></div>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.6rem', fontSize: '0.88rem' }}>
            <input type="checkbox" checked={settings.allowNegativeStock} onChange={(e) => setSettings({ ...settings, allowNegativeStock: e.target.checked })} />
            Permitir stock negativo en ventas
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem', fontSize: '0.88rem' }}>
            <input type="checkbox" checked={settings.arcaEnabled} onChange={(e) => setSettings({ ...settings, arcaEnabled: e.target.checked })} />
            Habilitar integración opcional ARCA
          </label>
          <button type="submit" className="btn btn-primary">Guardar Configuración</button>
        </form>
      )}

      {tab === 'audit' && (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          {auditLogs.length === 0 ? (
            <div className="empty-state">No hay eventos de auditoría este mes.</div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Fecha</th><th>Usuario</th><th>Acción</th><th>Módulo</th><th>Entidad</th></tr></thead>
                <tbody>
                  {auditLogs.slice(0, 100).map((log) => (
                    <tr key={log.id}>
                      <td>{log.timestamp.replace('T', ' ').slice(0, 19)}</td>
                      <td>{log.username}</td>
                      <td><span className="badge badge-neutral">{log.action}</span></td>
                      <td>{log.module}</td>
                      <td>{log.entityType}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'backups' && (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          {backups.length === 0 ? (
            <div className="empty-state"><IconShield size={28} /><div>No hay copias de seguridad generadas aún.</div></div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Fecha</th><th>Archivos</th><th style={{ textAlign: 'right' }}>Integridad</th></tr></thead>
                <tbody>
                  {backups.map((b) => (
                    <tr key={b.id}>
                      <td>{b.createdAt.replace('T', ' ').slice(0, 19)}</td>
                      <td>{b.fileCount}</td>
                      <td style={{ textAlign: 'right' }}>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleVerifyBackup(b.id)}>
                          Verificar SHA-256
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <Modal open={openNewUser} title="Nuevo Usuario" onClose={() => setOpenNewUser(false)}>
        <form onSubmit={handleCreateUser}>
          {error && <div className="alert-error">{error}</div>}
          <div className="field"><label>Usuario</label><input value={username} onChange={(e) => setUsername(e.target.value)} required /></div>
          <div className="field"><label>Nombre completo</label><input value={fullName} onChange={(e) => setFullName(e.target.value)} required /></div>
          <div className="field"><label>Contraseña (mínimo 8 caracteres)</label><input type="password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required /></div>
          <div className="field">
            <label>Rol</label>
            <select value={roleId} onChange={(e) => setRoleId(e.target.value)}>
              <option value="veterinarian">Veterinario</option><option value="receptionist">Recepcionista</option><option value="admin">Administrador</option>
            </select>
          </div>
          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={submitting}>
            {submitting ? 'Guardando...' : 'Crear Usuario'}
          </button>
        </form>
      </Modal>
    </div>
  );
}
