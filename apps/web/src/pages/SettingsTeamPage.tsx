import { MEMBER_ROLES, type Member, type MemberRole } from '@redes-board/shared';
import { useEffect, useState, type FormEvent } from 'react';
import { RoleBadge } from '../components/Badges';
import { AlertTriangleIcon, PlusIcon } from '../components/Icons';
import { useAuth } from '../contexts/AuthContext';
import {
  createMember,
  getFriendlyErrorMessage,
  subscribeMembers,
  updateMember
} from '../lib/firestoreData';
import { ROLE_LABELS } from '../lib/format';

export function SettingsTeamPage() {
  const { member: currentMember } = useAuth();
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyUid, setBusyUid] = useState<string | null>(null);

  // Add member form
  const [uid, setUid] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<MemberRole>('paid');
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    if (currentMember?.role !== 'admin') {
      setLoading(false);
      return;
    }
    const unsub = subscribeMembers(
      (data) => {
        setMembers(data);
        setLoading(false);
      },
      (err) => {
        setError(getFriendlyErrorMessage(err, 'No se pudo cargar el equipo.'));
        setLoading(false);
      }
    );
    return () => unsub();
  }, [currentMember]);

  if (currentMember?.role !== 'admin') {
    return (
      <div className="panel">
        <div className="empty-state">
          <span className="empty-state-icon">
            <AlertTriangleIcon size={20} />
          </span>
          <h2>Solo administradores</h2>
          <p>
            Esta sección permite dar de alta o desactivar miembros del equipo. Pedile acceso a un
            administrador si necesitás gestionar usuarios.
          </p>
        </div>
      </div>
    );
  }

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setAdding(true);
    try {
      await createMember({ uid, name, email, role });
      setUid('');
      setName('');
      setEmail('');
      setRole('paid');
    } catch (err) {
      setError(getFriendlyErrorMessage(err, 'No se pudo dar de alta al miembro.'));
    } finally {
      setAdding(false);
    }
  };

  const handleRoleChange = async (target: Member, nextRole: MemberRole) => {
    setError(null);
    setBusyUid(target.uid);
    try {
      await updateMember(target.uid, { role: nextRole });
    } catch (err) {
      setError(getFriendlyErrorMessage(err, 'No se pudo actualizar el rol.'));
    } finally {
      setBusyUid(null);
    }
  };

  const handleToggleActive = async (target: Member) => {
    if (target.uid === currentMember.uid && target.active) {
      setError('No podés desactivar tu propia cuenta.');
      return;
    }
    setError(null);
    setBusyUid(target.uid);
    try {
      await updateMember(target.uid, { active: !target.active });
    } catch (err) {
      setError(getFriendlyErrorMessage(err, 'No se pudo cambiar el estado del miembro.'));
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <div className="settings-stack">
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1>Equipo</h1>
          <p className="page-subtitle">
            Administrá accesos, roles y estado de los miembros. La desactivación es inmediata y
            conserva el historial de cambios.
          </p>
        </div>
      </header>

      {error && (
        <div className="alert alert-danger" role="alert" style={{ marginBottom: 0 }}>
          <div className="alert-content">
            <AlertTriangleIcon size={16} />
            <span>{error}</span>
          </div>
        </div>
      )}

      <section className="panel">
        <div className="panel-header">
          <h2>Alta de miembro</h2>
        </div>
        <form className="panel-body" onSubmit={(e) => void handleAdd(e)}>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="tm-uid">UID de Firebase Auth</label>
              <input
                id="tm-uid"
                className="input mono"
                type="text"
                placeholder="uid generado al primer ingreso"
                value={uid}
                onChange={(e) => setUid(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="tm-name">Nombre visible</label>
              <input
                id="tm-name"
                className="input"
                type="text"
                maxLength={80}
                placeholder="Nombre y apellido"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="tm-email">Email de Google</label>
              <input
                id="tm-email"
                className="input"
                type="email"
                placeholder="persona@miagencia.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="tm-role">Rol</label>
              <select
                id="tm-role"
                className="select"
                value={role}
                onChange={(e) => setRole(e.target.value as MemberRole)}
              >
                {MEMBER_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div style={{ marginTop: '1rem' }}>
            <button type="submit" className="btn btn-primary" disabled={adding}>
              <PlusIcon size={15} />
              <span>{adding ? 'Agregando…' : 'Agregar miembro'}</span>
            </button>
          </div>
        </form>
      </section>

      <section className="panel">
        <div className="panel-header">
          <h2>Miembros ({members.length})</h2>
        </div>

        {loading ? (
          <div style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div className="skeleton skeleton-line" />
            <div className="skeleton skeleton-line" />
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>Email / UID</th>
                  <th>Rol</th>
                  <th>Estado</th>
                  <th style={{ textAlign: 'right' }}>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {members.map((m) => {
                  const busy = busyUid === m.uid;
                  const isSelf = m.uid === currentMember.uid;
                  return (
                    <tr key={m.uid}>
                      <td style={{ fontWeight: 600 }}>
                        {m.name} {isSelf && <span className="badge badge-neutral">Vos</span>}
                      </td>
                      <td>
                        <div>{m.email}</div>
                        <div className="mono" style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)' }}>
                          {m.uid}
                        </div>
                      </td>
                      <td>
                        <div className="cluster-xs">
                          <RoleBadge role={m.role} />
                          <select
                            aria-label={`Rol de ${m.name}`}
                            className="select select-sm"
                            style={{ width: 'auto' }}
                            value={m.role}
                            disabled={busy}
                            onChange={(e) =>
                              void handleRoleChange(m, e.target.value as MemberRole)
                            }
                          >
                            {MEMBER_ROLES.map((r) => (
                              <option key={r} value={r}>
                                {ROLE_LABELS[r]}
                              </option>
                            ))}
                          </select>
                        </div>
                      </td>
                      <td>
                        {m.active ? (
                          <span className="badge badge-on_track">Activo</span>
                        ) : (
                          <span className="badge badge-neutral">Inactivo</span>
                        )}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          className={`btn btn-sm ${m.active ? 'btn-danger' : 'btn-success'}`}
                          disabled={busy || (isSelf && m.active)}
                          title={isSelf && m.active ? 'No podés desactivar tu propia cuenta' : undefined}
                          onClick={() => void handleToggleActive(m)}
                        >
                          {m.active ? 'Desactivar' : 'Reactivar'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
