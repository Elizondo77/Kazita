import { useCallback, useEffect, useState } from 'react';
import type {
  Encargo,
  EstadoEncargo,
  KazitaRole,
  KazitaStoreConfig,
  Producto,
  Vendedor,
  Venta,
  VentaItem,
} from '../types';
import {
  createInitialEncargos,
  createInitialProductos,
  createInitialVendedores,
  createInitialVentas,
  DEFAULT_KAZITA_CONFIG,
} from '../data/kazitaSampleData';
import { createDocumentId, normalizeCatalogoSlug, normalizeWhatsappDigits } from './firestoreService';

const STORAGE_KEY = 'kazita_prototype_state_v1';

export interface KazitaStateSnapshot {
  config: KazitaStoreConfig;
  productos: Producto[];
  vendedores: Vendedor[];
  ventas: Venta[];
  encargos: Encargo[];
  activeVendedorId: string;
}

function createDefaultSnapshot(): KazitaStateSnapshot {
  return {
    config: { ...DEFAULT_KAZITA_CONFIG },
    productos: createInitialProductos(),
    vendedores: createInitialVendedores(),
    ventas: createInitialVentas(),
    encargos: createInitialEncargos(),
    activeVendedorId: 'vend_sofia',
  };
}

function loadSnapshot(): KazitaStateSnapshot {
  if (typeof window === 'undefined') return createDefaultSnapshot();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultSnapshot();
    const parsed = JSON.parse(raw) as Partial<KazitaStateSnapshot>;
    if (
      !parsed ||
      !Array.isArray(parsed.productos) ||
      !Array.isArray(parsed.vendedores) ||
      !Array.isArray(parsed.ventas) ||
      !Array.isArray(parsed.encargos)
    ) {
      return createDefaultSnapshot();
    }
    return {
      config: { ...DEFAULT_KAZITA_CONFIG, ...(parsed.config || {}) },
      productos: parsed.productos.map((p) => ({
        ...p,
        gananciaVendedorFija:
          typeof p.gananciaVendedorFija === 'number' ? p.gananciaVendedorFija : 80,
        stockMinimo: typeof p.stockMinimo === 'number' ? p.stockMinimo : 5,
      })),
      vendedores: parsed.vendedores,
      ventas: parsed.ventas,
      encargos: parsed.encargos,
      activeVendedorId: parsed.activeVendedorId || parsed.vendedores[0]?.id || 'vend_sofia',
    };
  } catch {
    return createDefaultSnapshot();
  }
}

export interface CreateEncargoPayload {
  productoId: string;
  cantidad: number;
  clienteNombre: string;
  clienteTelefono: string;
  montoSena?: number;
  notaConsulta?: string;
  origen: 'catalogo' | 'manual';
  vendedorId?: string;
}

export interface SaveProductoPayload {
  id?: string;
  nombre: string;
  categoria: string;
  stock: number;
  stockMinimo: number;
  precioVenta: number;
  costoCompra: number;
  gananciaVendedorFija: number;
  descripcion: string;
  fotos: string[];
  colores: string[];
  activo: boolean;
}

