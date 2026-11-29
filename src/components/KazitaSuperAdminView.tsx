import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Building2,
  CalendarPlus,
  Clock,
  EyeOff,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Store,
  Trash2,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import type { Negocio, PlataformaConfig, SuperUsuarioSection } from '../types';
import { KAZITA_APP_VERSION } from '../types';
import {
  getDaysRemaining,
  getExpiringSoonNegocios,
  isLicenseExpiringSoon,
  type SaveNegocioInput,
} from '../services/kazitaGovernanceService';
import { ConfirmDialog } from './ConfirmDialog';

interface KazitaSuperAdminViewProps {
  section: SuperUsuarioSection;
  onChangeSection: (section: SuperUsuarioSection) => void;
  superEmail?: string;
  negocios: Negocio[];
  plataformaConfig: PlataformaConfig;
  loading?: boolean;
  onSaveNegocio: (input: SaveNegocioInput) => Promise<void> | void;
  onDeleteNegocio: (negocioId: string) => Promise<void> | void;
  onSavePlataformaConfig: (
    patch: Omit<PlataformaConfig, 'id' | 'updatedBy' | 'updatedAtMs'>
  ) => Promise<void> | void;
  onEnterOwnStore: (negocio: Negocio) => void;
}

export function KazitaSuperAdminView({
  section,
  onChangeSection,
  superEmail = 'elizondoleon7@gmail.com',
  negocios,
  plataformaConfig,
  loading = false,
  onSaveNegocio,
  onDeleteNegocio,
  onSavePlataformaConfig,
  onEnterOwnStore,
}: KazitaSuperAdminViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingNegocio, setEditingNegocio] = useState<Negocio | null>(null);
  const [isOwnStoreModal, setIsOwnStoreModal] = useState(false);
  const [negocioToDelete, setNegocioToDelete] = useState<Negocio | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Negocio Form state
  const [nombreComercio, setNombreComercio] = useState('');
  const [duenoEmail, setDuenoEmail] = useState('');
  const [maxAdmins, setMaxAdmins] = useState('1');
  const [maxVendedores, setMaxVendedores] = useState('3');
  const [diasHabilitados, setDiasHabilitados] = useState('30');
  const [maxHorasOffline, setMaxHorasOffline] = useState('24');
  const [bloqueado, setBloqueado] = useState(false);
  const [motivoBloqueo, setMotivoBloqueo] = useState('');

  // Global App Update Policy state
  const [versionMinima, setVersionMinima] = useState(plataformaConfig.versionMinima);
  const [avisoActivo, setAvisoActivo] = useState(plataformaConfig.avisoActivo);
  const [avisoTitulo, setAvisoTitulo] = useState(plataformaConfig.avisoTitulo);
  const [avisoMensaje, setAvisoMensaje] = useState(plataformaConfig.avisoMensaje);
  const [bloqueoPorActualizacion, setBloqueoPorActualizacion] = useState(
    plataformaConfig.bloqueoPorActualizacion
  );
  const [savingUpdateCfg, setSavingUpdateCfg] = useState(false);

  const clientNegocios = useMemo(
    () => negocios.filter((n) => !n.esTiendaPropiaSuperUsuario),
    [negocios]
  );

  const ownStores = useMemo(
    () => negocios.filter((n) => Boolean(n.esTiendaPropiaSuperUsuario)),
    [negocios]
  );

  const expiringSoonClients = useMemo(
    () => getExpiringSoonNegocios(clientNegocios, 3),
    [clientNegocios]
  );

  const summary = useMemo(() => {
    const totalNegocios = clientNegocios.length;
    const totalAdminsHabilitados = clientNegocios.reduce((acc, n) => acc + n.maxAdmins, 0);
    const totalAdminsUsados = clientNegocios.reduce((acc, n) => acc + n.adminsUtilizados, 0);
    const totalVendedoresHabilitados = clientNegocios.reduce((acc, n) => acc + n.maxVendedores, 0);
    const totalVendedoresUsados = clientNegocios.reduce(
      (acc, n) => acc + n.vendedoresUtilizados,
      0
    );
    const bloqueadosOVencidos = clientNegocios.filter(
      (n) => n.bloqueado || getDaysRemaining(n.fechaVencimientoMs) <= 0
    ).length;

    return {
      totalNegocios,
      totalAdminsHabilitados,
      totalAdminsUsados,
      totalVendedoresHabilitados,
      totalVendedoresUsados,
      bloqueadosOVencidos,
    };
  }, [clientNegocios]);

  const openNewNegocio = () => {
    setEditingNegocio(null);
    setIsOwnStoreModal(false);
    setNombreComercio('');
    setDuenoEmail('');
    setMaxAdmins('1');
    setMaxVendedores('3');
    setDiasHabilitados('30');
    setMaxHorasOffline('24');
    setBloqueado(false);
    setMotivoBloqueo('');
    setErrorMsg(null);
    setModalOpen(true);
  };

  const openNewOwnStore = () => {
    setEditingNegocio(null);
    setIsOwnStoreModal(true);
    setNombreComercio('');
    setDuenoEmail(superEmail.toLowerCase());
    setMaxAdmins('2');
    setMaxVendedores('5');
    setDiasHabilitados('365');
    setMaxHorasOffline('72');
    setBloqueado(false);
    setMotivoBloqueo('');
    setErrorMsg(null);
    setModalOpen(true);
  };

  const openEditNegocio = (n: Negocio) => {
    setEditingNegocio(n);
    setIsOwnStoreModal(Boolean(n.esTiendaPropiaSuperUsuario));
    setNombreComercio(n.nombreComercio);
    setDuenoEmail(n.duenoPrincipalEmail);
    setMaxAdmins(String(n.maxAdmins));
    setMaxVendedores(String(n.maxVendedores));
    setDiasHabilitados(String(getDaysRemaining(n.fechaVencimientoMs)));
    setMaxHorasOffline(String(n.maxHorasOffline));
    setBloqueado(n.bloqueado);
    setMotivoBloqueo(n.motivoBloqueo || '');
    setErrorMsg(null);
    setModalOpen(true);
  };

  const handleSaveNegocioSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const dias = Math.max(0, parseInt(diasHabilitados, 10) || 0);
    const now = Date.now();
    try {
      setBusyId(editingNegocio?.id || 'new');
      await onSaveNegocio({
        id: editingNegocio?.id,
        nombreComercio: nombreComercio.trim(),
        duenoPrincipalEmail: (isOwnStoreModal ? superEmail : duenoEmail).trim().toLowerCase(),
        esTiendaPropiaSuperUsuario: isOwnStoreModal,
        maxAdmins: Math.max(1, parseInt(maxAdmins, 10) || 1),
        maxVendedores: Math.max(0, parseInt(maxVendedores, 10) || 0),
        diasHabilitados: dias,
        fechaInicioMs: now,
        fechaVencimientoMs: now + dias * 86_400_000,
        bloqueado,
        motivoBloqueo: motivoBloqueo.trim(),
        maxHorasOffline: Math.max(1, parseInt(maxHorasOffline, 10) || 24),
        adminsUtilizados: editingNegocio?.adminsUtilizados ?? 1,
        vendedoresUtilizados: editingNegocio?.vendedoresUtilizados ?? 0,
        createdAtMs: editingNegocio?.createdAtMs,
      });
      setModalOpen(false);
      setFeedback(
        isOwnStoreModal
          ? 'Tienda propia guardada correctamente.'
          : 'Licencia y cupos del negocio actualizados.'
      );
      setTimeout(() => setFeedback(null), 2500);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo guardar el negocio.');
    } finally {
      setBusyId(null);
    }
  };

  const handleQuickAdjustDays = async (n: Negocio, deltaDays: number) => {
    const baseMs = Math.max(Date.now(), n.fechaVencimientoMs);
    const nextExp = deltaDays === 0 ? Date.now() - 1000 : baseMs + deltaDays * 86_400_000;
    const nextDias = Math.max(0, Math.ceil((nextExp - n.fechaInicioMs) / 86_400_000));
    setBusyId(n.id);
    try {
      await onSaveNegocio({
        ...n,
        diasHabilitados: nextDias,
        fechaVencimientoMs: Math.max(n.fechaInicioMs, nextExp),
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleBlock = async (n: Negocio) => {
    setBusyId(n.id);
    try {
      await onSaveNegocio({
        ...n,
        bloqueado: !n.bloqueado,
        motivoBloqueo: !n.bloqueado
          ? n.motivoBloqueo || 'Cuenta suspendida por administración de Kazita.'
          : '',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleSetOfflineLimit = async (n: Negocio, hours: number) => {
    setBusyId(n.id);
    try {
      await onSaveNegocio({
        ...n,
        maxHorasOffline: hours,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveUpdatePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingUpdateCfg(true);
    try {
      await onSavePlataformaConfig({
        versionMinima: versionMinima.trim() || KAZITA_APP_VERSION,
        avisoActivo,
        avisoTitulo: avisoTitulo.trim() || 'Actualización disponible en Kazita',
        avisoMensaje:
          avisoMensaje.trim() || 'Por favor actualiza la aplicación para continuar operando.',
        bloqueoPorActualizacion,
      });
      setFeedback('Política de actualización enviada a todas las tiendas.');
      setTimeout(() => setFeedback(null), 3000);
    } finally {
      setSavingUpdateCfg(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header + Section Switcher */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#064E3B] dark:text-emerald-300">
            <ShieldCheck className="w-4 h-4 text-[#F97316]" />
            <span>Consola de Super Usuario · Kazita</span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-slate-100">
            {section === 'licencias'
              ? 'Licencias de Clientes y Actualizaciones'
              : 'Mis Tiendas Propias'}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            role="tablist"
            aria-label="Secciones de Super Usuario"
            className="inline-flex items-center p-1 bg-slate-200/80 dark:bg-[#0E1E19] border border-slate-300/60 dark:border-emerald-900/60 rounded-2xl"
          >
            <button
              type="button"
              role="tab"
              aria-selected={section === 'licencias'}
              onClick={() => onChangeSection('licencias')}
              className={`min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-xl transition-colors cursor-pointer ${
                section === 'licencias'
                  ? 'bg-[#064E3B] text-white'
                  : 'text-[#475569] dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Licencias de Clientes ({clientNegocios.length})</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={section === 'mis_tiendas'}
              onClick={() => onChangeSection('mis_tiendas')}
              className={`min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-xl transition-colors cursor-pointer ${
                section === 'mis_tiendas'
                  ? 'bg-[#064E3B] text-white'
                  : 'text-[#475569] dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Store className="w-3.5 h-3.5 text-[#F97316]" />
              <span>Mis Tiendas ({ownStores.length})</span>
            </button>
          </div>

          <button
            type="button"
            onClick={section === 'mis_tiendas' ? openNewOwnStore : openNewNegocio}
            className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold bg-[#F97316] hover:bg-[#EA580C] text-white rounded-2xl shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>
              {section === 'mis_tiendas'
                ? 'Crear Nueva Tienda'
                : 'Habilitar Nuevo Dueño / Negocio'}
            </span>
          </button>
        </div>
      </div>

      {feedback && (
        <div className="bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-100 text-xs font-semibold rounded-2xl px-4 py-3">
          {feedback}
        </div>
      )}

      {section === 'mis_tiendas' ? (
        <section className="space-y-5">
          <div className="bg-[#064E3B] dark:bg-[#052920] text-white rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-white/12 flex items-center justify-center shrink-0">
                <Store className="w-5 h-5 text-[#F97316]" />
              </div>
              <div className="space-y-1">
                <h2 className="text-sm font-bold text-white">
                  Operación Independiente de Tus Propias Tiendas
                </h2>
                <p className="text-xs text-emerald-100/90 leading-relaxed max-w-3xl">
                  Crea y administra tus propias sucursales por separado (stock, ventas, encargos,
                  catálogo en vivo y vendedores) sin mezclarte con las tiendas de tus clientes.
                </p>
              </div>
            </div>
          </div>

          {ownStores.length === 0 ? (
            <div className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-3xl p-10 text-center space-y-3">
              <Store className="w-9 h-9 text-[#064E3B] dark:text-emerald-400 mx-auto" />
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Aún no creaste ninguna tienda propia
                </h3>
                <p className="text-xs text-[#475569] dark:text-slate-400 max-w-md mx-auto">
                  Crea tu primera tienda personal para gestionar tu propio inventario, equipo de
                  ventas y catálogo en vivo.
                </p>
              </div>
              <button
                type="button"
                onClick={openNewOwnStore}
                className="min-h-[42px] inline-flex items-center gap-2 px-5 py-2 text-xs font-bold bg-[#F97316] hover:bg-[#EA580C] text-white rounded-2xl cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Crear Mi Primera Tienda</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {ownStores.map((storeItem) => (
                <article
                  key={storeItem.id}
                  className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-3xl p-5 flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#064E3B] dark:text-emerald-300">
                        <Store className="w-3.5 h-3.5 text-[#F97316]" />
                        <span>Tienda Propia</span>
                      </span>
                      <h3 className="text-lg font-extrabold text-slate-900 dark:text-slate-100 truncate">
                        {storeItem.nombreComercio}
                      </h3>
                      <div className="text-xs font-mono text-[#475569] dark:text-slate-400 truncate">
                        Dueño: {storeItem.duenoPrincipalEmail}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditNegocio(storeItem)}
                        aria-label={`Editar ${storeItem.nombreComercio}`}
                        className="p-2 rounded-xl text-slate-500 hover:text-[#064E3B] hover:bg-slate-100 dark:hover:bg-emerald-950 cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setNegocioToDelete(storeItem)}
                        aria-label={`Eliminar ${storeItem.nombreComercio}`}
                        className="p-2 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 bg-[#F3F4F6] dark:bg-[#071310] rounded-2xl p-3.5 text-xs">
                    <div>
                      <div className="text-[#475569] dark:text-slate-400">Admins habilitados</div>
                      <div className="font-mono font-bold text-slate-900 dark:text-slate-100">
                        {storeItem.adminsUtilizados} / {storeItem.maxAdmins}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#475569] dark:text-slate-400">Vendedores habilitados</div>
                      <div className="font-mono font-bold text-[#F97316]">
                        {storeItem.vendedoresUtilizados} / {storeItem.maxVendedores}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onEnterOwnStore(storeItem)}
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-bold bg-[#F97316] hover:bg-[#EA580C] text-white rounded-2xl transition-colors cursor-pointer"
                  >
                    <span>Administrar Tienda</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </article>
              ))}
            </div>
          )}
        </section>
      ) : (
        <>
          {/* 3-Day Proactive Expiration Alert Banner */}
          {expiringSoonClients.length > 0 && (
            <section
              role="alert"
              className="bg-amber-50 dark:bg-amber-950/45 border border-amber-300 dark:border-amber-800/80 rounded-3xl p-5 space-y-3"
            >
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-2xl bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5 text-[#F97316]" />
                </div>
                <div className="space-y-0.5">
                  <h2 className="text-sm font-bold text-amber-950 dark:text-amber-100">
                    Alerta de Renovación: {expiringSoonClients.length}{' '}
                    {expiringSoonClients.length === 1
                      ? 'negocio vence en los próximos 3 días'
                      : 'negocios vencen en los próximos 3 días'}
                  </h2>
                  <p className="text-xs text-amber-900/85 dark:text-amber-200/85">
                    Renueva los días habilitados con un toque antes de que el acceso quede
                    suspendido automáticamente.
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                {expiringSoonClients.map((n) => {
                  const daysLeft = getDaysRemaining(n.fechaVencimientoMs);
                  const isBusy = busyId === n.id;
                  return (
                    <div
                      key={n.id}
                      className="bg-white dark:bg-[#0E1E19] border border-amber-200 dark:border-amber-900/60 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                          {n.nombreComercio}
                        </div>
                        <div className="text-xs text-amber-800 dark:text-amber-300 font-semibold">
                          Vence en {daysLeft} {daysLeft === 1 ? 'día' : 'días'} ·{' '}
                          <span className="font-mono font-normal text-[#475569] dark:text-slate-400">
                            {n.duenoPrincipalEmail}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleQuickAdjustDays(n, 7)}
                          className="min-h-[36px] px-3 py-1.5 text-xs font-mono font-bold bg-amber-100 hover:bg-amber-200 text-amber-950 rounded-xl cursor-pointer disabled:opacity-50"
                        >
                          +7d
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleQuickAdjustDays(n, 30)}
                          className="min-h-[36px] px-3.5 py-1.5 text-xs font-mono font-bold bg-[#F97316] hover:bg-[#EA580C] text-white rounded-xl cursor-pointer disabled:opacity-50"
                        >
                          Renovar +30d
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Zero-Knowledge Privacy Shield Banner */}
          <section className="bg-[#064E3B] dark:bg-[#052920] text-white rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-white/12 flex items-center justify-center shrink-0">
                <EyeOff className="w-5 h-5 text-[#F97316]" />
              </div>
              <div className="space-y-1">
                <h2 className="text-sm font-bold text-white">
                  Privacidad Cero-Conocimiento de Negocios Activa
                </h2>
                <p className="text-xs text-emerald-100/90 leading-relaxed max-w-3xl">
                  Como Super Usuario solo puedes ver y administrar cupos de administradores/vendedores
                  habilitados vs. utilizados, días de licencia, bloqueo de cuenta, tolerancia offline y
                  actualizaciones.{' '}
                  <span className="font-bold text-white">
                    No tienes acceso a ventas, precios, costos, stock ni ganancias
                  </span>{' '}
                  de ningún comercio cliente.
                </p>
              </div>
            </div>
          </section>

          {/* Platform Quota Metrics (NO financial or store operational data) */}
          <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-3xl p-5 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-medium text-[#475569] dark:text-slate-400">
                <span>Negocios Clientes</span>
                <Building2 className="w-4 h-4 text-[#064E3B] dark:text-emerald-400" />
              </div>
              <div className="text-2xl font-extrabold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {summary.totalNegocios}
              </div>
              <div className="text-xs text-[#475569] dark:text-slate-400">
                Cuentas registradas por correo Google
              </div>
            </div>

            <div className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-3xl p-5 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-medium text-[#475569] dark:text-slate-400">
                <span>Admins / Dueños (Uso vs Cupo)</span>
                <ShieldCheck className="w-4 h-4 text-[#064E3B] dark:text-emerald-400" />
              </div>
              <div className="text-2xl font-extrabold font-mono tabular-nums text-[#064E3B] dark:text-emerald-300">
                {summary.totalAdminsUsados} / {summary.totalAdminsHabilitados}
              </div>
              <div className="text-xs text-[#475569] dark:text-slate-400">
                Administradores activos sobre habilitados
              </div>
            </div>

            <div className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-3xl p-5 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-medium text-[#475569] dark:text-slate-400">
                <span>Vendedores (Uso vs Cupo)</span>
                <Users className="w-4 h-4 text-[#F97316]" />
              </div>
              <div className="text-2xl font-extrabold font-mono tabular-nums text-[#F97316]">
                {summary.totalVendedoresUsados} / {summary.totalVendedoresHabilitados}
              </div>
              <div className="text-xs text-[#475569] dark:text-slate-400">
                Vendedores activos sobre cupo asignado
              </div>
            </div>

            <div className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-3xl p-5 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-medium text-[#475569] dark:text-slate-400">
                <span>Bloqueadas o Vencidas</span>
                <ShieldAlert className="w-4 h-4 text-amber-600" />
              </div>
              <div className="text-2xl font-extrabold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {summary.bloqueadosOVencidos}
              </div>
              <div className="text-xs text-[#475569] dark:text-slate-400">
                Requieren desbloqueo o renovación de días
              </div>
            </div>
          </section>

          {/* Negocios List */}
          <section className="space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Negocios Clientes y Cupos Asignados
            </h2>

            {loading ? (
              <div className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-3xl p-10 text-center text-sm text-[#475569]">
                Cargando licencias de negocios...
              </div>
            ) : clientNegocios.length === 0 ? (
              <div className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-3xl p-10 text-center text-sm text-[#475569] space-y-2">
                <Building2 className="w-8 h-8 text-slate-400 mx-auto" />
                <p>Aún no habilitaste ningún dueño cliente. Crea el primer negocio con su correo Google.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {clientNegocios.map((n) => {
                  const daysLeft = getDaysRemaining(n.fechaVencimientoMs);
                  const expired = daysLeft <= 0;
                  const expiringSoon = isLicenseExpiringSoon(n, 3);
                  const adminPct = Math.min(100, Math.round((n.adminsUtilizados / Math.max(1, n.maxAdmins)) * 100));
                  const vendPct =
                    n.maxVendedores > 0
                      ? Math.min(100, Math.round((n.vendedoresUtilizados / n.maxVendedores) * 100))
                      : 0;
                  const isBusy = busyId === n.id;

                  return (
                    <article
                      key={n.id}
                      className={`bg-white dark:bg-[#0E1E19] border rounded-3xl p-5 space-y-4 ${
                        n.bloqueado || expired
                          ? 'border-red-300 dark:border-red-900/70'
                          : expiringSoon
                            ? 'border-amber-400 dark:border-amber-700'
                            : 'border-slate-200 dark:border-emerald-900/60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 text-xs font-semibold">
                            <span
                              className={`w-2.5 h-2.5 rounded-full ${
                                n.bloqueado
                                  ? 'bg-red-600'
                                  : expired || expiringSoon
                                    ? 'bg-amber-500'
                                    : 'bg-emerald-600'
                              }`}
                            />
                            <span
                              className={
                                n.bloqueado
                                  ? 'text-red-700 dark:text-red-400'
                                  : expired || expiringSoon
                                    ? 'text-amber-700 dark:text-amber-400'
                                    : 'text-emerald-700 dark:text-emerald-400'
                              }
                            >
                              {n.bloqueado
                                ? 'Cuenta Bloqueada'
                                : expired
                                  ? 'Suscripción Vencida'
                                  : expiringSoon
                                    ? `Por vencer · ${daysLeft} ${daysLeft === 1 ? 'día restante' : 'días restantes'}`
                                    : `Activa · ${daysLeft} días restantes`}
                            </span>
                          </div>

                          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                            {n.nombreComercio}
                          </h3>
                          <div className="text-xs font-mono text-[#475569] dark:text-slate-400 truncate">
                            Dueño Google: {n.duenoPrincipalEmail}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditNegocio(n)}
                            aria-label={`Editar ${n.nombreComercio}`}
                            className="p-2 rounded-xl text-slate-500 hover:text-[#064E3B] hover:bg-slate-100 dark:hover:bg-emerald-950 cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setNegocioToDelete(n)}
                            aria-label={`Eliminar ${n.nombreComercio}`}
                            className="p-2 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Quotas: Admins Used / Enabled & Vendedores Used / Enabled */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#F3F4F6] dark:bg-[#071310] rounded-2xl p-3.5">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-[#475569] dark:text-slate-400">Admins / Dueños</span>
                            <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                              {n.adminsUtilizados} / {n.maxAdmins}
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-200 dark:bg-emerald-950 overflow-hidden">
                            <div
                              className="h-full bg-[#064E3B] dark:bg-emerald-400 rounded-full"
                              style={{ width: `${adminPct}%` }}
                            />
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-[#475569] dark:text-slate-400">Vendedores</span>
                            <span className="font-mono font-bold text-[#F97316]">
                              {n.vendedoresUtilizados} / {n.maxVendedores}
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-200 dark:bg-emerald-950 overflow-hidden">
                            <div
                              className="h-full bg-[#F97316] rounded-full"
                              style={{ width: `${vendPct}%` }}
                            />
                          </div>
                        </div>
                      </div>

                      {/* Quick License Days, Offline Hours, and Lock Controls */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[#475569] dark:text-slate-400 font-medium inline-flex items-center gap-1 mr-1">
                            <CalendarPlus className="w-3.5 h-3.5" />
                            <span>Días:</span>
                          </span>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleQuickAdjustDays(n, 7)}
                            className="px-2.5 py-1 font-mono font-bold bg-slate-100 hover:bg-slate-200 dark:bg-emerald-950 rounded-lg cursor-pointer"
                          >
                            +7d
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleQuickAdjustDays(n, 30)}
                            className="px-2.5 py-1 font-mono font-bold bg-slate-100 hover:bg-slate-200 dark:bg-emerald-950 rounded-lg cursor-pointer"
                          >
                            +30d
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleQuickAdjustDays(n, 0)}
                            className="px-2.5 py-1 font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 rounded-lg cursor-pointer"
                          >
                            Vencer
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <span className="text-[#475569] dark:text-slate-400 inline-flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" />
                            <span>Offline:</span>
                          </span>
                          {[24, 48, 72].map((h) => (
                            <button
                              key={h}
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleSetOfflineLimit(n, h)}
                              className={`px-2 py-1 font-mono font-bold rounded-lg cursor-pointer ${
                                n.maxHorasOffline === h
                                  ? 'bg-[#064E3B] text-white'
                                  : 'bg-slate-100 dark:bg-emerald-950 text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              {h}h
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-100 dark:border-emerald-900/50 flex items-center justify-between gap-2">
                        <span className="text-[11px] text-[#475569] dark:text-slate-400 truncate">
                          {n.bloqueado && n.motivoBloqueo
                            ? n.motivoBloqueo
                            : `Máx. sin conexión: ${n.maxHorasOffline} hs`}
                        </span>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleToggleBlock(n)}
                          className={`min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-xl cursor-pointer shrink-0 ${
                            n.bloqueado
                              ? 'bg-[#064E3B] hover:bg-[#053D2E] text-white'
                              : 'bg-red-50 hover:bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                          }`}
                        >
                          {n.bloqueado ? (
                            <>
                              <Unlock className="w-3.5 h-3.5" />
                              <span>Desbloquear Cuenta</span>
                            </>
                          ) : (
                            <>
                              <Lock className="w-3.5 h-3.5" />
                              <span>Bloquear Cuenta</span>
                            </>
                          )}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Global App Update Notices & Forced Update Block */}
          <section className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-3xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200/80 dark:border-emerald-900/60 pb-3">
          <div className="flex items-center gap-2.5">
            <Bell className="w-5 h-5 text-[#F97316]" />
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Avisos de Actualización y Bloqueo por Versión
              </h2>
              <p className="text-xs text-[#475569] dark:text-slate-400">
                Versión actual de Kazita desplegada:{' '}
                <span className="font-mono font-bold">v{KAZITA_APP_VERSION}</span>
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSaveUpdatePolicy} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Versión mínima requerida
              </label>
              <input
                type="text"
                value={versionMinima}
                onChange={(e) => setVersionMinima(e.target.value)}
                placeholder="2.1.0"
                className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono font-bold bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-xl"
              />
              <p className="text-[11px] text-[#475569] dark:text-slate-400">
                Pon ej. <span className="font-mono">2.2.0</span> para probar el bloqueo por falta de actualización.
              </p>
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Título del aviso en la app
              </label>
              <input
                type="text"
                value={avisoTitulo}
                onChange={(e) => setAvisoTitulo(e.target.value)}
                placeholder="Nueva actualización de Kazita disponible"
                className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-xl"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Mensaje para Dueños y Vendedores
            </label>
            <textarea
              rows={2}
              value={avisoMensaje}
              onChange={(e) => setAvisoMensaje(e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-xl"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-[#F3F4F6] dark:bg-[#071310] cursor-pointer">
              <input
                type="checkbox"
                checked={avisoActivo}
                onChange={(e) => setAvisoActivo(e.target.checked)}
                className="w-4 h-4 mt-0.5 accent-[#064E3B]"
              />
              <div className="text-xs space-y-0.5">
                <div className="font-bold text-slate-900 dark:text-slate-100">
                  Mostrar aviso de actualización en la app
                </div>
                <div className="text-[#475569] dark:text-slate-400">
                  Muestra un banner superior sin interrumpir las ventas.
                </div>
              </div>
            </label>

            <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-red-50/70 dark:bg-red-950/30 border border-red-200/70 dark:border-red-900/50 cursor-pointer">
              <input
                type="checkbox"
                checked={bloqueoPorActualizacion}
                onChange={(e) => setBloqueoPorActualizacion(e.target.checked)}
                className="w-4 h-4 mt-0.5 accent-red-600"
              />
              <div className="text-xs space-y-0.5">
                <div className="font-bold text-red-800 dark:text-red-300 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>Bloquear si la app no está actualizada</span>
                </div>
                <div className="text-red-700/80 dark:text-red-300/80">
                  Bloquea el acceso a versiones menores a {versionMinima || KAZITA_APP_VERSION}.
                </div>
              </div>
            </label>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingUpdateCfg}
              className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold bg-[#064E3B] hover:bg-[#053D2E] text-white rounded-2xl cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className="w-4 h-4" />
              <span>{savingUpdateCfg ? 'Publicando...' : 'Aplicar Política de Actualización'}</span>
            </button>
          </div>
        </form>
      </section>
        </>
      )}

      {/* Modal: Habilitar / Editar Negocio */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 dark:bg-black/75 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/70 w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl p-6 space-y-4 shadow-2xl max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-emerald-900/60 pb-3">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {editingNegocio ? 'Editar Licencia de Negocio' : 'Habilitar Nuevo Dueño / Negocio'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-2 text-slate-400 hover:text-slate-800 rounded-xl cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveNegocioSubmit} className="space-y-4">
              {errorMsg && (
                <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">
                  {errorMsg}
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Nombre comercial del negocio *
                </label>
                <input
                  type="text"
                  required
                  value={nombreComercio}
                  onChange={(e) => setNombreComercio(e.target.value)}
                  placeholder="Ej. Almacén El Paso"
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-xl"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Correo Google del Dueño Principal *
                </label>
                <input
                  type="email"
                  required
                  value={duenoEmail}
                  onChange={(e) => setDuenoEmail(e.target.value)}
                  placeholder="dueno@gmail.com"
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-xl"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Cupo Admins / Dueños *
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    required
                    value={maxAdmins}
                    onChange={(e) => setMaxAdmins(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono font-bold bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-xl"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Cupo Vendedores *
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="500"
                    required
                    value={maxVendedores}
                    onChange={(e) => setMaxVendedores(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono font-bold text-[#F97316] bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-xl"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Días habilitados *
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="3650"
                    required
                    value={diasHabilitados}
                    onChange={(e) => setDiasHabilitados(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono font-bold bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-xl"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Máx. horas sin conexión *
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="720"
                    required
                    value={maxHorasOffline}
                    onChange={(e) => setMaxHorasOffline(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono font-bold bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-xl"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={bloqueado}
                  onChange={(e) => setBloqueado(e.target.checked)}
                  className="w-4 h-4 accent-red-600"
                />
                <span>Bloquear esta cuenta inmediatamente</span>
              </label>

              {bloqueado && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Motivo del bloqueo (visible al usuario)
                  </label>
                  <input
                    type="text"
                    value={motivoBloqueo}
                    onChange={(e) => setMotivoBloqueo(e.target.value)}
                    placeholder="Ej. Pago pendiente o revisión administrativa"
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-xl"
                  />
                </div>
              )}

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
                  disabled={busyId !== null}
                  className="min-h-[42px] px-5 py-2 text-sm font-bold bg-[#F97316] hover:bg-[#EA580C] text-white rounded-2xl cursor-pointer disabled:opacity-50"
                >
                  {editingNegocio ? 'Guardar Licencia' : 'Habilitar Negocio'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(negocioToDelete)}
        title="Eliminar licencia de negocio"
        description={`¿Seguro que deseas revocar y eliminar la licencia de "${negocioToDelete?.nombreComercio || ''}"?`}
        confirmLabel="Eliminar licencia"
        cancelLabel="Cancelar"
        variant="danger"
        onCancel={() => setNegocioToDelete(null)}
        onConfirm={() => {
          if (negocioToDelete) {
            void onDeleteNegocio(negocioToDelete.id);
            setNegocioToDelete(null);
          }
        }}
      />
    </div>
  );
}
