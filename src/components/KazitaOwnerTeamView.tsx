import { useMemo, useState } from 'react';
import {
  Clock,
  MessageCircle,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type { MiembroEquipo, Negocio, Venta } from '../types';
import { getDaysRemaining } from '../services/kazitaGovernanceService';
import { normalizeWhatsappDigits } from '../services/firestoreService';
import { formatMoney } from '../utils/currency';
import { ConfirmDialog } from './ConfirmDialog';

interface KazitaOwnerTeamViewProps {
  negocio: Negocio;
  miembros: MiembroEquipo[];
  ventas: Venta[];
  hideMonetaryStats?: boolean;
  activeVendedorId?: string;
  onSelectDemoVendedor?: (id: string) => void;
  onSaveMiembro: (input: {
    id?: string;
    email: string;
    nombre: string;
    rol: 'admin' | 'vendedor';
    activo: boolean;
    whatsapp?: string;
  }) => Promise<void> | void;
  onRemoveMiembro: (miembro: MiembroEquipo) => Promise<void> | void;
}

export function KazitaOwnerTeamView({
  negocio,
  miembros,
  ventas,
  hideMonetaryStats = false,
  onSaveMiembro,
  onRemoveMiembro,
}: KazitaOwnerTeamViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MiembroEquipo | null>(null);
  const [toDelete, setToDelete] = useState<MiembroEquipo | null>(null);
  const [email, setEmail] = useState('');
  const [nombre, setNombre] = useState('');
  const [rol, setRol] = useState<'admin' | 'vendedor'>('vendedor');
  const [whatsapp, setWhatsapp] = useState('');
  const [activo, setActivo] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const daysLeft = getDaysRemaining(negocio.fechaVencimientoMs);

  const salesByEmailOrName = useMemo(() => {
    const map = new Map<string, { ventasCount: number; totalVendido: number; totalComision: number }>();
    for (const v of ventas) {
      if (v.anulada || v.estado !== 'completada') continue;
      const key = (v.vendedorNombre || v.vendedorId).toLowerCase();
      const cur = map.get(key) || { ventasCount: 0, totalVendido: 0, totalComision: 0 };
      cur.ventasCount += 1;
      cur.totalVendido += v.totalVenta;
      cur.totalComision += v.totalComision;
      map.set(key, cur);
    }
    return map;
  }, [ventas]);

  const openNew = () => {
    setEditing(null);
    setEmail('');
    setNombre('');
    setRol('vendedor');
    setWhatsapp('');
    setActivo(true);
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (m: MiembroEquipo) => {
    setEditing(m);
    setEmail(m.email);
    setNombre(m.nombre);
    setRol(m.rol);
    setWhatsapp(m.whatsapp || '');
    setActivo(m.activo);
    setError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await onSaveMiembro({
        id: editing?.id,
        email: email.trim().toLowerCase(),
        nombre: nombre.trim(),
        rol,
        activo,
        whatsapp: whatsapp.trim(),
      });
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el miembro.');
    } finally {
      setSaving(false);
    }
  };

  const canAddAdmin = negocio.adminsUtilizados < negocio.maxAdmins;
  const canAddVendedor = negocio.vendedoresUtilizados < negocio.maxVendedores;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            Equipo y Cupos con Google Sign-In
          </h1>
          <p className="text-xs text-[#475569] dark:text-slate-400">
            Habilita las cuentas Google de tus administradores y vendedores dentro de los cupos asignados a {negocio.nombreComercio}.
          </p>
        </div>

        <button
          type="button"
          onClick={openNew}
          className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold bg-[#F97316] hover:bg-[#EA580C] text-white rounded-2xl shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Habilitar Miembro Google</span>
        </button>
      </div>

      {/* License & Quota Status Banner */}
      <section className="bg-[#064E3B] dark:bg-[#052920] text-white rounded-3xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="space-y-1">
          <div className="text-xs text-emerald-200 font-medium">Admins / Dueños</div>
          <div className="text-2xl font-extrabold font-mono tabular-nums">
            {negocio.adminsUtilizados} / {negocio.maxAdmins}
          </div>
          <div className="text-[11px] text-emerald-200/80">
            {canAddAdmin ? 'Cupo disponible' : 'Cupo completo'}
          </div>
        </div>

        <div className="space-y-1">
          <div className="text-xs text-emerald-200 font-medium">Vendedores habilitados</div>
          <div className="text-2xl font-extrabold font-mono tabular-nums text-[#F97316]">
            {negocio.vendedoresUtilizados} / {negocio.maxVendedores}
          </div>
          <div className="text-[11px] text-emerald-200/80">
            {canAddVendedor ? 'Cupo disponible' : 'Cupo completo'}
          </div>
        </div>

        <div className="space-y-1">
          <div className="text-xs text-emerald-200 font-medium">Días de suscripción</div>
          <div className="text-2xl font-extrabold font-mono tabular-nums">
            {daysLeft} días
          </div>
          <div className="text-[11px] text-emerald-200/80">Licencia otorgada por Kazita</div>
        </div>

        <div className="space-y-1">
          <div className="text-xs text-emerald-200 font-medium flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-[#F97316]" />
            <span>Tolerancia sin conexión</span>
          </div>
          <div className="text-2xl font-extrabold font-mono tabular-nums">
            {negocio.maxHorasOffline} hs
          </div>
          <div className="text-[11px] text-emerald-200/80">Máximo offline autorizado</div>
        </div>
      </section>

      {/* Members Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {miembros.map((m) => {
          const stats = salesByEmailOrName.get(m.nombre.toLowerCase()) || {
            ventasCount: 0,
            totalVendido: 0,
            totalComision: 0,
          };
          const waDigits = normalizeWhatsappDigits(m.whatsapp || '');
          const isPrimaryOwner =
            m.email.toLowerCase() === negocio.duenoPrincipalEmail.toLowerCase();

          return (
            <article
              key={m.id}
              className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-3xl p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-2xl flex items-center justify-center font-bold text-xs shrink-0 ${
                      m.rol === 'admin'
                        ? 'bg-[#064E3B] text-white'
                        : 'bg-[#F97316] text-white'
                    }`}
                  >
                    {m.rol === 'admin' ? (
                      <ShieldCheck className="w-5 h-5" />
                    ) : (
                      <UserCheck className="w-5 h-5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                      {m.nombre}
                    </div>
                    <div className="text-xs font-mono text-[#475569] dark:text-slate-400 truncate">
                      {m.email}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEdit(m)}
                    aria-label={`Editar ${m.nombre}`}
                    className="p-2 rounded-xl text-slate-400 hover:text-[#064E3B] hover:bg-slate-100 dark:hover:bg-emerald-950 cursor-pointer"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  {!isPrimaryOwner && (
                    <button
                      type="button"
                      onClick={() => setToDelete(m)}
                      aria-label={`Eliminar ${m.nombre}`}
                      className="p-2 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between text-xs pt-1">
                <span className="font-bold text-[#064E3B] dark:text-emerald-300">
                  {m.rol === 'admin'
                    ? isPrimaryOwner
                      ? 'Dueño Principal'
                      : 'Administrador'
                    : 'Vendedor'}
                </span>
                <span
                  className={`font-semibold ${
                    m.activo
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-slate-500'
                  }`}
                >
                  {m.activo ? 'Activo (Google habilitado)' : 'Desactivado'}
                </span>
              </div>

              <div className="bg-[#F3F4F6] dark:bg-[#071310] rounded-2xl p-3.5 grid grid-cols-2 gap-2 text-xs">
                <div>
                  <div className="text-[#475569] dark:text-slate-400">
                    Vendido ({stats.ventasCount})
                  </div>
                  <div className="text-sm font-bold font-mono text-[#F97316]">
                    {hideMonetaryStats ? '$ ••••' : formatMoney(stats.totalVendido)}
                  </div>
                </div>
                <div>
                  <div className="text-[#475569] dark:text-slate-400">Ganancia fija</div>
                  <div className="text-sm font-bold font-mono text-[#064E3B] dark:text-emerald-300">
                    {hideMonetaryStats ? '$ ••••' : formatMoney(stats.totalComision)}
                  </div>
                </div>
                {waDigits.length >= 7 && (
                  <div className="col-span-2 pt-1.5 border-t border-slate-200 dark:border-emerald-900/60">
                    <a
                      href={`https://wa.me/${waDigits}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold hover:underline"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>WhatsApp: {m.whatsapp}</span>
                    </a>
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {/* Modal: Habilitar / Editar Miembro con Google */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/55 dark:bg-black/75 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/70 w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-emerald-900/60 pb-3">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-[#064E3B] dark:text-emerald-400" />
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {editing ? 'Editar Miembro del Equipo' : 'Habilitar Acceso con Google'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-2 text-slate-400 hover:text-slate-800 rounded-xl cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">
                  {error}
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Correo de Google *
                </label>
                <input
                  type="email"
                  required
                  disabled={Boolean(editing)}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="vendedor@gmail.com"
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-xl disabled:opacity-60"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Nombre completo *
                </label>
                <input
                  type="text"
                  required
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  placeholder="Ej. Lucas Herrera"
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-xl"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Rol en el negocio *
                  </label>
                  <select
                    value={rol}
                    onChange={(e) => setRol(e.target.value as 'admin' | 'vendedor')}
                    className="w-full min-h-[42px] px-3 py-2 text-sm bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-xl"
                  >
                    <option value="vendedor">
                      Vendedor ({negocio.vendedoresUtilizados}/{negocio.maxVendedores})
                    </option>
                    <option value="admin">
                      Admin / Dueño ({negocio.adminsUtilizados}/{negocio.maxAdmins})
                    </option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    WhatsApp
                  </label>
                  <input
                    type="tel"
                    value={whatsapp}
                    onChange={(e) => setWhatsapp(e.target.value)}
                    placeholder="54911..."
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-xl"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={activo}
                  onChange={(e) => setActivo(e.target.checked)}
                  className="w-4 h-4 accent-[#064E3B]"
                />
                <span>Cuenta activa (ocupa 1 lugar del cupo)</span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[42px] px-4 py-2 text-xs font-semibold text-[#475569] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[42px] px-5 py-2 text-sm font-bold bg-[#F97316] hover:bg-[#EA580C] text-white rounded-2xl cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'Guardando...' : 'Guardar Acceso'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(toDelete)}
        title="Revocar acceso del equipo"
        description={`¿Seguro que deseas eliminar a "${toDelete?.nombre || ''}" (${toDelete?.email || ''}) de ${negocio.nombreComercio}? Liberará su cupo inmediatamente.`}
        confirmLabel="Revocar acceso"
        cancelLabel="Cancelar"
        variant="danger"
        onCancel={() => setToDelete(null)}
        onConfirm={() => {
          if (toDelete) {
            void onRemoveMiembro(toDelete);
            setToDelete(null);
          }
        }}
      />
    </div>
  );
}
