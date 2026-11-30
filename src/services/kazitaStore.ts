import { useCallback, useEffect, useState } from 'react';
import type {
  Cliente,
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
  createInitialClientes,
  createInitialEncargos,
  createInitialProductos,
  createInitialVendedores,
  createInitialVentas,
  DEFAULT_KAZITA_CONFIG,
} from '../data/kazitaSampleData';
import { createDocumentId, normalizeCatalogoSlug, normalizeWhatsappDigits } from './firestoreService';

const LEGACY_STORAGE_KEY = 'kazita_prototype_state_v1';
const STORAGE_PREFIX = 'kazita_store_v2_';

function getStorageKey(storeId: string): string {
  return `${STORAGE_PREFIX}${storeId || 'neg_almacen_el_paso'}`;
}

export interface KazitaStateSnapshot {
  config: KazitaStoreConfig;
  productos: Producto[];
  vendedores: Vendedor[];
  ventas: Venta[];
  encargos: Encargo[];
  clientes: Cliente[];
  activeVendedorId: string;
}

function createOwnCentralStarterSnapshot(storeName = 'Kazita Tienda Central'): KazitaStateSnapshot {
  const now = Date.now();
  const slug = normalizeCatalogoSlug(storeName) || 'kazita-central';
  const prod1: Producto = {
    id: 'prod_central_kit',
    negocioId: 'neg_kazita_central',
    nombre: 'Kit Punto de Venta Esmeralda',
    fotos: ['/src/assets/images/product_headphones_1795873038078.jpg'],
    colores: ['Esmeralda', 'Grafito'],
    descripcion: 'Combo inicial exclusivo de Kazita Tienda Central listo para despacho.',
    precioVenta: 2200,
    costoCompra: 1300,
    gananciaVendedorFija: 180,
    stock: 8,
    stockMinimo: 3,
    categoria: 'Equipamiento',
    activo: true,
    permitirEncargoSinStock: true,
    ownerId: 'kazita_owner',
  };
  const prod2: Producto = {
    id: 'prod_central_bolso',
    negocioId: 'neg_kazita_central',
    nombre: 'Bolso Ejecutivo Urbano',
    fotos: ['/src/assets/images/product_backpack_1795873036498.jpg'],
    colores: ['Negro', 'Oliva'],
    descripcion: 'Bolso reforzado impermeable con compartimento térmico y bolsillo oculto.',
    precioVenta: 1150,
    costoCompra: 650,
    gananciaVendedorFija: 100,
    stock: 2,
    stockMinimo: 4,
    categoria: 'Accesorios',
    activo: true,
    permitirEncargoSinStock: true,
    ownerId: 'kazita_owner',
  };
  return {
    config: {
      ...DEFAULT_KAZITA_CONFIG,
      nombreComercio: storeName,
      slug,
      whatsapp: '5491145678999',
    },
    productos: [prod1, prod2],
    vendedores: [
      {
        id: 'vend_central_dueno',
        negocioId: 'neg_kazita_central',
        nombre: 'Administración Central',
        email: 'elizondoleon7@gmail.com',
        whatsapp: '5491145678999',
        comisionFija: 120,
        activo: true,
        ownerId: 'kazita_owner',
      },
    ],
    ventas: [
      {
        id: 'venta_central_001',
        negocioId: 'neg_kazita_central',
        vendedorId: 'vend_central_dueno',
        vendedorNombre: 'Administración Central',
        items: [
          {
            productoId: prod1.id,
            nombre: prod1.nombre,
            cantidad: 1,
            precioUnitario: 2200,
            costoUnitario: 1300,
            comision: 180,
            gananciaNeta: 720,
          },
        ],
        totalVenta: 2200,
        totalComision: 180,
        totalGananciaNeta: 720,
        fechaMs: now - 1000 * 60 * 45,
        estado: 'completada',
        anulada: false,
        origen: 'mostrador',
        ownerId: 'kazita_owner',
      },
    ],
    encargos: [],
    clientes: [],
    activeVendedorId: 'vend_central_dueno',
  };
}

function createDefaultSnapshot(storeId = 'neg_almacen_el_paso', overrideStoreName?: string): KazitaStateSnapshot {
  if (storeId === 'neg_almacen_el_paso') {
    return {
      config: {
        ...DEFAULT_KAZITA_CONFIG,
        ...(overrideStoreName ? { nombreComercio: overrideStoreName } : {}),
      },
      productos: createInitialProductos(),
      vendedores: createInitialVendedores(),
      ventas: createInitialVentas(),
      encargos: createInitialEncargos(),
      clientes: createInitialClientes(),
      activeVendedorId: 'vend_sofia',
    };
  }
  if (storeId === 'neg_kazita_central') {
    return createOwnCentralStarterSnapshot(overrideStoreName || 'Kazita Tienda Central');
  }
  const cleanName = overrideStoreName?.trim() || 'Mi Tienda Kazita';
  const cleanSlug = normalizeCatalogoSlug(cleanName) || storeId;
  const ownerSellerId = `vend_owner_${storeId}`;
  return {
    config: {
      ...DEFAULT_KAZITA_CONFIG,
      nombreComercio: cleanName,
      slug: cleanSlug,
      whatsapp: '',
    },
    productos: [],
    vendedores: [
      {
        id: ownerSellerId,
        negocioId: storeId,
        nombre: 'Caja Principal',
        email: 'dueno@kazita.app',
        whatsapp: '',
        comisionFija: 0,
        activo: true,
        ownerId: 'kazita_owner',
      },
    ],
    ventas: [],
    encargos: [],
    clientes: [],
    activeVendedorId: ownerSellerId,
  };
}

