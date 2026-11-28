import { useDeferredValue, useMemo, useState } from 'react';
import { Users, Plus, Pencil, Trash2, Search, X } from 'lucide-react';
import type { Vendedor, Venta } from '../types';
import {
  BLUEPRINT_LIMITS,
  deleteVendedor,
  saveVendedor,
  type VendedorInput,
} from '../services/firestoreService';
import { getFriendlyErrorMessage } from '../utils/errorMessages';
import { ConfirmDialog } from './ConfirmDialog';

interface VendedoresViewProps {
  uid: string;
  vendedores: Vendedor[];
  ventas: Venta[];
  loading: boolean;
}

const EMPTY_FORM: VendedorInput = {
  nombre: '',
  email: '',
  whatsapp: '',
  comisionFija: 10,
  activo: true,
};

function formatCurrency(val: number): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
  }).format(val);
}

export function VendedoresView({ uid, vendedores, ventas, loading }: VendedoresViewProps) {
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<VendedorInput>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [vendedorToDelete, setVendedorToDelete] = useState<Vendedor | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const statsByVendedor = useMemo(() => {
    const map: Record<string, { ventasCount: number; comisionTotal: number; vendidoTotal: number }> =
      {};
    for (const venta of ventas) {
      if (venta.anulada || venta.estado === 'anulada') continue;
      if (!map[venta.vendedorId]) {
        map[venta.vendedorId] = { ventasCount: 0, comisionTotal: 0, vendidoTotal: 0 };
      }
      map[venta.vendedorId].ventasCount += 1;
      map[venta.vendedorId].comisionTotal += venta.totalComision;
      map[venta.vendedorId].vendidoTotal += venta.totalVenta;
    }
    return map;
  }, [ventas]);

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    if (!q) return vendedores;
    return vendedores.filter(
      (v) => v.nombre.toLowerCase().includes(q) || v.email.toLowerCase().includes(q)
    );
  }, [vendedores, deferredSearch]);

  const openCreate = () => {
    setForm(EMPTY_FORM);
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (v: Vendedor) => {
    setForm({
      id: v.id,
      nombre: v.nombre,
      email: v.email,
      whatsapp: v.whatsapp || '',
      comisionFija: v.comisionFija,
      activo: v.activo,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nombre.trim() || !form.email.trim()) {
      setFormError('Nombre y correo electrónico son obligatorios.');
      return;
    }
    if (form.comisionFija < 0) {
      setFormError('La comisión fija debe ser mayor o igual a 0.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      await saveVendedor(uid, form);
      setModalOpen(false);
    } catch (err) {
      setFormError(getFriendlyErrorMessage(err, 'Error al guardar el vendedor.'));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!vendedorToDelete || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteVendedor(vendedorToDelete.id);
      setVendedorToDelete(null);
    } catch (err) {
      setDeleteError(getFriendlyErrorMessage(err, 'Error al eliminar el vendedor.'));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar vendedor por nombre o correo..."
            className="w-full min-h-[44px] pl-10 pr-3 py-2 text-sm bg-white dark:bg-[#151C27] border border-slate-200 dark:border-slate-800 rounded-2xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white rounded-2xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Nuevo Vendedor</span>
        </button>
      </div>

      {loading ? (
        <div className="bg-white dark:bg-[#151C27] border border-slate-200 dark:border-slate-800 rounded-3xl divide-y divide-slate-200 dark:divide-slate-800">
          {[1, 2, 3].map((n) => (
            <div key={n} className="p-4 flex items-center justify-between animate-pulse">
              <div className="space-y-2 w-1/3">
                <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded" />
                <div className="h-3 bg-slate-100 dark:bg-slate-800/70 rounded w-2/3" />
              </div>
              <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-24" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#151C27] border border-slate-200 dark:border-slate-800 rounded-3xl p-12 text-center space-y-3">
          <Users className="w-8 h-8 text-slate-400 mx-auto" />
          <div className="space-y-1">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Sin vendedores registrados
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Registra al equipo comercial con su comisión fija para poder asociar ventas y calcular
              comisiones automáticamente.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreate}
            className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white rounded-2xl transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Agregar Vendedor</span>
          </button>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#151C27] border border-slate-200/90 dark:border-slate-800 rounded-3xl overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#101620] text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3.5 px-4">Vendedor</th>
                  <th className="py-3.5 px-4">Correo / WhatsApp</th>
                  <th className="py-3.5 px-4 text-right">Comisión Fija / ud.</th>
                  <th className="py-3.5 px-4 text-right">Ventas Activas</th>
                  <th className="py-3.5 px-4 text-right">Comisiones Acumuladas</th>
                  <th className="py-3.5 px-4">Estado</th>
                  <th className="py-3.5 px-4 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800 text-sm">
                {filtered.map((v) => {
                  const stats = statsByVendedor[v.id] || {
                    ventasCount: 0,
                    comisionTotal: 0,
                    vendidoTotal: 0,
                  };
                  return (
                    <tr
                      key={v.id}
                      className="perf-row-item hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {v.nombre}
                        </div>
                        <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                          {v.id}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                        <div>{v.email}</div>
                        {v.whatsapp && (
                          <div className="text-xs font-mono text-emerald-700 dark:text-emerald-400">
                            +{v.whatsapp}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                        {formatCurrency(v.comisionFija)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {stats.ventasCount}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {formatCurrency(stats.comisionTotal)}
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <span
                          className={
                            v.activo
                              ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                              : 'text-slate-500 dark:text-slate-400'
                          }
                        >
                          {v.activo ? 'Activo' : 'Inactivo'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(v)}
                            aria-label={`Editar ${v.nombre}`}
                            className="p-2 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteError(null);
                              setVendedorToDelete(v);
                            }}
                            aria-label={`Eliminar ${v.nombre}`}
                            className="p-2 text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-xl transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(vendedorToDelete)}
        title="Eliminar vendedor"
        description={
          vendedorToDelete
            ? `¿Seguro que deseas eliminar la ficha de "${vendedorToDelete.nombre}"? Su historial de ventas pasadas permanecerá registrado.`
            : ''
        }
        confirmLabel="Sí, eliminar"
        cancelLabel="Cancelar"
        variant="danger"
        busy={deleting}
        error={deleteError}
        onCancel={() => {
          setDeleteError(null);
          setVendedorToDelete(null);
        }}
        onConfirm={() => void handleConfirmDelete()}
      />

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 dark:bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#161D28] border border-slate-200 dark:border-slate-800 rounded-3xl max-w-md w-full p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800 pb-4">
              <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                {form.id ? 'Editar Vendedor' : 'Nuevo Vendedor'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-xl cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {formError && (
                <div className="p-3.5 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/70 rounded-2xl">
                  {formError}
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Nombre completo *
                </label>
                <input
                  type="text"
                  required
                  maxLength={BLUEPRINT_LIMITS.NOMBRE_MAX_LENGTH}
                  value={form.nombre}
                  onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-white dark:bg-[#101620] border border-slate-200 dark:border-slate-700 rounded-2xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Correo electrónico *
                </label>
                <input
                  type="email"
                  required
                  maxLength={BLUEPRINT_LIMITS.EMAIL_MAX_LENGTH}
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-white dark:bg-[#101620] border border-slate-200 dark:border-slate-700 rounded-2xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  WhatsApp (con código de país, opcional)
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  placeholder="Ej. 5215512345678"
                  maxLength={BLUEPRINT_LIMITS.WHATSAPP_MAX_LENGTH}
                  value={form.whatsapp || ''}
                  onChange={(e) =>
                    setForm({ ...form, whatsapp: e.target.value.replace(/\D/g, '') })
                  }
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono tabular-nums bg-white dark:bg-[#101620] border border-slate-200 dark:border-slate-700 rounded-2xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Comisión Fija por unidad (USD) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={form.comisionFija}
                  onChange={(e) =>
                    setForm({ ...form, comisionFija: parseFloat(e.target.value) || 0 })
                  }
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono tabular-nums bg-white dark:bg-[#101620] border border-slate-200 dark:border-slate-700 rounded-2xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.activo}
                  onChange={(e) => setForm({ ...form, activo: e.target.checked })}
                  className="rounded border-slate-300 dark:border-slate-700"
                />
                <span>Vendedor activo</span>
              </label>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200/80 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[42px] px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[42px] px-5 py-2 text-sm font-semibold bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white rounded-2xl disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Guardando...' : form.id ? 'Guardar Cambios' : 'Crear Vendedor'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
