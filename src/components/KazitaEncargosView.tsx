import { useMemo, useState } from 'react';
import {
  BookUser,
  CheckCircle2,
  ClipboardList,
  MessageCircle,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  Wallet,
  X,
} from 'lucide-react';
import type {
  Cliente,
  Encargo,
  EstadoEncargo,
  KazitaRole,
  Producto,
  Vendedor,
} from '../types';
import type { CreateEncargoPayload, SaveClientePayload } from '../services/kazitaStore';
import { formatMoney } from '../utils/currency';
import { normalizeWhatsappDigits } from '../services/firestoreService';
import { ConfirmDialog } from './ConfirmDialog';

interface KazitaEncargosViewProps {
  role: KazitaRole;
  storeName: string;
  encargos: Encargo[];
  clientes: Cliente[];
  productos: Producto[];
  vendedores: Vendedor[];
  activeVendedor: Vendedor | null;
  onCrearEncargo: (payload: CreateEncargoPayload) => Encargo;
  onActualizarEncargo: (
    encargoId: string,
    patch: {
      montoSena?: number;
      estado?: EstadoEncargo;
      notaConsulta?: string;
      aprobadoAdmin?: boolean;
    }
  ) => void;
  onSaveCliente: (input: SaveClientePayload) => Cliente;
  onDeleteCliente: (clienteId: string) => void;
  preselectProductId?: string | null;
  onClearPreselect?: () => void;
}

const ESTADO_META: Record<
  EstadoEncargo,
  { label: string; colorClass: string; dotClass: string }
> = {
  pendiente_sena: {
    label: 'Pendiente de seña',
    colorClass: 'text-amber-700 dark:text-amber-400',
    dotClass: 'bg-amber-500',
  },
  senado_consulta: {
    label: 'Señado / En consulta con admin',
    colorClass: 'text-[#064E3B] dark:text-emerald-300',
    dotClass: 'bg-[#064E3B] dark:bg-emerald-400',
  },
  listo_entregar: {
    label: 'Listo para entregar',
    colorClass: 'text-blue-700 dark:text-blue-400',
    dotClass: 'bg-blue-600',
  },
  completado: {
    label: 'Completado',
    colorClass: 'text-emerald-700 dark:text-emerald-400',
    dotClass: 'bg-emerald-600',
  },
  cancelado: {
    label: 'Cancelado',
    colorClass: 'text-slate-500 dark:text-slate-400',
    dotClass: 'bg-slate-400',
  },
};