function loadSnapshot(storeId: string, overrideStoreName?: string): KazitaStateSnapshot {
  if (typeof window === 'undefined') return createDefaultSnapshot(storeId, overrideStoreName);
  try {
    const key = getStorageKey(storeId);
    let raw = window.localStorage.getItem(key);
    if (!raw && storeId === 'neg_almacen_el_paso') {
      raw = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    }
    if (!raw) return createDefaultSnapshot(storeId, overrideStoreName);
    const parsed = JSON.parse(raw) as Partial<KazitaStateSnapshot>;
    if (
      !parsed ||
      !Array.isArray(parsed.productos) ||
      !Array.isArray(parsed.vendedores) ||
      !Array.isArray(parsed.ventas) ||
      !Array.isArray(parsed.encargos)
    ) {
      return createDefaultSnapshot(storeId, overrideStoreName);
    }
    return {
      config: {
        ...DEFAULT_KAZITA_CONFIG,
        ...(parsed.config || {}),
        ...(overrideStoreName ? { nombreComercio: overrideStoreName } : {}),
      },
      productos: parsed.productos.map((p) => ({
        ...p,
        activo: typeof p.activo === 'boolean' ? p.activo : true,
        permitirEncargoSinStock: p.permitirEncargoSinStock !== false,
        gananciaVendedorFija:
          typeof p.gananciaVendedorFija === 'number' ? p.gananciaVendedorFija : 80,
        stockMinimo: typeof p.stockMinimo === 'number' ? p.stockMinimo : 5,
      })),
      vendedores: parsed.vendedores,
      ventas: parsed.ventas,
      encargos: parsed.encargos,
      clientes: Array.isArray(parsed.clientes)
        ? parsed.clientes
        : storeId === 'neg_almacen_el_paso'
          ? createInitialClientes()
          : [],
      activeVendedorId: parsed.activeVendedorId || parsed.vendedores[0]?.id || 'vend_sofia',
    };
  } catch {
    return createDefaultSnapshot(storeId, overrideStoreName);
  }
}

export interface CreateEncargoPayload {
  productoId: string;
  cantidad: number;
  clienteId?: string;
  clienteNombre: string;
  clienteTelefono: string;
  montoSena?: number;
  notaConsulta?: string;
  origen: 'catalogo' | 'manual';
  vendedorId?: string;
}

export interface SaveClientePayload {
  id?: string;
  nombre: string;
  telefono: string;
  email?: string;
  notas?: string;
  vendedorAsignadoId?: string;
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
  permitirEncargoSinStock?: boolean;
}

