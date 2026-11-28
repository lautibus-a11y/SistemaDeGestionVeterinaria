import { FormEvent, useState } from 'react';
import { IconPaw } from '../../components/Icons.js';
import { ApiClientError } from '../../shared/api-client.js';
import { useAuth } from '../../shared/auth-context.js';

export function LoginPage() {
  const { initialized, login, bootstrap } = useAuth();
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [clinicName, setClinicName] = useState('Clínica Veterinaria');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (!initialized) {
        await bootstrap({ username, fullName, password, clinicName });
      } else {
        await login(username, password);
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Error de conexión.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100dvh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1.25rem',
        background: 'radial-gradient(circle at top right, #ccfbf1 0%, #f4f6f9 45%)',
      }}
    >
      <div style={{ width: '100%', maxWidth: '410px' }}>
        <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
          <div
            style={{
              width: 48,
              height: 48,
              borderRadius: 14,
              background: 'linear-gradient(135deg, #0d9488, #0f766e)',
              color: '#fff',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 8px 20px rgba(13, 148, 136, 0.28)',
              marginBottom: '0.75rem',
            }}
          >
            <IconPaw size={24} />
          </div>
          <h1 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 700 }}>
            {initialized ? 'Bienvenido a VetGestión' : 'Configuración Inicial'}
          </h1>
          <p style={{ margin: '0.3rem 0 0', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
            {initialized
              ? 'Ingresá con tu cuenta para gestionar la clínica'
              : 'Creá la cuenta del administrador principal'}
          </p>
        </div>

        <form
          className="card"
          style={{ padding: '1.5rem', boxShadow: 'var(--shadow-md)' }}
          onSubmit={handleSubmit}
        >
          {error && <div className="alert-error">{error}</div>}

          {!initialized && (
            <>
              <div className="field">
                <label htmlFor="clinicName">Nombre de la Veterinaria</label>
                <input
                  id="clinicName"
                  value={clinicName}
                  onChange={(e) => setClinicName(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="fullName">Nombre completo</label>
                <input
                  id="fullName"
                  placeholder="Ej. Dra. Sofía Gómez"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
              </div>
            </>
          )}

          <div className="field">
            <label htmlFor="username">Usuario</label>
            <input
              id="username"
              placeholder="tu.usuario"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              required
            />
          </div>

          <div className="field" style={{ marginBottom: '1.25rem' }}>
            <label htmlFor="password">Contraseña</label>
            <input
              id="password"
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={initialized ? 'current-password' : 'new-password'}
              minLength={8}
              required
            />
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%', minHeight: 44 }}
            disabled={submitting}
          >
            {submitting
              ? 'Ingresando...'
              : initialized
                ? 'Iniciar Sesión'
                : 'Crear Administrador y Entrar'}
          </button>
        </form>
      </div>
    </div>
  );
}