export function KazitaEncargosView({
  role,
  storeName,
  encargos,
  clientes,
  productos,
  vendedores,
  activeVendedor,
  onCrearEncargo,
  onActualizarEncargo,
  onSaveCliente,
  onDeleteCliente,
  preselectProductId,
  onClearPreselect,
}: KazitaEncargosViewProps) {
  const isAdmin = role === 'admin';
  const [viewMode, setViewMode] = useState<'encargos' | 'clientes'>('encargos');
  const [filterEstado, setFilterEstado] = useState<'todos' | EstadoEncargo>('todos');
  const [newModalOpen, setNewModalOpen] = useState(Boolean(preselectProductId));
  const [editingEncargo, setEditingEncargo] = useState<Encargo | null>(null);
  const [draftSena, setDraftSena] = useState('0');
  const [draftNota, setDraftNota] = useState('');
  const [encargoToComplete, setEncargoToComplete] = useState<Encargo | null>(null);

  // Customer Agenda states
  const [clienteSearch, setClienteSearch] = useState('');
  const [clienteModalOpen, setClienteModalOpen] = useState(false);
  const [editingCliente, setEditingCliente] = useState<Cliente | null>(null);
  const [cliNombre, setCliNombre] = useState('');
  const [cliTelefono, setCliTelefono] = useState('');
  const [cliEmail, setCliEmail] = useState('');
  const [cliNotas, setCliNotas] = useState('');
  const [cliVendedorId, setCliVendedorId] = useState(activeVendedor?.id || vendedores[0]?.id || '');
  const [clienteToDelete, setClienteToDelete] = useState<Cliente | null>(null);

  const encargableProductos = useMemo(
    () =>
      productos.filter(
        (p) => p.activo && (p.stock > 0 || p.permitirEncargoSinStock !== false)
      ),
    [productos]
  );

  const defaultOutOfStockId =
    (preselectProductId &&
      encargableProductos.some((p) => p.id === preselectProductId) &&
      preselectProductId) ||
    encargableProductos.find((p) => p.stock === 0)?.id ||
    encargableProductos[0]?.id ||
    '';

  const [newProdId, setNewProdId] = useState(defaultOutOfStockId);
  const [newQty, setNewQty] = useState(1);
  const [selectedClienteId, setSelectedClienteId] = useState('');
  const [newCliente, setNewCliente] = useState('');
  const [newTelefono, setNewTelefono] = useState('');
  const [newSena, setNewSena] = useState('0');
  const [newNota, setNewNota] = useState('');

  if (preselectProductId && onClearPreselect) {
    setTimeout(() => {
      setNewProdId(preselectProductId);
      onClearPreselect();
    }, 0);
  }

  const cashboxMetrics = useMemo(() => {
    const activos = encargos.filter(
      (e) => e.estado !== 'completado' && e.estado !== 'cancelado'
    );
    const senasActivasCaja = activos.reduce((acc, e) => acc + e.montoSena, 0);
    const saldoPorCobrar = activos.reduce(
      (acc, e) => acc + Math.max(0, e.totalEncargo - e.montoSena),
      0
    );
    const pendientesSena = activos.filter((e) => e.estado === 'pendiente_sena').length;
    const esperandoAprobacion = activos.filter(
      (e) => e.estado === 'senado_consulta' && !e.aprobadoAdmin
    ).length;

    return {
      activosCount: activos.length,
      senasActivasCaja,
      saldoPorCobrar,
      pendientesSena,
      esperandoAprobacion,
    };
  }, [encargos]);

  const prodMap = useMemo(
    () => new Map(productos.map((p) => [p.id, p])),
    [productos]
  );

  const clienteMap = useMemo(
    () => new Map(clientes.map((c) => [c.id, c])),
    [clientes]
  );

  const filteredEncargos = useMemo(() => {
    if (filterEstado === 'todos') return encargos;
    return encargos.filter((e) => e.estado === filterEstado);
  }, [encargos, filterEstado]);

  const filteredClientes = useMemo(() => {
    const q = clienteSearch.trim().toLowerCase();
    if (!q) return clientes;
    return clientes.filter(
      (c) =>
        c.nombre.toLowerCase().includes(q) ||
        c.telefono.toLowerCase().includes(q) ||
        (c.email || '').toLowerCase().includes(q) ||
        (c.notas || '').toLowerCase().includes(q)
    );
  }, [clientes, clienteSearch]);

  const openClienteModal = (cliente?: Cliente) => {
    if (cliente) {
      setEditingCliente(cliente);
      setCliNombre(cliente.nombre);
      setCliTelefono(cliente.telefono);
      setCliEmail(cliente.email || '');
      setCliNotas(cliente.notas || '');
      setCliVendedorId(cliente.vendedorAsignadoId || activeVendedor?.id || vendedores[0]?.id || '');
    } else {
      setEditingCliente(null);
      setCliNombre('');
      setCliTelefono('');
      setCliEmail('');
      setCliNotas('');
      setCliVendedorId(activeVendedor?.id || vendedores[0]?.id || '');
    }
    setClienteModalOpen(true);
  };

  const handleSaveClienteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cliNombre.trim() || cliTelefono.trim().length < 4) return;
    onSaveCliente({
      id: editingCliente?.id,
      nombre: cliNombre,
      telefono: cliTelefono,
      email: cliEmail,
      notas: cliNotas,
      vendedorAsignadoId: cliVendedorId || undefined,
    });
    setClienteModalOpen(false);
  };

  const handleSelectAgendado = (clienteId: string) => {
    setSelectedClienteId(clienteId);
    const found = clienteMap.get(clienteId);
    if (found) {
      setNewCliente(found.nombre);
      setNewTelefono(found.telefono);
    }
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const targetProd = encargableProductos.find((p) => p.id === newProdId);
    if (!targetProd || !newCliente.trim() || !newTelefono.trim()) return;
    onCrearEncargo({
      productoId: newProdId,
      cantidad: newQty,
      clienteId: selectedClienteId || undefined,
      clienteNombre: newCliente,
      clienteTelefono: newTelefono,
      montoSena: parseFloat(newSena) || 0,
      notaConsulta: newNota,
      origen: 'manual',
      vendedorId: activeVendedor?.id,
    });
    setSelectedClienteId('');
    setNewCliente('');
    setNewTelefono('');
    setNewSena('0');
    setNewNota('');
    setNewQty(1);
    setNewModalOpen(false);
  };

  const openManageModal = (enc: Encargo) => {
    setEditingEncargo(enc);
    setDraftSena(String(enc.montoSena));
    setDraftNota(enc.notaConsulta);
  };

  const handleSaveManage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEncargo) return;
    const senaNum = Math.min(
      editingEncargo.totalEncargo,
      Math.max(0, parseFloat(draftSena) || 0)
    );
    const nextEstado: EstadoEncargo =
      editingEncargo.estado === 'pendiente_sena' && senaNum > 0
        ? 'senado_consulta'
        : editingEncargo.estado;
    onActualizarEncargo(editingEncargo.id, {
      montoSena: senaNum,
      notaConsulta: draftNota.trim(),
      estado: nextEstado,
    });
    setEditingEncargo(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            Encargos, Señas y Agenda de Clientes
          </h1>
          <p className="text-xs text-[#475569] dark:text-slate-400">
            Bandeja unificada de pedidos del catálogo en vivo y mostrador, con agenda de clientes para identificar quién realizó cada encargo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {viewMode === 'clientes' ? (
            <button
              type="button"
              onClick={() => openClienteModal()}
              className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold bg-[#064E3B] hover:bg-[#053D2E] text-white rounded-2xl shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4 text-[#F97316]" />
              <span>Agendar Cliente</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setNewModalOpen(true)}
              className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold bg-[#F97316] hover:bg-[#EA580C] text-white rounded-2xl shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Nuevo Encargo</span>
            </button>
          )}
        </div>
      </div>

      {/* Mode Switcher: Encargos vs Agenda de Clientes */}
      <div className="flex items-center gap-2 p-1 bg-slate-200/80 dark:bg-[#0E1E19] border border-slate-300/60 dark:border-emerald-900/60 rounded-2xl w-fit">
        <button
          type="button"
          onClick={() => setViewMode('encargos')}
          className={`min-h-[38px] inline-flex items-center gap-2 px-4 py-1.5 text-xs font-bold rounded-xl transition-colors cursor-pointer ${
            viewMode === 'encargos'
              ? 'bg-[#064E3B] text-white'
              : 'text-[#475569] dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <ClipboardList className="w-3.5 h-3.5 text-[#F97316]" />
          <span>Encargos ({encargos.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setViewMode('clientes')}
          className={`min-h-[38px] inline-flex items-center gap-2 px-4 py-1.5 text-xs font-bold rounded-xl transition-colors cursor-pointer ${
            viewMode === 'clientes'
              ? 'bg-[#064E3B] text-white'
              : 'text-[#475569] dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <BookUser className="w-3.5 h-3.5 text-[#F97316]" />
          <span>Agenda de Clientes ({clientes.length})</span>
        </button>
      </div>

      {/* Cashbox Separation Summary */}
      <section className="bg-[#064E3B] dark:bg-[#053D2E] text-white rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 text-xs text-emerald-200 font-medium">
              <Wallet className="w-4 h-4 text-[#F97316]" />
              <span>Señas Activas en Caja ($)</span>
            </div>
            <div className="text-2xl font-extrabold font-mono tabular-nums text-white">
              {formatMoney(cashboxMetrics.senasActivasCaja)}
            </div>
          </div>

          <div className="space-y-1">
            <div className="text-xs text-emerald-200 font-medium">
              Saldo Pendiente por Entregar
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums text-[#F97316]">
              {formatMoney(cashboxMetrics.saldoPorCobrar)}
            </div>
          </div>

          <div className="space-y-1">
            <div className="text-xs text-emerald-200 font-medium">
              Flujo Vendedor ↔ Admin
            </div>
            <div className="text-sm font-semibold text-white">
              {cashboxMetrics.pendientesSena} pendientes de seña ·{' '}
              {cashboxMetrics.esperandoAprobacion} por aprobar
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-white/15 text-xs text-emerald-100/90">
          Control de caja transparente: las señas recibidas se contabilizan en{' '}
          <span className="font-bold text-white">Caja de Señas</span> y no se mezclan con las
          ventas entregadas hasta que el encargo pasa a <span className="font-bold text-white">Completado</span>.
        </div>
      </section>

      {viewMode === 'clientes' ? (
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={clienteSearch}
                onChange={(e) => setClienteSearch(e.target.value)}
                placeholder="Buscar cliente por nombre, teléfono o nota..."
                className="w-full min-h-[42px] pl-10 pr-4 py-2 text-sm bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-2xl"
              />
            </div>
            <div className="text-xs text-[#475569] dark:text-slate-400">
              Cada nuevo encargo agenda y vincula automáticamente al cliente.
            </div>
          </div>

          {filteredClientes.length === 0 ? (
            <div className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-3xl p-12 text-center space-y-2">
              <BookUser className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-sm text-[#475569] dark:text-slate-400">
                No hay clientes agendados que coincidan con la búsqueda.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredClientes.map((cli) => {
                const waDigits = normalizeWhatsappDigits(cli.telefono);
                const cliEncargos = encargos.filter(
                  (e) =>
                    e.clienteId === cli.id ||
                    e.clienteNombre.trim().toLowerCase() === cli.nombre.trim().toLowerCase()
                );
                return (
                  <article
                    key={cli.id}
                    className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-3xl p-5 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                              {cli.nombre}
                            </h3>
                            <span className="text-[11px] font-mono font-bold text-[#064E3B] dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-lg shrink-0">
                              {Math.max(cli.totalEncargos, cliEncargos.length)} encargos
                            </span>
                          </div>
                          <div className="text-xs font-mono text-[#475569] dark:text-slate-400 mt-0.5">
                            {cli.telefono}
                            {cli.email ? ` · ${cli.email}` : ''}
                          </div>
                        </div>

                        {waDigits.length >= 7 && (
                          <a
                            href={`https://wa.me/${waDigits}?text=${encodeURIComponent(
                              `Hola ${cli.nombre}, te contactamos de ${storeName}.`
                            )}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline shrink-0"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>WhatsApp</span>
                          </a>
                        )}
                      </div>

                      {cli.vendedorAsignadoNombre && (
                        <div className="text-xs text-[#475569] dark:text-slate-400">
                          Vendedor asignado:{' '}
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {cli.vendedorAsignadoNombre}
                          </span>
                        </div>
                      )}

                      {cli.notas && (
                        <p className="text-xs text-slate-700 dark:text-slate-300 bg-[#F3F4F6] dark:bg-[#071310] rounded-2xl p-3">
                          {cli.notas}
                        </p>
                      )}
                    </div>

                    <div className="pt-2.5 border-t border-slate-100 dark:border-emerald-900/50 flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedClienteId(cli.id);
                          setNewCliente(cli.nombre);
                          setNewTelefono(cli.telefono);
                          setViewMode('encargos');
                          setNewModalOpen(true);
                        }}
                        className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[#F97316] hover:bg-[#EA580C] text-white rounded-xl cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Crear Encargo</span>
                      </button>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openClienteModal(cli)}
                          className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-emerald-950 dark:hover:bg-emerald-900 text-slate-800 dark:text-slate-100 rounded-xl cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Editar</span>
                        </button>

                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => setClienteToDelete(cli)}
                            aria-label={`Eliminar cliente ${cli.nombre}`}
                            className="min-h-[36px] inline-flex items-center justify-center px-2.5 py-1.5 text-xs font-semibold bg-red-50 hover:bg-red-100 dark:bg-red-950/50 text-red-700 dark:text-red-300 rounded-xl cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      ) : (
        <>
          {/* State Filters */}
          <div className="flex items-center gap-1.5 p-1 bg-slate-200/80 dark:bg-[#0E1E19] border border-slate-300/60 dark:border-emerald-900/60 rounded-2xl overflow-x-auto">
            {(
              [
                { id: 'todos', label: `Todos (${encargos.length})` },
                { id: 'pendiente_sena', label: 'Pendiente de seña' },
                { id: 'senado_consulta', label: 'Señado / En consulta' },
                { id: 'listo_entregar', label: 'Listo para entregar' },
                { id: 'completado', label: 'Completado' },
              ] as const
            ).map((tab) => {
              const active = filterEstado === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterEstado(tab.id)}
                  className={`min-h-[38px] px-3.5 py-1.5 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#064E3B] text-white'
                      : 'text-[#475569] dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Encargo Cards */}
      {filteredEncargos.length === 0 ? (
        <div className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-3xl p-12 text-center space-y-2">
          <ClipboardList className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm text-[#475569] dark:text-slate-400">
            No hay encargos en este estado.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredEncargos.map((enc) => {
            const meta = ESTADO_META[enc.estado];
            const saldo = Math.max(0, enc.totalEncargo - enc.montoSena);
            const waDigits = normalizeWhatsappDigits(enc.clienteTelefono);
            const prod = prodMap.get(enc.productoId);
            const isActiveEncargo =
              enc.estado !== 'completado' && enc.estado !== 'cancelado';
            const isRestocked = isActiveEncargo && Boolean(prod && prod.stock > 0);
            const waMsg = encodeURIComponent(
              `Hola ${enc.clienteNombre}, te escribimos de ${storeName} por tu encargo de ${enc.cantidad}x ${enc.productoNombre}.`
            );
            const restockMsg = encodeURIComponent(
              `Hola ${enc.clienteNombre}, ¡buenas noticias de ${storeName}! Ya ingresó nuevamente stock de ${enc.productoNombre} (pediste ${enc.cantidad} u.). Escríbenos para coordinar el retiro o entrega.`
            );

            return (
              <article
                key={enc.id}
                className={`bg-white dark:bg-[#0E1E19] rounded-3xl p-5 flex flex-col justify-between gap-4 border ${
                  isRestocked
                    ? 'border-emerald-400 dark:border-emerald-600/80 ring-1 ring-emerald-500/20'
                    : 'border-slate-200 dark:border-emerald-900/60'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 text-xs text-[#475569] dark:text-slate-400">
                        <span className="font-semibold text-[#064E3B] dark:text-emerald-300">
                          {enc.origen === 'catalogo' ? 'Desde Catálogo en Vivo' : 'Cargado en Mostrador'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1.5 font-semibold">
                          <span className={`w-2 h-2 rounded-full ${meta.dotClass}`} />
                          <span className={meta.colorClass}>{meta.label}</span>
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                        {enc.cantidad}× {enc.productoNombre}
                      </h3>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-xs text-[#475569] dark:text-slate-400">Total</div>
                      <div className="text-lg font-extrabold font-mono tabular-nums text-[#F97316]">
                        {formatMoney(enc.totalEncargo)}
                      </div>
                    </div>
                  </div>

                  {/* Client & Seller Info */}
                  <div className="bg-[#F3F4F6] dark:bg-[#071310] rounded-2xl p-3.5 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[#475569] dark:text-slate-400">Cliente: </span>
                        <span className="font-bold text-slate-900 dark:text-slate-100">
                          {enc.clienteNombre}
                        </span>
                        <span className="text-[#475569] dark:text-slate-400 font-mono">
                          ({enc.clienteTelefono})
                        </span>
                        {enc.clienteId && clienteMap.has(enc.clienteId) && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#064E3B] dark:text-emerald-300 bg-emerald-100/80 dark:bg-emerald-950 px-2 py-0.5 rounded-md">
                            <UserCheck className="w-3 h-3 text-[#F97316]" />
                            <span>Agendado</span>
                          </span>
                        )}
                      </div>

                      {waDigits.length >= 7 && (
                        <a
                          href={`https://wa.me/${waDigits}?text=${waMsg}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>WhatsApp</span>
                        </a>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200 dark:border-emerald-900/60">
                      <div>
                        <div className="text-[#475569] dark:text-slate-400">Seña recibida</div>
                        <div className="text-sm font-bold font-mono tabular-nums text-[#064E3B] dark:text-emerald-300">
                          {formatMoney(enc.montoSena)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[#475569] dark:text-slate-400">Saldo restante</div>
                        <div className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                          {formatMoney(saldo)}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Consultation Note & Admin Approval Status */}
                  <div className="space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#475569] dark:text-slate-400">
                        Nota de consulta · {enc.vendedorNombre}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 font-semibold ${
                          enc.aprobadoAdmin
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>
                          {enc.aprobadoAdmin ? 'Aprobado por Admin' : 'Pendiente aprobación Admin'}
                        </span>
                      </span>
                    </div>
                    <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                      {enc.notaConsulta || 'Sin notas adicionales.'}
                    </p>
                  </div>

                  {isRestocked && prod && (
                    <div className="bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/70 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2.5 text-xs">
                      <div className="text-emerald-900 dark:text-emerald-100">
                        <span className="font-bold">¡Stock disponible ({prod.stock} uds.)!</span>{' '}
                        <span className="text-emerald-800/90 dark:text-emerald-200/90">
                          Ya puedes avisar al cliente para entregar su encargo.
                        </span>
                      </div>
                      {waDigits.length >= 7 && (
                        <a
                          href={`https://wa.me/${waDigits}?text=${restockMsg}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[#064E3B] hover:bg-[#053D2E] text-white rounded-xl transition-colors shrink-0"
                        >
                          <MessageCircle className="w-3.5 h-3.5 text-[#F97316]" />
                          <span>Avisar reposición por WhatsApp</span>
                        </a>
                      )}
                    </div>
                  )}
                </div>

                {/* Action Bar */}
                {enc.estado !== 'completado' && enc.estado !== 'cancelado' && (
                  <div className="pt-3 border-t border-slate-100 dark:border-emerald-900/50 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openManageModal(enc)}
                      className="min-h-[40px] px-3.5 py-2 text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-emerald-950 dark:hover:bg-emerald-900 text-slate-900 dark:text-slate-100 rounded-xl cursor-pointer"
                    >
                      {enc.montoSena > 0 ? 'Editar Seña ($) / Nota' : 'Registrar Seña ($)'}
                    </button>

                    {isAdmin && !enc.aprobadoAdmin && (
                      <button
                        type="button"
                        onClick={() =>
                          onActualizarEncargo(enc.id, {
                            aprobadoAdmin: true,
                            estado: enc.montoSena > 0 ? 'listo_entregar' : 'senado_consulta',
                          })
                        }
                        className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-[#064E3B] hover:bg-[#053D2E] text-white rounded-xl cursor-pointer"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Aprobar (Admin)</span>
                      </button>
                    )}

                    {enc.estado === 'senado_consulta' && (
                      <button
                        type="button"
                        onClick={() =>
                          onActualizarEncargo(enc.id, { estado: 'listo_entregar' })
                        }
                        className="min-h-[40px] px-3.5 py-2 text-xs font-semibold bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/50 text-blue-800 dark:text-blue-200 rounded-xl cursor-pointer"
                      >
                        Marcar Listo para Entregar
                      </button>
                    )}

                    {enc.estado === 'listo_entregar' && (
                      <button
                        type="button"
                        onClick={() => setEncargoToComplete(enc)}
                        className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-[#F97316] hover:bg-[#EA580C] text-white rounded-xl cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Entregar y Completar</span>
                      </button>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
        </>
      )}

      {/* Modal: Nuevo Encargo Manual */}
      {newModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/55 dark:bg-black/75 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setNewModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/70 w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl p-6 space-y-4 shadow-2xl max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-emerald-900/60 pb-3">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Cargar Nuevo Encargo
              </h2>
              <button
                type="button"
                onClick={() => setNewModalOpen(false)}
                className="p-2 text-slate-400 hover:text-slate-800 rounded-xl cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Producto solicitado *
                </label>
                {encargableProductos.length === 0 ? (
                  <div className="p-3 text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl">
                    No hay productos habilitados que admitan encargos en este momento.
                  </div>
                ) : (
                  <select
                    value={newProdId}
                    onChange={(e) => setNewProdId(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-xl"
                  >
                    {encargableProductos.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nombre} ({formatMoney(p.precioVenta)} · Stock: {p.stock})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Cantidad *
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="50"
                    required
                    value={newQty}
                    onChange={(e) => setNewQty(Math.max(1, parseInt(e.target.value, 10) || 1))}
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Seña recibida ($)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={newSena}
                    onChange={(e) => setNewSena(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono font-bold text-[#064E3B] dark:text-emerald-300 bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-xl"
                  />
                </div>
              </div>

              {clientes.length > 0 && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <BookUser className="w-3.5 h-3.5 text-[#F97316]" />
                    <span>Elegir de Agenda de Clientes (opcional)</span>
                  </label>
                  <select
                    value={selectedClienteId}
                    onChange={(e) => handleSelectAgendado(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-xl"
                  >
                    <option value="">+ Nuevo cliente (se agendará automáticamente)</option>
                    {clientes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nombre} ({c.telefono}) · {c.totalEncargos} encargos
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Nombre del cliente *
                  </label>
                  <input
                    type="text"
                    required
                    value={newCliente}
                    onChange={(e) => setNewCliente(e.target.value)}
                    placeholder="Ej. Laura Benítez"
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    WhatsApp / Teléfono *
                  </label>
                  <input
                    type="tel"
                    required
                    value={newTelefono}
                    onChange={(e) => setNewTelefono(e.target.value)}
                    placeholder="54911..."
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-xl"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Nota para el Administrador / Cliente
                </label>
                <textarea
                  rows={2}
                  value={newNota}
                  onChange={(e) => setNewNota(e.target.value)}
                  placeholder="Color solicitado, fecha estimada o consulta al administrador..."
                  className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-xl"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setNewModalOpen(false)}
                  className="min-h-[42px] px-4 py-2 text-xs font-semibold text-[#475569] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] px-5 py-2 text-sm font-bold bg-[#F97316] hover:bg-[#EA580C] text-white rounded-2xl cursor-pointer"
                >
                  Guardar Encargo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Registrar / Editar Seña ($) & Consulta */}
      {editingEncargo && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/55 dark:bg-black/75 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setEditingEncargo(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/70 w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-emerald-900/60 pb-3">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Registrar Seña y Consulta
              </h2>
              <button
                type="button"
                onClick={() => setEditingEncargo(null)}
                className="p-2 text-slate-400 hover:text-slate-800 rounded-xl cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveManage} className="space-y-4">
              <div className="bg-[#F3F4F6] dark:bg-[#071310] rounded-2xl p-3.5 text-xs space-y-1">
                <div className="font-bold text-slate-900 dark:text-slate-100">
                  {editingEncargo.cantidad}× {editingEncargo.productoNombre}
                </div>
                <div className="text-[#475569] dark:text-slate-400">
                  Cliente: {editingEncargo.clienteNombre} · Total:{' '}
                  <span className="font-mono font-bold text-[#F97316]">
                    {formatMoney(editingEncargo.totalEncargo)}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Monto de Seña Recibido en Caja ($)
                </label>
                <input
                  type="number"
                  min="0"
                  max={editingEncargo.totalEncargo}
                  step="0.01"
                  value={draftSena}
                  onChange={(e) => setDraftSena(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 text-base font-mono font-bold text-[#064E3B] dark:text-emerald-300 bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-2xl"
                />
                <p className="text-[11px] text-[#475569] dark:text-slate-400">
                  Saldo restante al entregar:{' '}
                  <span className="font-mono font-bold">
                    {formatMoney(
                      Math.max(0, editingEncargo.totalEncargo - (parseFloat(draftSena) || 0))
                    )}
                  </span>
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Nota de consulta Vendedor ↔ Administrador
                </label>
                <textarea
                  rows={3}
                  value={draftNota}
                  onChange={(e) => setDraftNota(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-2xl"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingEncargo(null)}
                  className="min-h-[42px] px-4 py-2 text-xs font-semibold text-[#475569] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] px-5 py-2 text-sm font-bold bg-[#F97316] hover:bg-[#EA580C] text-white rounded-2xl cursor-pointer"
                >
                  Guardar Cambios
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Agendar / Editar Cliente */}
      {clienteModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/55 dark:bg-black/75 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setClienteModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/70 w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-emerald-900/60 pb-3">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {editingCliente ? 'Editar Cliente Agendado' : 'Agendar Nuevo Cliente'}
              </h2>
              <button
                type="button"
                onClick={() => setClienteModalOpen(false)}
                className="p-2 text-slate-400 hover:text-slate-800 rounded-xl cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveClienteSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Nombre completo *
                </label>
                <input
                  type="text"
                  required
                  value={cliNombre}
                  onChange={(e) => setCliNombre(e.target.value)}
                  placeholder="Ej. Lucía Fernández"
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-xl"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    WhatsApp / Teléfono *
                  </label>
                  <input
                    type="tel"
                    required
                    minLength={4}
                    value={cliTelefono}
                    onChange={(e) => setCliTelefono(e.target.value)}
                    placeholder="54911..."
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Email (opcional)
                  </label>
                  <input
                    type="email"
                    value={cliEmail}
                    onChange={(e) => setCliEmail(e.target.value)}
                    placeholder="cliente@correo.com"
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-xl"
                  />
                </div>
              </div>

              {vendedores.length > 0 && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Vendedor asignado
                  </label>
                  <select
                    value={cliVendedorId}
                    onChange={(e) => setCliVendedorId(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-xl"
                  >
                    {vendedores.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Notas de preferencia
                </label>
                <textarea
                  rows={2}
                  value={cliNotas}
                  onChange={(e) => setCliNotas(e.target.value)}
                  placeholder="Talle, horario preferido de retiro, observaciones..."
                  className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-xl"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setClienteModalOpen(false)}
                  className="min-h-[42px] px-4 py-2 text-xs font-semibold text-[#475569] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] px-5 py-2 text-sm font-bold bg-[#064E3B] hover:bg-[#053D2E] text-white rounded-2xl cursor-pointer"
                >
                  Guardar Cliente
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmar Entrega Final */}
      <ConfirmDialog
        open={Boolean(encargoToComplete)}
        title="Entregar y completar encargo"
        description={
          encargoToComplete
            ? `Se entregará "${encargoToComplete.cantidad}× ${encargoToComplete.productoNombre}" a ${encargoToComplete.clienteNombre}. Seña ya cobrada: ${formatMoney(encargoToComplete.montoSena)}. Saldo a cobrar al entregar: ${formatMoney(Math.max(0, encargoToComplete.totalEncargo - encargoToComplete.montoSena))}.`
            : ''
        }
        confirmLabel="Confirmar entrega"
        cancelLabel="Cancelar"
        onCancel={() => setEncargoToComplete(null)}
        onConfirm={() => {
          if (encargoToComplete) {
            onActualizarEncargo(encargoToComplete.id, { estado: 'completado' });
            setEncargoToComplete(null);
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(clienteToDelete)}
        title="Eliminar cliente de la agenda"
        description={
          clienteToDelete
            ? `¿Seguro que deseas eliminar a "${clienteToDelete.nombre}" de la agenda? Los encargos existentes conservarán su nombre y teléfono.`
            : ''
        }
        confirmLabel="Eliminar"
        cancelLabel="Cancelar"
        onCancel={() => setClienteToDelete(null)}
        onConfirm={() => {
          if (clienteToDelete) {
            onDeleteCliente(clienteToDelete.id);
            setClienteToDelete(null);
          }
        }}
      />
    </div>
  );
}