export function useKazitaStore() {
  const [snapshot, setSnapshot] = useState<KazitaStateSnapshot>(() => loadSnapshot());
  const [role, setRoleState] = useState<KazitaRole>('admin');
  const [sellerPrivacyUnlocked, setSellerPrivacyUnlocked] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
      // ignore storage quota errors
    }
  }, [snapshot]);

  const setRole = useCallback((nextRole: KazitaRole) => {
    setRoleState(nextRole);
    // Privacy-First: always lock seller earnings by default when switching to Vendedor
    if (nextRole === 'vendedor') {
      setSellerPrivacyUnlocked(false);
    }
  }, []);

  const setActiveVendedorId = useCallback((vendedorId: string) => {
    setSnapshot((prev) => ({ ...prev, activeVendedorId: vendedorId }));
    setSellerPrivacyUnlocked(false);
  }, []);

  const unlockSellerPrivacy = useCallback(
    (pinAttempt: string): boolean => {
      const expected = snapshot.config.pinVendedor || '1234';
      if (pinAttempt.trim() === expected) {
        setSellerPrivacyUnlocked(true);
        return true;
      }
      return false;
    },
    [snapshot.config.pinVendedor]
  );

  const lockSellerPrivacy = useCallback(() => {
    setSellerPrivacyUnlocked(false);
  }, []);

  const updateStoreConfig = useCallback((patch: Partial<KazitaStoreConfig>) => {
    setSnapshot((prev) => {
      const nextNombre =
        typeof patch.nombreComercio === 'string'
          ? patch.nombreComercio.trim() || prev.config.nombreComercio
          : prev.config.nombreComercio;
      const nextSlug =
        typeof patch.slug === 'string'
          ? normalizeCatalogoSlug(patch.slug) || prev.config.slug
          : typeof patch.nombreComercio === 'string' && !patch.slug
            ? normalizeCatalogoSlug(nextNombre) || prev.config.slug
            : prev.config.slug;
      const nextWhatsapp =
        typeof patch.whatsapp === 'string'
          ? normalizeWhatsappDigits(patch.whatsapp)
          : prev.config.whatsapp;
      const nextPin =
        typeof patch.pinVendedor === 'string' && /^\d{4}$/.test(patch.pinVendedor.trim())
          ? patch.pinVendedor.trim()
          : prev.config.pinVendedor;

      return {
        ...prev,
        config: {
          ...prev.config,
          ...patch,
          nombreComercio: nextNombre,
          slug: nextSlug,
          whatsapp: nextWhatsapp,
          pinVendedor: nextPin,
        },
      };
    });
  }, []);

  const saveProducto = useCallback((input: SaveProductoPayload): Producto => {
    const id = input.id || createDocumentId('prod');
    const saved: Producto = {
      id,
      nombre: input.nombre.trim(),
      categoria: input.categoria.trim() || 'General',
      stock: Math.max(0, Math.floor(Number(input.stock) || 0)),
      stockMinimo: Math.max(0, Math.floor(Number(input.stockMinimo) || 0)),
      precioVenta: Math.max(0, Number(input.precioVenta) || 0),
      costoCompra: Math.max(0, Number(input.costoCompra) || 0),
      gananciaVendedorFija: Math.max(0, Number(input.gananciaVendedorFija) || 0),
      descripcion: input.descripcion.trim(),
      fotos: input.fotos.filter(Boolean),
      colores: input.colores.filter(Boolean),
      activo: input.activo,
      ownerId: 'kazita_owner',
    };

    setSnapshot((prev) => {
      const exists = prev.productos.some((p) => p.id === id);
      const nextProductos = exists
        ? prev.productos.map((p) => (p.id === id ? saved : p))
        : [saved, ...prev.productos];
      return { ...prev, productos: nextProductos };
    });

    return saved;
  }, []);

  const deleteProducto = useCallback((id: string) => {
    setSnapshot((prev) => ({
      ...prev,
      productos: prev.productos.filter((p) => p.id !== id),
    }));
  }, []);

  const registrarVenta = useCallback(
    (params: {
      vendedorId: string;
      items: { productoId: string; cantidad: number }[];
      origen?: 'mostrador' | 'catalogo';
    }): Venta => {
      const merged = new Map<string, number>();
      for (const line of params.items) {
        const qty = Math.floor(Number(line.cantidad) || 0);
        if (qty <= 0) continue;
        merged.set(line.productoId, (merged.get(line.productoId) ?? 0) + qty);
      }

      if (merged.size === 0) {
        throw new Error('Agrega al menos un producto con cantidad válida.');
      }

      let createdVenta: Venta | null = null;
      let validationError: string | null = null;

      setSnapshot((prev) => {
        const prodMap = new Map(prev.productos.map((p) => [p.id, p]));
        const seller =
          prev.vendedores.find((v) => v.id === params.vendedorId) ||
          prev.vendedores[0];

        const faltantes: string[] = [];
        for (const [prodId, qty] of merged.entries()) {
          const prod = prodMap.get(prodId);
          if (!prod) {
            faltantes.push(`Producto no encontrado (${prodId})`);
          } else if (prod.stock < qty) {
            faltantes.push(
              `"${prod.nombre}" (stock: ${prod.stock}, solicitado: ${qty})`
            );
          }
        }

        if (faltantes.length > 0) {
          validationError = `Stock insuficiente para: ${faltantes.join(', ')}.`;
          return prev;
        }

        const saleItems: VentaItem[] = [];
        let totalVenta = 0;
        let totalComision = 0;
        let totalGananciaNeta = 0;

        const nextProductos = prev.productos.map((p) => {
          const qty = merged.get(p.id);
          if (!qty) return p;

          const comision = Number((p.gananciaVendedorFija * qty).toFixed(2));
          const subtotal = Number((p.precioVenta * qty).toFixed(2));
          const gananciaNeta = Number(
            ((p.precioVenta - p.costoCompra) * qty - comision).toFixed(2)
          );

          saleItems.push({
            productoId: p.id,
            nombre: p.nombre,
            cantidad: qty,
            precioUnitario: p.precioVenta,
            costoUnitario: p.costoCompra,
            comision,
            gananciaNeta,
          });

          totalVenta += subtotal;
          totalComision += comision;
          totalGananciaNeta += gananciaNeta;

          return {
            ...p,
            stock: Math.max(0, p.stock - qty),
          };
        });

        createdVenta = {
          id: createDocumentId('venta'),
          vendedorId: params.origen === 'catalogo' ? 'catalogo_online' : seller?.id || params.vendedorId,
          vendedorNombre:
            params.origen === 'catalogo'
              ? 'Catálogo en Vivo'
              : seller?.nombre || 'Vendedor',
          items: saleItems,
          totalVenta: Number(totalVenta.toFixed(2)),
          totalComision: Number(totalComision.toFixed(2)),
          totalGananciaNeta: Number(totalGananciaNeta.toFixed(2)),
          fechaMs: Date.now(),
          estado: 'completada',
          anulada: false,
          origen: params.origen || 'mostrador',
          ownerId: 'kazita_owner',
        };

        return {
          ...prev,
          productos: nextProductos,
          ventas: [createdVenta, ...prev.ventas],
        };
      });

      if (validationError) {
        throw new Error(validationError);
      }
      if (!createdVenta) {
        throw new Error('No se pudo registrar la venta.');
      }
      return createdVenta;
    },
    []
  );

  const anularVenta = useCallback((ventaId: string) => {
    setSnapshot((prev) => {
      const target = prev.ventas.find((v) => v.id === ventaId);
      if (!target || target.anulada) return prev;

      const qtyRestore = new Map<string, number>();
      for (const item of target.items) {
        qtyRestore.set(
          item.productoId,
          (qtyRestore.get(item.productoId) ?? 0) + item.cantidad
        );
      }

      const nextProductos = prev.productos.map((p) => {
        const add = qtyRestore.get(p.id);
        return add ? { ...p, stock: p.stock + add } : p;
      });

      const nextVentas = prev.ventas.map((v) =>
        v.id === ventaId
          ? { ...v, estado: 'anulada' as const, anulada: true }
          : v
      );

      return {
        ...prev,
        productos: nextProductos,
        ventas: nextVentas,
      };
    });
  }, []);

  const crearEncargo = useCallback((payload: CreateEncargoPayload): Encargo => {
    let created: Encargo | null = null;
    setSnapshot((prev) => {
      const prod = prev.productos.find((p) => p.id === payload.productoId);
      const seller =
        prev.vendedores.find((v) => v.id === (payload.vendedorId || prev.activeVendedorId)) ||
        prev.vendedores[0];

      const cantidad = Math.max(1, Math.floor(Number(payload.cantidad) || 1));
      const precioUnitario = prod ? prod.precioVenta : 0;
      const totalEncargo = Number((precioUnitario * cantidad).toFixed(2));
      const montoSena = Math.min(
        totalEncargo,
        Math.max(0, Number(payload.montoSena) || 0)
      );
      const now = Date.now();

      const estado: EstadoEncargo =
        montoSena > 0 ? 'senado_consulta' : 'pendiente_sena';

      created = {
        id: createDocumentId('enc'),
        productoId: payload.productoId,
        productoNombre: prod?.nombre || 'Producto por encargo',
        cantidad,
        precioUnitario,
        totalEncargo,
        montoSena,
        clienteNombre: payload.clienteNombre.trim(),
        clienteTelefono: payload.clienteTelefono.trim(),
        origen: payload.origen,
        estado,
        notaConsulta:
          (payload.notaConsulta || '').trim() ||
          (payload.origen === 'catalogo'
            ? 'Ingresado desde el Catálogo en Vivo (sin stock). Pendiente de contacto y seña.'
            : 'Encargo registrado en mostrador.'),
        aprobadoAdmin: false,
        vendedorId: seller?.id || 'vend_sofia',
        vendedorNombre: seller?.nombre || 'Sofía Mendoza',
        fechaCreacionMs: now,
        fechaActualizacionMs: now,
      };

      return {
        ...prev,
        encargos: [created, ...prev.encargos],
      };
    });

    if (!created) {
      throw new Error('No se pudo crear el encargo.');
    }
    return created;
  }, []);

  const actualizarEncargo = useCallback(
    (
      encargoId: string,
      patch: {
        montoSena?: number;
        estado?: EstadoEncargo;
        notaConsulta?: string;
        aprobadoAdmin?: boolean;
      }
    ) => {
      setSnapshot((prev) => {
        const current = prev.encargos.find((e) => e.id === encargoId);
        if (!current) return prev;

        const nextSena =
          typeof patch.montoSena === 'number'
            ? Math.min(current.totalEncargo, Math.max(0, patch.montoSena))
            : current.montoSena;
        const nextEstado = patch.estado ?? current.estado;
        const nextAprobado =
          typeof patch.aprobadoAdmin === 'boolean'
            ? patch.aprobadoAdmin
            : current.aprobadoAdmin;
        const nextNota =
          typeof patch.notaConsulta === 'string'
            ? patch.notaConsulta
            : current.notaConsulta;

        let nextVentas = prev.ventas;
        let nextVentaId = current.ventaId;

        // When an encargo is marked as 'completado' (delivered), record the final delivered sale once
        if (nextEstado === 'completado' && !current.ventaId) {
          const prod = prev.productos.find((p) => p.id === current.productoId);
          const costoUnitario = prod?.costoCompra ?? 0;
          const comisionUnitaria = prod?.gananciaVendedorFija ?? 0;
          const comision = Number((comisionUnitaria * current.cantidad).toFixed(2));
          const gananciaNeta = Number(
            ((current.precioUnitario - costoUnitario) * current.cantidad - comision).toFixed(2)
          );
          nextVentaId = createDocumentId('venta');
          const deliverySale: Venta = {
            id: nextVentaId,
            vendedorId: current.vendedorId,
            vendedorNombre: current.vendedorNombre,
            items: [
              {
                productoId: current.productoId,
                nombre: `${current.productoNombre} (Encargo entregado)`,
                cantidad: current.cantidad,
                precioUnitario: current.precioUnitario,
                costoUnitario,
                comision,
                gananciaNeta,
              },
            ],
            totalVenta: current.totalEncargo,
            totalComision: comision,
            totalGananciaNeta: gananciaNeta,
            fechaMs: Date.now(),
            estado: 'completada',
            anulada: false,
            origen: 'encargo',
            ownerId: 'kazita_owner',
          };
          nextVentas = [deliverySale, ...prev.ventas];
        }

        const nextEncargos = prev.encargos.map((e) =>
          e.id === encargoId
            ? {
                ...e,
                montoSena: nextSena,
                estado: nextEstado,
                aprobadoAdmin: nextAprobado,
                notaConsulta: nextNota,
                ventaId: nextVentaId,
                fechaActualizacionMs: Date.now(),
              }
            : e
        );

        return {
          ...prev,
          encargos: nextEncargos,
          ventas: nextVentas,
        };
      });
    },
    []
  );

  const saveVendedor = useCallback(
    (input: {
      id?: string;
      nombre: string;
      email: string;
      whatsapp?: string;
      comisionFija: number;
      activo: boolean;
    }) => {
      const id = input.id || createDocumentId('vend');
      const vendedor: Vendedor = {
        id,
        nombre: input.nombre.trim(),
        email: input.email.trim().toLowerCase(),
        whatsapp: normalizeWhatsappDigits(input.whatsapp || ''),
        comisionFija: Math.max(0, Number(input.comisionFija) || 0),
        activo: input.activo,
        ownerId: 'kazita_owner',
      };
      setSnapshot((prev) => {
        const exists = prev.vendedores.some((v) => v.id === id);
        return {
          ...prev,
          vendedores: exists
            ? prev.vendedores.map((v) => (v.id === id ? vendedor : v))
            : [...prev.vendedores, vendedor],
        };
      });
    },
    []
  );

  const resetDemoData = useCallback(() => {
    const fresh = createDefaultSnapshot();
    setSnapshot(fresh);
    setSellerPrivacyUnlocked(false);
  }, []);

  return {
    config: snapshot.config,
    productos: snapshot.productos,
    vendedores: snapshot.vendedores,
    ventas: snapshot.ventas,
    encargos: snapshot.encargos,
    activeVendedorId: snapshot.activeVendedorId,
    role,
    sellerPrivacyUnlocked,
    setRole,
    setActiveVendedorId,
    unlockSellerPrivacy,
    lockSellerPrivacy,
    updateStoreConfig,
    saveProducto,
    deleteProducto,
    registrarVenta,
    anularVenta,
    crearEncargo,
    actualizarEncargo,
    saveVendedor,
    resetDemoData,
  };
}
