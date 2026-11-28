import { useDeferredValue, useMemo, useState } from 'react';
import { Search, ShieldAlert, UserCheck, UserCog } from 'lucide-react';
import type { UserRole, Usuario } from '../types';
import { isSuperUsuarioEmail } from '../firebase';
import { updateUsuarioActivo, updateUsuarioRol } from '../services/firestoreService';
import { getFriendlyErrorMessage } from '../utils/errorMessages';
import { ConfirmDialog } from './ConfirmDialog';

interface GestionUsuariosViewProps {
  usuarios: Usuario[];
  loading: boolean;
}

const ROLE_LABELS: Record<UserRole, string> = {
  super_usuario: 'Super Usuario',
  admin: 'Administrador',
  vendedor: 'Vendedor',
};

type PendingAction =
  | { type: 'role'; usuario: Usuario; targetRol: 'admin' | 'vendedor' }
  | { type: 'activo'; usuario: Usuario; targetActivo: boolean };

function formatFecha(fecha: Usuario['fechaCreacion']): string {
  if (!fecha?.toDate) return 'Sincronizando...';
  return new Intl.DateTimeFormat('es-MX', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(fecha.toDate());
}

export function GestionUsuariosView({ usuarios, loading }: GestionUsuariosViewProps) {
  const [searchEmail, setSearchEmail] = useState('');
  const deferredSearch = useDeferredValue(searchEmail);
  const [roleFilter, setRoleFilter] = useState<'todos' | UserRole>('todos');
  const [updatingUid, setUpdatingUid] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return usuarios.filter((u) => {
      const matchesEmail =
        !q || u.email.toLowerCase().includes(q) || u.nombre.toLowerCase().includes(q);
      const matchesRole = roleFilter === 'todos' || u.rol === roleFilter;
      return matchesEmail && matchesRole;
    });
  }, [usuarios, deferredSearch, roleFilter]);

  const counts = useMemo(() => {
    return {
      total: usuarios.length,
      superUsuarios: usuarios.filter((u) => u.rol === 'super_usuario').length,
      admins: usuarios.filter((u) => u.rol === 'admin').length,
      vendedores: usuarios.filter((u) => u.rol === 'vendedor').length,
    };
  }, [usuarios]);

  const handleConfirmPendingAction = async () => {
    if (!pendingAction) return;
    const { usuario } = pendingAction;
    if (isSuperUsuarioEmail(usuario.email)) {
      setPendingAction(null);
      return;
    }

    setUpdatingUid(usuario.uid);
    setError(null);
    try {
      if (pendingAction.type === 'role') {
        await updateUsuarioRol(usuario.uid, pendingAction.targetRol);
      } else {
        await updateUsuarioActivo(usuario.uid, pendingAction.targetActivo);
      }
      setPendingAction(null);
    } catch (err) {
      setError(
        getFriendlyErrorMessage(err, 'No se pudo actualizar los permisos del usuario.')
      );
      setPendingAction(null);
    } finally {
      setUpdatingUid(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-[#151C27] border border-slate-200/90 dark:border-slate-800 rounded-3xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <UserCog className="w-4 h-4 text-blue-700 dark:text-blue-400" />
            <span>Control Exclusivo de Super Usuarios</span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Busca cuentas registradas por correo electrónico, promueve Vendedores a Administradores
            o revoca permisos de administración en tiempo real.
          </p>
        </div>

        <div className="flex items-center gap-6 text-xs font-mono tabular-nums shrink-0">
          <div>
            <span className="text-slate-500 dark:text-slate-400">Super: </span>
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {counts.superUsuarios}
            </span>
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400">Admins: </span>
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {counts.admins}
            </span>
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400">Vendedores: </span>
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {counts.vendedores}
            </span>
          </div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchEmail}
            onChange={(e) => setSearchEmail(e.target.value)}
            placeholder="Buscar usuario por email o nombre..."
            className="w-full min-h-[44px] pl-10 pr-3 py-2 text-sm bg-white dark:bg-[#151C27] border border-slate-200 dark:border-slate-800 rounded-2xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#E8ECF3] dark:bg-[#101620] rounded-2xl w-fit">
          {(
            [
              { id: 'todos', label: 'Todos' },
              { id: 'super_usuario', label: 'Super Usuarios' },
              { id: 'admin', label: 'Administradores' },
              { id: 'vendedor', label: 'Vendedores' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setRoleFilter(tab.id)}
              className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                roleFilter === tab.id
                  ? 'bg-white dark:bg-[#1D2635] text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="p-3.5 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/70 rounded-2xl flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="bg-white dark:bg-[#151C27] border border-slate-200 dark:border-slate-800 rounded-3xl divide-y divide-slate-200 dark:divide-slate-800">
          {[1, 2, 3].map((n) => (
            <div key={n} className="p-4 flex items-center justify-between animate-pulse">
              <div className="space-y-2 w-1/3">
                <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded" />
                <div className="h-3 bg-slate-100 dark:bg-slate-800/70 rounded w-2/3" />
              </div>
              <div className="h-8 bg-slate-100 dark:bg-slate-800/70 rounded-xl w-32" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#151C27] border border-slate-200 dark:border-slate-800 rounded-3xl p-12 text-center space-y-2">
          <UserCheck className="w-8 h-8 text-slate-400 mx-auto" />
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            No se encontraron usuarios con ese criterio
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Cada usuario que inicie sesión con Google aparecerá automáticamente en esta tabla.
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#151C27] border border-slate-200/90 dark:border-slate-800 rounded-3xl overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#101620] text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3.5 px-4">Usuario</th>
                  <th className="py-3.5 px-4">Email</th>
                  <th className="py-3.5 px-4">Rol</th>
                  <th className="py-3.5 px-4">Estado</th>
                  <th className="py-3.5 px-4">Fecha de Creación</th>
                  <th className="py-3.5 px-4 text-right">Acciones de Rol</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800 text-sm">
                {filtered.map((u) => {
                  const isOwner = isSuperUsuarioEmail(u.email);
                  const isBusy = updatingUid === u.uid;

                  return (
                    <tr
                      key={u.uid}
                      className="perf-row-item hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          {u.photoURL ? (
                            <img
                              src={u.photoURL}
                              alt={u.nombre}
                              loading="lazy"
                              decoding="async"
                              referrerPolicy="no-referrer"
                              className="w-8 h-8 rounded-full border border-slate-200 dark:border-slate-700 object-cover shrink-0"
                            />
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900/50 flex items-center justify-center text-xs font-semibold text-blue-900 dark:text-blue-200 shrink-0">
                              {u.nombre[0]?.toUpperCase() || 'U'}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="font-medium text-slate-900 dark:text-slate-100 truncate max-w-[200px]">
                              {u.nombre}
                            </div>
                            <div className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate max-w-[180px]">
                              {u.uid}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-700 dark:text-slate-300 font-mono text-xs">
                        {u.email}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium">
                        <span
                          className={
                            u.rol === 'super_usuario'
                              ? 'text-slate-900 dark:text-slate-100 font-semibold'
                              : u.rol === 'admin'
                                ? 'text-blue-700 dark:text-blue-400 font-semibold'
                                : 'text-slate-600 dark:text-slate-400'
                          }
                        >
                          {ROLE_LABELS[u.rol]}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <span
                          className={
                            u.activo
                              ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                              : 'text-red-700 dark:text-red-400 font-medium'
                          }
                        >
                          {u.activo ? 'Activo' : 'Inactivo'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-500 dark:text-slate-400">
                        {formatFecha(u.fechaCreacion)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {isOwner ? (
                          <span className="text-xs text-slate-400 dark:text-slate-500">
                            Propietario fijo
                          </span>
                        ) : (
                          <div className="inline-flex items-center justify-end gap-2">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                setPendingAction({
                                  type: 'role',
                                  usuario: u,
                                  targetRol: u.rol === 'admin' ? 'vendedor' : 'admin',
                                })
                              }
                              className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-xl transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                                u.rol === 'vendedor'
                                  ? 'bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                              }`}
                            >
                              {isBusy
                                ? 'Actualizando...'
                                : u.rol === 'vendedor'
                                  ? 'Promover a Admin'
                                  : 'Quitar Admin'}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                setPendingAction({
                                  type: 'activo',
                                  usuario: u,
                                  targetActivo: !u.activo,
                                })
                              }
                              className="min-h-[36px] px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
                            >
                              {u.activo ? 'Desactivar' : 'Activar'}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Confirmación de cambio de rol o estado */}
      <ConfirmDialog
        open={Boolean(pendingAction)}
        title={
          pendingAction?.type === 'role'
            ? pendingAction.targetRol === 'admin'
              ? 'Promover a Administrador'
              : 'Revocar rol de Administrador'
            : pendingAction?.targetActivo
              ? 'Reactivar acceso de usuario'
              : 'Desactivar acceso de usuario'
        }
        description={
          pendingAction?.type === 'role'
            ? pendingAction.targetRol === 'admin'
              ? `${pendingAction.usuario.nombre} (${pendingAction.usuario.email}) podrá acceder al panel de administración, costos, stock y anulación de ventas.`
              : `${pendingAction.usuario.nombre} (${pendingAction.usuario.email}) volverá al rol de Vendedor con acceso únicamente a catálogo, carrito y sus ventas.`
            : pendingAction
              ? pendingAction.targetActivo
                ? `${pendingAction.usuario.nombre} podrá volver a ingresar y operar en la app.`
                : `${pendingAction.usuario.nombre} perderá el acceso a la aplicación de inmediato.`
              : ''
        }
        confirmLabel={
          pendingAction?.type === 'role'
            ? pendingAction.targetRol === 'admin'
              ? 'Promover a Admin'
              : 'Volver a Vendedor'
            : pendingAction?.targetActivo
              ? 'Activar cuenta'
              : 'Desactivar cuenta'
        }
        variant={
          pendingAction?.type === 'activo' && !pendingAction.targetActivo ? 'danger' : 'primary'
        }
        busy={Boolean(updatingUid)}
        onCancel={() => setPendingAction(null)}
        onConfirm={() => void handleConfirmPendingAction()}
      />
    </div>
  );
}
