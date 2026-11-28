import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  MessageCircle,
  Pencil,
  Plus,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type { Encargo, KazitaRole, Vendedor, Venta } from '../types';
import { formatMoney } from '../utils/currency';
import { normalizeWhatsappDigits } from '../services/firestoreService';

interface KazitaVendedoresViewProps {
  role: KazitaRole;
  vendedores: Vendedor[];
  ventas: Venta[];
  encargos: Encargo[];
  activeVendedorId: string;
  onSelectActiveVendedor: (id: string) => void;
  onSaveVendedor: (input: {
    id?: string;
    nombre: string;
    email: string;
    whatsapp?: string;
    comisionFija: number;
    activo: boolean;
  }) => void;
}

export function KazitaVendedoresView({
  role,
  vendedores,
  ventas,
  encargos,
  activeVendedorId,
  onSelectActiveVendedor,
  onSaveVendedor,
}: KazitaVendedoresViewProps) {
  const isAdmin = role === 'admin';
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [nombre, setNombre] = useState('');
  const [email, setEmail] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [comisionFija, setComisionFija] = useState('120');
  const [activo, setActivo] = useState(true);

  const stats = useMemo(() => {
    const validVentas = ventas.filter((v) => !v.anulada && v.estado === 'completada');
    const bySeller = new Map<
      string,
      { ventasCount: number; totalVendido: number; totalGanancia: number; encargosCount: number }
    >();

    for (const v of validVentas) {
      const cur = bySeller.get(v.vendedorId) || {
        ventasCount: 0,
        totalVendido: 0,
        totalGanancia: 0,
        encargosCount: 0,
      };
      cur.ventasCount += 1;
      cur.totalVendido += v.totalVenta;
      cur.totalGanancia += v.totalComision;
      bySeller.set(v.vendedorId, cur);
    }

    for (const e of encargos) {
      if (e.estado === 'cancelado' || e.estado === 'completado') continue;
      const cur = bySeller.get(e.vendedorId) || {
        ventasCount: 0,
        totalVendido: 0,
        totalGanancia: 0,
        encargosCount: 0,
      };
      cur.encargosCount += 1;
      bySeller.set(e.vendedorId, cur);
    }

    const totalEquipoVendido = validVentas.reduce((acc, v) => acc + v.totalVenta, 0);
    const totalEquipoGanancia = validVentas.reduce((acc, v) => acc + v.totalComision, 0);

    return {
      bySeller,
      totalEquipoVendido,
      totalEquipoGanancia,
      activosCount: vendedores.filter((v) => v.activo).length,
    };
  }, [vendedores, ventas, encargos]);

  const openNew = () => {
    setEditingId(undefined);
    setNombre('');
    setEmail('');
    setWhatsapp('');
    setComisionFija('120');
    setActivo(true);
    setModalOpen(true);
  };

  const openEdit = (v: Vendedor) => {
    setEditingId(v.id);
    setNombre(v.nombre);
    setEmail(v.email);
    setWhatsapp(v.whatsapp || '');
    setComisionFija(String(v.comisionFija));
    setActivo(v.activo);
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nombre.trim() || !email.trim()) return;
    onSaveVendedor({
      id: editingId,
      nombre,
      email,
      whatsapp,
      comisionFija: parseFloat(comisionFija) || 0,
      activo,
    });
    setModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            Equipo de Vendedores
          </h1>
          <p className="text-xs text-[#475569] dark:text-slate-400">
            Rendimiento del equipo en $, ganancias fijas acumuladas y selección de vendedor activo para probar el Modo Mostrador.
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={openNew}
            className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold bg-[#F97316] hover:bg-[#EA580C] text-white rounded-2xl shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Añadir Vendedor</span>
          </button>
        )}
      </div>

      {/* Team Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[#064E3B] dark:bg-[#053D2E] text-white rounded-3xl p-5 space-y-1.5">
          <div className="text-xs text-emerald-200 font-medium">Vendedores Activos</div>
          <div className="text-2xl font-extrabold font-mono tabular-nums">
            {stats.activosCount} / {vendedores.length}
          </div>
          <div className="text-xs text-emerald-200/80">Equipo habilitado en caja</div>
        </div>

        <div className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-3xl p-5 space-y-1.5">
          <div className="text-xs text-[#475569] dark:text-slate-400 font-medium">
            Total Vendido por Equipo
          </div>
          <div className="text-2xl font-extrabold font-mono tabular-nums text-[#F97316]">
            {formatMoney(stats.totalEquipoVendido)}
          </div>
          <div className="text-xs text-[#475569] dark:text-slate-400">
            Ventas completadas vigentes
          </div>
        </div>

        <div className="bg-white dark:bg-[#0E1E19] border border-slate-200 dark:border-emerald-900/60 rounded-3xl p-5 space-y-1.5">
          <div className="text-xs text-[#475569] dark:text-slate-400 font-medium">
            Ganancias Fijas Acumuladas
          </div>
          <div className="text-2xl font-extrabold font-mono tabular-nums text-[#064E3B] dark:text-emerald-300">
            {formatMoney(stats.totalEquipoGanancia)}
          </div>
          <div className="text-xs text-[#475569] dark:text-slate-400">
            Calculado por ganancia fija de cada producto
          </div>
        </div>
      </div>

      {/* Seller Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {vendedores.map((v) => {
          const s = stats.bySeller.get(v.id) || {
            ventasCount: 0,
            totalVendido: 0,
            totalGanancia: 0,
            encargosCount: 0,
          };
          const isCurrent = v.id === activeVendedorId;
          const waDigits = normalizeWhatsappDigits(v.whatsapp || '');

          return (
            <article
              key={v.id}
              className={`bg-white dark:bg-[#0E1E19] rounded-3xl p-5 space-y-4 border transition-colors ${
                isCurrent
                  ? 'border-[#064E3B] dark:border-emerald-400 ring-1 ring-[#064E3B]/20'
                  : 'border-slate-200 dark:border-emerald-900/60'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-2xl bg-[#064E3B] text-white flex items-center justify-center font-bold text-sm shrink-0">
                    {v.nombre
                      .split(' ')
                      .map((part) => part[0])
                      .slice(0, 2)
                      .join('')
                      .toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                      {v.nombre}
                    </h3>
                    <div className="text-xs text-[#475569] dark:text-slate-400 truncate">
                      {v.email}
                    </div>
                  </div>
                </div>

                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => openEdit(v)}
                    aria-label={`Editar ${v.nombre}`}
                    className="p-2 rounded-xl text-slate-400 hover:text-[#064E3B] hover:bg-slate-100 dark:hover:bg-emerald-950 cursor-pointer"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="bg-[#F3F4F6] dark:bg-[#071310] rounded-2xl p-3.5 grid grid-cols-2 gap-3 text-xs">
                <div>
                  <div className="text-[#475569] dark:text-slate-400">Vendido hoy</div>
                  <div className="text-base font-extrabold font-mono tabular-nums text-[#F97316]">
                    {formatMoney(s.totalVendido)}
                  </div>
                </div>
                <div>
                  <div className="text-[#475569] dark:text-slate-400">Mi ganancia</div>
                  <div className="text-base font-extrabold font-mono tabular-nums text-[#064E3B] dark:text-emerald-300">
                    {formatMoney(s.totalGanancia)}
                  </div>
                </div>
                <div className="col-span-2 pt-2 border-t border-slate-200 dark:border-emerald-900/60 flex items-center justify-between text-[#475569] dark:text-slate-400">
                  <span>{s.ventasCount} ventas · {s.encargosCount} encargos</span>
                  {waDigits.length >= 7 && (
                    <a
                      href={`https://wa.me/${waDigits}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold hover:underline"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>WhatsApp</span>
                    </a>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => onSelectActiveVendedor(v.id)}
                className={`w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold rounded-2xl transition-colors cursor-pointer ${
                  isCurrent
                    ? 'bg-[#064E3B] text-white'
                    : 'bg-slate-100 hover:bg-slate-200 dark:bg-emerald-950 dark:hover:bg-emerald-900 text-slate-800 dark:text-slate-100'
                }`}
              >
                {isCurrent ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-[#F97316]" />
                    <span>Vendedor Activo en Prototipo</span>
                  </>
                ) : (
                  <>
                    <UserCheck className="w-4 h-4" />
                    <span>Seleccionar como Vendedor</span>
                  </>
                )}
              </button>
            </article>
          );
        })}
      </div>

      {/* Modal: Crear / Editar Vendedor */}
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
                  {editingId ? 'Editar Vendedor' : 'Nuevo Vendedor'}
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

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Correo electrónico *
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="vendedor@kazita.app"
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-xl"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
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
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Comisión base ($)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={comisionFija}
                    onChange={(e) => setComisionFija(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono bg-white dark:bg-[#071310] border border-slate-200 dark:border-emerald-900 rounded-xl"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={activo}
                  onChange={(e) => setActivo(e.target.checked)}
                  className="w-4 h-4 accent-[#064E3B] rounded"
                />
                <span>Vendedor activo en mostrador</span>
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
                  className="min-h-[42px] px-5 py-2 text-sm font-bold bg-[#F97316] hover:bg-[#EA580C] text-white rounded-2xl cursor-pointer"
                >
                  Guardar Vendedor
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
