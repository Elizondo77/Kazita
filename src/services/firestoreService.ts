import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  db,
  FIREBASE_META,
  handleFirestoreError,
  isSuperUsuarioEmail,
  OperationType,
} from '../firebase';
import type {
  CatalogoPublicoItem,
  Producto,
  TiendaPublica,
  UserRole,
  Usuario,
  Vendedor,
  Venta,
  VentaItem,
} from '../types';

// Validation constants synchronized verbatim with firebase-blueprint.json
export const BLUEPRINT_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_\-]+$/,
  ID_MAX_LENGTH: 128,
  SLUG_MAX_LENGTH: 64,
  WHATSAPP_MAX_LENGTH: 18,
  MENSAJE_BIENVENIDA_MAX_LENGTH: 240,
  NOMBRE_MAX_LENGTH: 120,
  DESCRIPCION_MAX_LENGTH: 2000,
  CATEGORIA_MAX_LENGTH: 80,
  EMAIL_MAX_LENGTH: 200,
  URL_MAX_LENGTH: 1000,
  FOTOS_MAX_ITEMS: 10,
  COLORES_MAX_ITEMS: 20,
  COLOR_MAX_LENGTH: 50,
  VENTA_ITEMS_MAX: 50,
};

export function normalizeWhatsappDigits(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, BLUEPRINT_LIMITS.WHATSAPP_MAX_LENGTH);
}

export function normalizeCatalogoSlug(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_\-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, BLUEPRINT_LIMITS.SLUG_MAX_LENGTH);
}

export function buildPublicCatalogoUrls(slug?: string | null): {
  slug: string;
  liveUrl: string;
  firebaseHostingUrl: string;
} {
  const cleanSlug = normalizeCatalogoSlug(slug || '') || 'general';
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : `https://${FIREBASE_META.projectId}.web.app`;
  return {
    slug: cleanSlug,
    liveUrl: `${origin}/c/${cleanSlug}`,
    firebaseHostingUrl: `https://${FIREBASE_META.projectId}.web.app/c/${cleanSlug}`,
  };
}