export function useKazitaStore(activeStoreId = 'neg_almacen_el_paso', overrideStoreName?: string) {
  const normalizedStoreId = activeStoreId || 'neg_almacen_el_paso';
  const [snapshot, setSnapshot] = useState<KazitaStateSnapshot>(() =>
    loadSnapshot(normalizedStoreId, overrideStoreName)
  );
  const [role, setRoleState] = useState<KazitaRole>('admin');
  const [sellerPrivacyUnlocked, setSellerPrivacyUnlocked] = useState(false);
  const [gearEarningsUnlocked, setGearEarningsUnlocked] = useState(false);

  useEffect(() => {
    setSnapshot(loadSnapshot(normalizedStoreId, overrideStoreName));
    setSellerPrivacyUnlocked(false);
    setGearEarningsUnlocked(false);
  }, [normalizedStoreId, overrideStoreName]);

  useEffect(() => {
    try {
      window.localStorage.setItem(getStorageKey(normalizedStoreId), JSON.stringify(snapshot));
    } catch {
      // ignore storage quota errors
    }
  }, [normalizedStoreId, snapshot]);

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

  const unlockGearEarnings = useCallback(
    (pinAttempt?: string): boolean => {
      if (!snapshot.config.pinRequeridoEnTuerca) {
        setGearEarningsUnlocked(true);
        return true;
      }
      const expected = snapshot.config.pinVendedor || '1234';
      if ((pinAttempt || '').trim() === expected) {
        setGearEarningsUnlocked(true);
        return true;
      }
      return false;
    },
    [snapshot.config.pinRequeridoEnTuerca, snapshot.config.pinVendedor]
  );

  const lockGearEarnings = useCallback(() => {
    setGearEarningsUnlocked(false);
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
      permitirEncargoSinStock: input.permitirEncargoSinStock !== false,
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
      const cleanName = payload.clienteNombre.trim();
      const cleanPhone = payload.clienteTelefono.trim();
      const normalizedDigits = normalizeWhatsappDigits(cleanPhone);

      const matchedCliente =
        (payload.clienteId && prev.clientes.find((c) => c.id === payload.clienteId)) ||
        prev.clientes.find((c) => {
          const digits = normalizeWhatsappDigits(c.telefono);
          return (
            (normalizedDigits.length >= 6 && digits === normalizedDigits) ||
            c.nombre.trim().toLowerCase() === cleanName.toLowerCase()
          );
        });

      const resolvedClienteId = matchedCliente?.id || createDocumentId('cli');
      const nextClientes: Cliente[] = matchedCliente
        ? prev.clientes.map((c) =>
            c.id === matchedCliente.id
              ? {
                  ...c,
                  nombre: cleanName || c.nombre,
                  telefono: cleanPhone || c.telefono,
                  vendedorAsignadoId: seller?.id || c.vendedorAsignadoId,
                  vendedorAsignadoNombre: seller?.nombre || c.vendedorAsignadoNombre,
                  totalEncargos: c.totalEncargos + 1,
                  ultimoEncargoMs: now,
                  updatedAtMs: now,
                }
              : c
          )
        : [
            {
              id: resolvedClienteId,
              negocioId: normalizedStoreId,
              nombre: cleanName,
              telefono: cleanPhone,
              vendedorAsignadoId: seller?.id,
              vendedorAsignadoNombre: seller?.nombre,
              totalEncargos: 1,
              ultimoEncargoMs: now,
              ownerId: 'kazita_owner',
              createdAtMs: now,
              updatedAtMs: now,
            },
            ...prev.clientes,
          ];

      const estado: EstadoEncargo =
        montoSena > 0 ? 'senado_consulta' : 'pendiente_sena';

      created = {
        id: createDocumentId('enc'),
        negocioId: normalizedStoreId,
        productoId: payload.productoId,
        productoNombre: prod?.nombre || 'Producto por encargo',
        cantidad,
        precioUnitario,
        totalEncargo,
        montoSena,
        clienteId: resolvedClienteId,
        clienteNombre: cleanName,
        clienteTelefono: cleanPhone,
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
        clientes: nextClientes,
      };
    });

    if (!created) {
      throw new Error('No se pudo crear el encargo.');
    }
    return created;
  }, [normalizedStoreId]);

  const saveCliente = useCallback(
    (input: SaveClientePayload): Cliente => {
      const now = Date.now();
      const id = input.id || createDocumentId('cli');
      let savedCliente: Cliente | null = null;
      setSnapshot((prev) => {
        const existing = prev.clientes.find((c) => c.id === id);
        const seller = prev.vendedores.find((v) => v.id === input.vendedorAsignadoId);
        const next: Cliente = {
          id,
          negocioId: normalizedStoreId,
          nombre: input.nombre.trim(),
          telefono: input.telefono.trim(),
          email: input.email?.trim() || undefined,
          notas: input.notas?.trim() || undefined,
          vendedorAsignadoId: seller?.id || input.vendedorAsignadoId || existing?.vendedorAsignadoId,
          vendedorAsignadoNombre: seller?.nombre || existing?.vendedorAsignadoNombre,
          totalEncargos: existing?.totalEncargos ?? 0,
          ultimoEncargoMs: existing?.ultimoEncargoMs,
          ownerId: existing?.ownerId || 'kazita_owner',
          createdAtMs: existing?.createdAtMs ?? now,
          updatedAtMs: now,
        };
        savedCliente = next;
        const nextClientes = existing
          ? prev.clientes.map((c) => (c.id === id ? next : c))
          : [next, ...prev.clientes];
        return { ...prev, clientes: nextClientes };
      });
      if (!savedCliente) {
        throw new Error('No se pudo guardar el cliente.');
      }
      return savedCliente;
    },
    [normalizedStoreId]
  );

  const deleteCliente = useCallback((clienteId: string) => {
    setSnapshot((prev) => ({
      ...prev,
      clientes: prev.clientes.filter((c) => c.id !== clienteId),
    }));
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
    const fresh = createDefaultSnapshot(normalizedStoreId, overrideStoreName);
    setSnapshot(fresh);
    setSellerPrivacyUnlocked(false);
    setGearEarningsUnlocked(false);
  }, [normalizedStoreId, overrideStoreName]);

  return {
    config: snapshot.config,
    productos: snapshot.productos,
    vendedores: snapshot.vendedores,
    ventas: snapshot.ventas,
    encargos: snapshot.encargos,
    clientes: snapshot.clientes,
    activeVendedorId: snapshot.activeVendedorId,
    role,
    sellerPrivacyUnlocked,
    gearEarningsUnlocked,
    setRole,
    setActiveVendedorId,
    unlockSellerPrivacy,
    lockSellerPrivacy,
    unlockGearEarnings,
    lockGearEarnings,
    updateStoreConfig,
    saveProducto,
    deleteProducto,
    registrarVenta,
    anularVenta,
    crearEncargo,
    actualizarEncargo,
    saveCliente,
    deleteCliente,
    saveVendedor,
    resetDemoData,
  };
}