export function buildWhatsAppInquiryUrl(
  whatsappDigits: string,
  params: {
    productName: string;
    price: number;
    color?: string;
    storeName?: string;
  }
): string {
  const digits = normalizeWhatsappDigits(whatsappDigits);
  const priceText = `$${params.price.toLocaleString('es-MX', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
  const colorPart = params.color ? ` en color *${params.color}*` : '';
  const storePart = params.storeName ? ` (${params.storeName})` : '';
  const message = `Hola${storePart}, me interesa el producto *${params.productName}*${colorPart} con precio de ${priceText}. ¿Está disponible?`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

function toPublicCatalogoPayload(input: {
  id: string;
  nombre: string;
  fotos: string[];
  colores: string[];
  descripcion: string;
  precioVenta: number;
  stock: number;
  categoria: string;
  activo: boolean;
}) {
  const stock = Math.max(0, Math.floor(Number(input.stock) || 0));
  return {
    id: input.id,
    nombre: sanitizeString(input.nombre, BLUEPRINT_LIMITS.NOMBRE_MAX_LENGTH),
    fotos: input.fotos
      .map((url) => sanitizeString(url, BLUEPRINT_LIMITS.URL_MAX_LENGTH))
      .filter(Boolean)
      .slice(0, BLUEPRINT_LIMITS.FOTOS_MAX_ITEMS),
    colores: input.colores
      .map((c) => sanitizeString(c, BLUEPRINT_LIMITS.COLOR_MAX_LENGTH))
      .filter(Boolean)
      .slice(0, BLUEPRINT_LIMITS.COLORES_MAX_ITEMS),
    descripcion: sanitizeString(input.descripcion, BLUEPRINT_LIMITS.DESCRIPCION_MAX_LENGTH),
    precioVenta: Math.max(0, Number(input.precioVenta) || 0),
    categoria: sanitizeString(input.categoria || 'General', BLUEPRINT_LIMITS.CATEGORIA_MAX_LENGTH),
    activo: Boolean(input.activo),
    disponible: stock > 0,
    pocoStock: stock > 0 && stock <= 5,
    updatedAt: serverTimestamp(),
  };
}

export function createDocumentId(prefix: string): string {
  const random = Math.random().toString(36).slice(2, 8);
  const stamp = Date.now().toString(36);
  return `${prefix}_${stamp}_${random}`.replace(/[^a-zA-Z0-9_\-]/g, '_');
}

export function sanitizeString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

export async function syncUsuario(user: {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
}): Promise<Usuario> {
  const path = `usuarios/${user.uid}`;
  const ref = doc(db, 'usuarios', user.uid);
  try {
    const snap = await getDoc(ref);
    const emailNormalized = sanitizeString(
      (user.email || 'sin-correo@local.app').toLowerCase(),
      BLUEPRINT_LIMITS.EMAIL_MAX_LENGTH
    );
    const isSuper = isSuperUsuarioEmail(emailNormalized);
    const defaultRole: UserRole = isSuper ? 'super_usuario' : 'vendedor';
    const nombre = sanitizeString(
      user.displayName || emailNormalized.split('@')[0] || 'Usuario',
      BLUEPRINT_LIMITS.NOMBRE_MAX_LENGTH
    );

    if (!snap.exists()) {
      const payload = {
        uid: user.uid,
        email: emailNormalized,
        nombre,
        rol: defaultRole,
        activo: true,
        ...(user.photoURL ? { photoURL: sanitizeString(user.photoURL, 500) } : {}),
        fechaCreacion: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(ref, payload);
      return {
        uid: user.uid,
        email: emailNormalized,
        nombre,
        rol: defaultRole,
        activo: true,
        photoURL: user.photoURL || undefined,
      };
    }

    const existing = snap.data() as Usuario;
    const resolvedRole: UserRole = isSuper ? 'super_usuario' : existing.rol;

    await updateDoc(ref, {
      nombre,
      ...(isSuper ? { rol: 'super_usuario', activo: true } : {}),
      ...(user.photoURL ? { photoURL: sanitizeString(user.photoURL, 500) } : {}),
      updatedAt: serverTimestamp(),
    });

    return {
      ...existing,
      nombre,
      rol: resolvedRole,
      activo: isSuper ? true : existing.activo,
      photoURL: user.photoURL || existing.photoURL,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeCurrentUsuario(
  uid: string,
  onData: (usuario: Usuario | null) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const ref = doc(db, 'usuarios', uid);
  return onSnapshot(
    ref,
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(null);
        return;
      }
      onData(snapshot.data() as Usuario);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, `usuarios/${uid}`);
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}

export function subscribeAllUsuarios(
  onData: (usuarios: Usuario[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'usuarios'),
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as Usuario);
      const priority: Record<UserRole, number> = {
        super_usuario: 0,
        admin: 1,
        vendedor: 2,
      };
      list.sort((a, b) => {
        if (priority[a.rol] !== priority[b.rol]) {
          return priority[a.rol] - priority[b.rol];
        }
        return a.email.localeCompare(b.email);
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'usuarios');
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}

export async function updateUsuarioRol(
  targetUid: string,
  newRol: 'admin' | 'vendedor'
): Promise<void> {
  const path = `usuarios/${targetUid}`;
  try {
    await updateDoc(doc(db, 'usuarios', targetUid), {
      rol: newRol,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUsuarioActivo(
  targetUid: string,
  activo: boolean
): Promise<void> {
  const path = `usuarios/${targetUid}`;
  try {
    await updateDoc(doc(db, 'usuarios', targetUid), {
      activo,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeProductos(
  rol: UserRole,
  onData: (items: Producto[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const colRef = collection(db, 'productos');
  const q =
    rol === 'super_usuario' || rol === 'admin'
      ? colRef
      : query(colRef, where('activo', '==', true));

  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => ({ ...(d.data() as Producto), id: d.id }));
      list.sort((a, b) => a.nombre.localeCompare(b.nombre));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'productos');
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}

export function subscribeVendedores(
  email: string | null,
  rol: UserRole,
  onData: (items: Vendedor[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const colRef = collection(db, 'vendedores');
  const q =
    rol === 'super_usuario' || rol === 'admin'
      ? colRef
      : query(colRef, where('email', '==', (email || '').toLowerCase()));

  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => ({ ...(d.data() as Vendedor), id: d.id }));
      list.sort((a, b) => a.nombre.localeCompare(b.nombre));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'vendedores');
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}

export function subscribeVentas(
  uid: string,
  rol: UserRole,
  onData: (items: Venta[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const colRef = collection(db, 'ventas');
  const q =
    rol === 'super_usuario' || rol === 'admin'
      ? colRef
      : query(colRef, where('ownerId', '==', uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => ({ ...(d.data() as Venta), id: d.id }));
      list.sort((a, b) => {
        const msA = a.fecha?.toMillis?.() ?? 0;
        const msB = b.fecha?.toMillis?.() ?? 0;
        return msB - msA;
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'ventas');
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}

export interface ProductoInput {
  id?: string;
  nombre: string;
  fotos: string[];
  colores: string[];
  descripcion: string;
  precioVenta: number;
  costoCompra: number;
  gananciaVendedorFija?: number;
  stock: number;
  stockMinimo?: number;
  categoria: string;
  activo: boolean;
}

export async function saveProducto(uid: string, input: ProductoInput): Promise<string> {
  const id =
    input.id && BLUEPRINT_LIMITS.ID_PATTERN.test(input.id)
      ? input.id
      : createDocumentId('prod');
  const path = `productos/${id}`;
  const ref = doc(db, 'productos', id);

  const fotos = input.fotos
    .map((url) => sanitizeString(url, BLUEPRINT_LIMITS.URL_MAX_LENGTH))
    .filter(Boolean)
    .slice(0, BLUEPRINT_LIMITS.FOTOS_MAX_ITEMS);

  const colores = input.colores
    .map((c) => sanitizeString(c, BLUEPRINT_LIMITS.COLOR_MAX_LENGTH))
    .filter(Boolean)
    .slice(0, BLUEPRINT_LIMITS.COLORES_MAX_ITEMS);

  const basePayload = {
    id,
    nombre: sanitizeString(input.nombre, BLUEPRINT_LIMITS.NOMBRE_MAX_LENGTH),
    fotos,
    colores,
    descripcion: sanitizeString(input.descripcion, BLUEPRINT_LIMITS.DESCRIPCION_MAX_LENGTH),
    precioVenta: Math.max(0, Number(input.precioVenta) || 0),
    costoCompra: Math.max(0, Number(input.costoCompra) || 0),
    gananciaVendedorFija: Math.max(0, Number(input.gananciaVendedorFija) || 0),
    stock: Math.max(0, Math.floor(Number(input.stock) || 0)),
    stockMinimo: Math.max(0, Math.floor(Number(input.stockMinimo ?? 5) || 0)),
    categoria: sanitizeString(input.categoria || 'General', BLUEPRINT_LIMITS.CATEGORIA_MAX_LENGTH),
    activo: Boolean(input.activo),
  };

  try {
    if (input.id) {
      await updateDoc(ref, {
        ...basePayload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...basePayload,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await setDoc(doc(db, 'catalogo_publico', id), toPublicCatalogoPayload(basePayload));
    return id;
  } catch (error) {
    handleFirestoreError(error, input.id ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteProducto(id: string): Promise<void> {
  const path = `productos/${id}`;
  try {
    await deleteDoc(doc(db, 'productos', id));
    await deleteDoc(doc(db, 'catalogo_publico', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface VendedorInput {
  id?: string;
  nombre: string;
  email: string;
  whatsapp?: string;
  comisionFija: number;
  activo: boolean;
}

export async function saveVendedor(uid: string, input: VendedorInput): Promise<string> {
  const id =
    input.id && BLUEPRINT_LIMITS.ID_PATTERN.test(input.id)
      ? input.id
      : createDocumentId('vend');
  const path = `vendedores/${id}`;
  const ref = doc(db, 'vendedores', id);

  const whatsapp = normalizeWhatsappDigits(input.whatsapp || '');
  const basePayload = {
    id,
    nombre: sanitizeString(input.nombre, BLUEPRINT_LIMITS.NOMBRE_MAX_LENGTH),
    email: sanitizeString(input.email.toLowerCase(), BLUEPRINT_LIMITS.EMAIL_MAX_LENGTH),
    whatsapp,
    comisionFija: Math.max(0, Number(input.comisionFija) || 0),
    activo: Boolean(input.activo),
  };

  try {
    if (input.id) {
      await updateDoc(ref, {
        ...basePayload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...basePayload,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, input.id ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteVendedor(id: string): Promise<void> {
  const path = `vendedores/${id}`;
  try {
    await deleteDoc(doc(db, 'vendedores', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export class SaleValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SaleValidationError';
  }
}

export interface VentaResult {
  ventaId: string;
  totalVenta: number;
  totalComision: number;
  totalGananciaNeta: number;
  totalUnidades: number;
}

export async function registrarVenta(
  uid: string,
  vendedorId: string,
  draftItems: { productoId: string; cantidad: number; comisionUnitaria: number }[]
): Promise<VentaResult> {
  // Consolidate quantities if the same product appears multiple times
  const mergedById = new Map<string, { productoId: string; cantidad: number; comisionUnitaria: number }>();
  for (const draft of draftItems) {
    const qty = Math.floor(Number(draft.cantidad) || 0);
    if (qty <= 0) continue;
    const existing = mergedById.get(draft.productoId);
    if (existing) {
      existing.cantidad += qty;
    } else {
      mergedById.set(draft.productoId, {
        productoId: draft.productoId,
        cantidad: qty,
        comisionUnitaria: Math.max(0, Number(draft.comisionUnitaria) || 0),
      });
    }
  }

  const normalizedItems = Array.from(mergedById.values());
  if (normalizedItems.length === 0 || normalizedItems.length > BLUEPRINT_LIMITS.VENTA_ITEMS_MAX) {
    throw new SaleValidationError('El carrito debe incluir entre 1 y 50 productos válidos.');
  }

  const ventaId = createDocumentId('venta');
  const ventaPath = `ventas/${ventaId}`;

  try {
    const result = await runTransaction(db, async (transaction) => {
      // 1. Leer stock actual de todos los productos, catálogo público y perfil del vendedor dentro de la transacción
      const [vendedorSnap, ...restSnaps] = await Promise.all([
        transaction.get(doc(db, 'vendedores', vendedorId)),
        ...normalizedItems.map((item) => transaction.get(doc(db, 'productos', item.productoId))),
        ...normalizedItems.map((item) =>
          transaction.get(doc(db, 'catalogo_publico', item.productoId))
        ),
      ]);
      const productoSnaps = restSnaps.slice(0, normalizedItems.length);
      const catalogoSnaps = restSnaps.slice(normalizedItems.length);

      const authoritativeComisionUnitaria = vendedorSnap.exists()
        ? Math.max(0, Number((vendedorSnap.data() as Vendedor).comisionFija) || 0)
        : normalizedItems[0].comisionUnitaria;

      // 2. Verificar que todos los productos existan, estén activos y tengan stock suficiente
      const faltantes: string[] = [];
      const productosVerificados: { prod: Producto; cantidad: number; hasCatalogo: boolean }[] = [];

      for (let i = 0; i < normalizedItems.length; i++) {
        const draft = normalizedItems[i];
        const snap = productoSnaps[i];
        const catSnap = catalogoSnaps[i];

        if (!snap.exists()) {
          faltantes.push(`Producto no encontrado (${draft.productoId})`);
          continue;
        }

        const prod = { ...(snap.data() as Producto), id: snap.id };
        if (!prod.activo) {
          faltantes.push(`"${prod.nombre}" ya no está activo en el catálogo`);
          continue;
        }

        if (prod.stock < draft.cantidad) {
          faltantes.push(
            `"${prod.nombre}" (disponible: ${prod.stock} uds., solicitado: ${draft.cantidad} uds.)`
          );
          continue;
        }

        productosVerificados.push({ prod, cantidad: draft.cantidad, hasCatalogo: catSnap.exists() });
      }

      if (faltantes.length > 0) {
        throw new SaleValidationError(
          `Transacción cancelada por stock insuficiente: ${faltantes.join('; ')}. No se descontó ningún producto.`
        );
      }

      // 3-5. Descontar stock, calcular comisión fija por unidad y ganancia neta
      const items: VentaItem[] = [];
      let totalVenta = 0;
      let totalComision = 0;
      let totalGananciaNeta = 0;
      let totalUnidades = 0;

      for (const { prod, cantidad, hasCatalogo } of productosVerificados) {
        const precioUnitario = Number(prod.precioVenta);
        const costoUnitario = Number(prod.costoCompra);
        const comisionPorUnidad =
          typeof prod.gananciaVendedorFija === 'number' && prod.gananciaVendedorFija >= 0
            ? prod.gananciaVendedorFija
            : authoritativeComisionUnitaria;
        const comision = Number((comisionPorUnidad * cantidad).toFixed(2));
        const subtotal = Number((precioUnitario * cantidad).toFixed(2));
        const gananciaNeta = Number(
          ((precioUnitario - costoUnitario) * cantidad - comision).toFixed(2)
        );

        items.push({
          productoId: prod.id,
          nombre: sanitizeString(prod.nombre, BLUEPRINT_LIMITS.NOMBRE_MAX_LENGTH),
          cantidad,
          precioUnitario,
          costoUnitario,
          comision,
          gananciaNeta,
        });

        totalVenta += subtotal;
        totalComision += comision;
        totalGananciaNeta += gananciaNeta;
        totalUnidades += cantidad;

        const newStock = prod.stock - cantidad;
        transaction.update(doc(db, 'productos', prod.id), {
          stock: newStock,
          updatedAt: serverTimestamp(),
        });
        if (hasCatalogo) {
          transaction.update(doc(db, 'catalogo_publico', prod.id), {
            disponible: newStock > 0,
            pocoStock: newStock > 0 && newStock <= 5,
            updatedAt: serverTimestamp(),
          });
        }
      }

      const finalTotalVenta = Number(totalVenta.toFixed(2));
      const finalTotalComision = Number(totalComision.toFixed(2));
      const finalTotalGananciaNeta = Number(totalGananciaNeta.toFixed(2));

      // 6. Crear el documento de Venta con todos los items
      transaction.set(doc(db, 'ventas', ventaId), {
        id: ventaId,
        vendedorId,
        items,
        totalVenta: finalTotalVenta,
        totalComision: finalTotalComision,
        totalGananciaNeta: finalTotalGananciaNeta,
        fecha: serverTimestamp(),
        estado: 'completada',
        anulada: false,
        ownerId: uid,
      });

      return {
        ventaId,
        totalVenta: finalTotalVenta,
        totalComision: finalTotalComision,
        totalGananciaNeta: finalTotalGananciaNeta,
        totalUnidades,
      };
    });

    return result;
  } catch (error) {
    if (error instanceof SaleValidationError) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, ventaPath);
  }
}

export async function anularVenta(venta: Venta): Promise<void> {
  if (venta.anulada || venta.estado === 'anulada') {
    throw new SaleValidationError('Esta venta ya se encuentra anulada.');
  }
  const ventaPath = `ventas/${venta.id}`;

  try {
    await runTransaction(db, async (transaction) => {
      const ventaRef = doc(db, 'ventas', venta.id);
      const freshVenta = await transaction.get(ventaRef);
      if (!freshVenta.exists()) {
        throw new SaleValidationError('La venta ya no existe en Firestore.');
      }

      const ventaActual = freshVenta.data() as Venta;
      // 1. Verificar dentro de la transacción que la venta no esté ya anulada
      if (ventaActual.anulada || ventaActual.estado === 'anulada') {
        throw new SaleValidationError('Esta venta ya fue anulada previamente.');
      }

      // Consolidar cantidades por productoId usando los ítems autoritativos del documento
      const qtyByProductoId = new Map<string, number>();
      for (const item of ventaActual.items) {
        const qty = Math.max(0, Math.floor(Number(item.cantidad) || 0));
        if (qty <= 0) continue;
        qtyByProductoId.set(item.productoId, (qtyByProductoId.get(item.productoId) ?? 0) + qty);
      }

      const entries = Array.from(qtyByProductoId.entries());
      const allSnaps = await Promise.all([
        ...entries.map(([productoId]) => transaction.get(doc(db, 'productos', productoId))),
        ...entries.map(([productoId]) => transaction.get(doc(db, 'catalogo_publico', productoId))),
      ]);
      const productoSnaps = allSnaps.slice(0, entries.length);
      const catalogoSnaps = allSnaps.slice(entries.length);

      // 2. Devolver el stock de todos los productos de la venta
      for (let i = 0; i < entries.length; i++) {
        const [productoId, cantidad] = entries[i];
        const snap = productoSnaps[i];
        const catSnap = catalogoSnaps[i];
        if (snap.exists()) {
          const prod = snap.data() as Producto;
          const newStock = prod.stock + cantidad;
          transaction.update(doc(db, 'productos', productoId), {
            stock: newStock,
            updatedAt: serverTimestamp(),
          });
          if (catSnap.exists()) {
            transaction.update(doc(db, 'catalogo_publico', productoId), {
              disponible: newStock > 0,
              pocoStock: newStock > 0 && newStock <= 5,
              updatedAt: serverTimestamp(),
            });
          }
        }
      }

      // 3 y 4. Marcar venta como anulada = true, estado = "anulada" y guardar fechaAnulacion
      transaction.update(ventaRef, {
        estado: 'anulada',
        anulada: true,
        fechaAnulacion: serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof SaleValidationError) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, ventaPath);
  }
}

export async function seedSampleData(uid: string): Promise<void> {
  try {
    const batch = writeBatch(db);

    const sampleProductos = [
      {
        id: 'prod_tenis_urbanos',
        nombre: 'Tenis Urbanos Piel Pizarra',
        fotos: ['/src/assets/images/product_sneakers_1795873037109.jpg'],
        colores: ['Blanco', 'Pizarra', 'Arena'],
        descripcion:
          'Calzado low-top confeccionado en piel genuina con suela vulcanizada de alta durabilidad.',
        precioVenta: 1450.0,
        costoCompra: 820.0,
        gananciaVendedorFija: 120.0,
        stock: 14,
        stockMinimo: 5,
        categoria: 'Calzado',
        activo: true,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      {
        id: 'prod_mochila_commuter',
        nombre: 'Mochila Técnica Impermeable 22L',
        fotos: ['/src/assets/images/product_backpack_1795873036498.jpg'],
        colores: ['Carbón', 'Oliva'],
        descripcion:
          'Mochila de uso diario con hebillas de aluminio anodizado y compartimento acolchado para laptop.',
        precioVenta: 980.0,
        costoCompra: 540.0,
        gananciaVendedorFija: 85.0,
        stock: 4,
        stockMinimo: 5,
        categoria: 'Accesorios',
        activo: true,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      {
        id: 'prod_reloj_cronografo',
        nombre: 'Cronógrafo Acero Cepillado',
        fotos: ['/src/assets/images/product_watch_1795873037430.jpg'],
        colores: ['Acero / Café', 'Acero / Negro'],
        descripcion:
          'Reloj cronógrafo con caja de acero inoxidable 316L, cristal mineral y correa de piel cosida.',
        precioVenta: 2900.0,
        costoCompra: 1650.0,
        gananciaVendedorFija: 240.0,
        stock: 0,
        stockMinimo: 3,
        categoria: 'Relojería',
        activo: true,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      {
        id: 'prod_audifonos_estudio',
        nombre: 'Audífonos Inalámbricos Studio',
        fotos: ['/src/assets/images/product_headphones_1795873038078.jpg'],
        colores: ['Grafito', 'Plata'],
        descripcion:
          'Audífonos circumaurales con cancelación activa de ruido y hasta 40 horas de autonomía.',
        precioVenta: 1850.0,
        costoCompra: 1020.0,
        gananciaVendedorFija: 150.0,
        stock: 9,
        stockMinimo: 4,
        categoria: 'Audio',
        activo: true,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    ];

    const sampleVendedores = [
      {
        id: 'vend_sofia_mendoza',
        nombre: 'Sofía Mendoza',
        email: 'sofia.mendoza@comerciopos.app',
        comisionFija: 12.5,
        activo: true,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      {
        id: 'vend_carlos_ramirez',
        nombre: 'Carlos Ramírez',
        email: 'carlos.ramirez@comerciopos.app',
        comisionFija: 10.0,
        activo: true,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      {
        id: 'vend_valeria_ortiz',
        nombre: 'Valeria Ortiz',
        email: 'valeria.ortiz@comerciopos.app',
        comisionFija: 15.0,
        activo: true,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    ];

    for (const p of sampleProductos) {
      batch.set(doc(db, 'productos', p.id), p);
      batch.set(doc(db, 'catalogo_publico', p.id), toPublicCatalogoPayload(p));
    }
    for (const v of sampleVendedores) {
      batch.set(doc(db, 'vendedores', v.id), v);
    }

    await batch.commit();

    const sampleVentaId = 'venta_inicial_001';
    await setDoc(doc(db, 'ventas', sampleVentaId), {
      id: sampleVentaId,
      vendedorId: 'vend_sofia_mendoza',
      items: [
        {
          productoId: 'prod_tenis_urbanos',
          nombre: 'Tenis Urbanos Piel Pizarra',
          cantidad: 2,
          precioUnitario: 145.0,
          costoUnitario: 78.0,
          comision: 25.0,
          gananciaNeta: 109.0,
        },
        {
          productoId: 'prod_reloj_cronografo',
          nombre: 'Cronógrafo Acero Cepillado',
          cantidad: 1,
          precioUnitario: 290.0,
          costoUnitario: 155.0,
          comision: 12.5,
          gananciaNeta: 122.5,
        },
      ],
      totalVenta: 580.0,
      totalComision: 37.5,
      totalGananciaNeta: 231.5,
      fecha: serverTimestamp(),
      estado: 'completada',
      anulada: false,
      ownerId: uid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seedSampleData');
  }
}

export async function syncPublicCatalogFromProductos(productos: Producto[]): Promise<number> {
  if (productos.length === 0) return 0;
  try {
    const existingSnap = await getDocs(collection(db, 'catalogo_publico'));
    const existingMap = new Map<string, CatalogoPublicoItem>();
    for (const d of existingSnap.docs) {
      existingMap.set(d.id, d.data() as CatalogoPublicoItem);
    }

    const batch = writeBatch(db);
    let changes = 0;

    for (const prod of productos) {
      const current = existingMap.get(prod.id);
      const expectedDisponible = prod.stock > 0;
      const expectedPocoStock = prod.stock > 0 && prod.stock <= 5;
      const needsSync =
        !current ||
        current.nombre !== prod.nombre ||
        current.precioVenta !== prod.precioVenta ||
        current.activo !== prod.activo ||
        current.disponible !== expectedDisponible ||
        current.pocoStock !== expectedPocoStock ||
        current.categoria !== prod.categoria ||
        current.descripcion !== prod.descripcion ||
        current.fotos.join('|') !== prod.fotos.join('|') ||
        current.colores.join('|') !== prod.colores.join('|');

      if (needsSync) {
        batch.set(doc(db, 'catalogo_publico', prod.id), toPublicCatalogoPayload(prod));
        changes += 1;
      }
    }

    if (changes > 0) {
      await batch.commit();
    }
    return changes;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'catalogo_publico');
  }
}

export function subscribeCatalogoPublico(
  onData: (items: CatalogoPublicoItem[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'catalogo_publico'), where('activo', '==', true));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => ({
        ...(d.data() as CatalogoPublicoItem),
        id: d.id,
      }));
      list.sort((a, b) => {
        if (a.disponible !== b.disponible) return a.disponible ? -1 : 1;
        return a.nombre.localeCompare(b.nombre);
      });
      onData(list);
    },
    (error) => {
      console.error('Error en catálogo público:', error);
      onError(error instanceof Error ? error : new Error(String(error)));
    }
  );
}

export async function getTiendaPublica(slug: string): Promise<TiendaPublica | null> {
  const cleanSlug = normalizeCatalogoSlug(slug);
  if (!cleanSlug) return null;
  try {
    const snap = await getDoc(doc(db, 'tiendas_publicas', cleanSlug));
    if (!snap.exists()) return null;
    const data = snap.data() as TiendaPublica;
    if (!data.activo) return null;
    return data;
  } catch (error) {
    console.error('Error al cargar tienda pública:', error);
    return null;
  }
}

export function subscribeOwnTiendasPublicas(
  uid: string,
  rol: UserRole,
  onData: (items: TiendaPublica[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const colRef = collection(db, 'tiendas_publicas');
  const q =
    rol === 'super_usuario' || rol === 'admin'
      ? colRef
      : query(colRef, where('ownerId', '==', uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => ({
        ...(d.data() as TiendaPublica),
        id: d.id,
      }));
      list.sort((a, b) => a.id.localeCompare(b.id));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'tiendas_publicas');
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}

export interface SaveTiendaPublicaInput {
  uid: string;
  rol: UserRole;
  slug: string;
  nombreTienda: string;
  vendedorNombre: string;
  whatsapp: string;
  mensajeBienvenida: string;
  activo: boolean;
  syncOwnUsuarioProfile?: boolean;
  vendedorDocId?: string;
}

export async function saveAjustesTiendaPublica(
  input: SaveTiendaPublicaInput
): Promise<TiendaPublica> {
  const cleanSlug = normalizeCatalogoSlug(input.slug);
  if (!cleanSlug) {
    throw new Error('Ingresa un identificador (slug) válido con letras, números o guiones.');
  }

  const cleanWhatsapp = normalizeWhatsappDigits(input.whatsapp);
  if (cleanWhatsapp.length < 7 || cleanWhatsapp.length > 18) {
    throw new Error(
      'Ingresa un número de WhatsApp válido con código de país (entre 7 y 18 dígitos).'
    );
  }

  const tiendaRef = doc(db, 'tiendas_publicas', cleanSlug);
  const path = `tiendas_publicas/${cleanSlug}`;

  try {
    const existingSnap = await getDoc(tiendaRef);
    const isAdminOrSuper = input.rol === 'super_usuario' || input.rol === 'admin';

    if (existingSnap.exists()) {
      const existingData = existingSnap.data() as TiendaPublica;
      if (existingData.ownerId !== input.uid && !isAdminOrSuper) {
        throw new Error(
          `El enlace "/c/${cleanSlug}" ya pertenece a otro vendedor. Elige un identificador distinto.`
        );
      }
    }

    const payload = {
      id: cleanSlug,
      nombreTienda: sanitizeString(
        input.nombreTienda || 'Catálogo ComercioPOS',
        BLUEPRINT_LIMITS.NOMBRE_MAX_LENGTH
      ),
      vendedorNombre: sanitizeString(
        input.vendedorNombre || 'Asesor Comercial',
        BLUEPRINT_LIMITS.NOMBRE_MAX_LENGTH
      ),
      whatsapp: cleanWhatsapp,
      mensajeBienvenida: sanitizeString(
        input.mensajeBienvenida || '',
        BLUEPRINT_LIMITS.MENSAJE_BIENVENIDA_MAX_LENGTH
      ),
      activo: Boolean(input.activo),
      ownerId: existingSnap.exists() ? (existingSnap.data() as TiendaPublica).ownerId : input.uid,
      updatedAt: serverTimestamp(),
    };

    if (existingSnap.exists()) {
      await updateDoc(tiendaRef, payload);
    } else {
      await setDoc(tiendaRef, payload);
    }

    if (input.syncOwnUsuarioProfile !== false) {
      await updateDoc(doc(db, 'usuarios', input.uid), {
        whatsapp: cleanWhatsapp,
        catalogoSlug: cleanSlug,
        updatedAt: serverTimestamp(),
      });
    }

    if (input.vendedorDocId && isAdminOrSuper) {
      await updateDoc(doc(db, 'vendedores', input.vendedorDocId), {
        whatsapp: cleanWhatsapp,
        updatedAt: serverTimestamp(),
      });
    }

    return {
      ...payload,
      updatedAt: null,
    };
  } catch (error) {
    if (error instanceof Error && error.message.includes('pertenece a otro vendedor')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
