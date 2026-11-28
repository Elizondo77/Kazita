import { Timestamp } from 'firebase/firestore';

export type UserRole = 'super_usuario' | 'admin' | 'vendedor';

export type KazitaRole = 'admin' | 'vendedor';

export interface Usuario {
  uid: string;
  email: string;
  nombre: string;
  rol: UserRole;
  activo: boolean;
  photoURL?: string;
  whatsapp?: string;
  catalogoSlug?: string;
  fechaCreacion?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Producto {
  id: string;
  nombre: string;
  fotos: string[];
  colores: string[];
  descripcion: string;
  precioVenta: number;
  costoCompra: number;
  gananciaVendedorFija: number;
  stock: number;
  stockMinimo: number;
  categoria: string;
  activo: boolean;
  ownerId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface CatalogoPublicoItem {
  id: string;
  nombre: string;
  fotos: string[];
  colores: string[];
  descripcion: string;
  precioVenta: number;
  categoria: string;
  activo: boolean;
  disponible: boolean;
  pocoStock: boolean;
  stock?: number;
  stockMinimo?: number;
  updatedAt?: Timestamp | null;
}

export interface TiendaPublica {
  id: string;
  nombreTienda: string;
  vendedorNombre: string;
  whatsapp: string;
  mensajeBienvenida: string;
  activo: boolean;
  ownerId: string;
  updatedAt?: Timestamp | null;
}

export interface Vendedor {
  id: string;
  nombre: string;
  email: string;
  whatsapp?: string;
  comisionFija: number;
  activo: boolean;
  ownerId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface VentaItem {
  productoId: string;
  nombre: string;
  cantidad: number;
  precioUnitario: number;
  costoUnitario: number;
  comision: number;
  gananciaNeta: number;
}

export type EstadoVenta = 'completada' | 'anulada';

export interface Venta {
  id: string;
  vendedorId: string;
  vendedorNombre?: string;
  items: VentaItem[];
  totalVenta: number;
  totalComision: number;
  totalGananciaNeta: number;
  fecha?: Timestamp | null;
  fechaMs?: number;
  estado: EstadoVenta;
  anulada: boolean;
  fechaAnulacion?: Timestamp | null;
  origen?: 'mostrador' | 'catalogo' | 'encargo';
  ownerId: string;
}

export type EstadoEncargo =
  | 'pendiente_sena'
  | 'senado_consulta'
  | 'listo_entregar'
  | 'completado'
  | 'cancelado';

export interface Encargo {
  id: string;
  productoId: string;
  productoNombre: string;
  cantidad: number;
  precioUnitario: number;
  totalEncargo: number;
  montoSena: number;
  clienteNombre: string;
  clienteTelefono: string;
  origen: 'catalogo' | 'manual';
  estado: EstadoEncargo;
  notaConsulta: string;
  aprobadoAdmin: boolean;
  vendedorId: string;
  vendedorNombre: string;
  fechaCreacionMs: number;
  fechaActualizacionMs: number;
  ventaId?: string;
  ownerId?: string;
}

export interface KazitaStoreConfig {
  nombreComercio: string;
  slug: string;
  whatsapp: string;
  mensajeBienvenida: string;
  pinVendedor: string;
}

export type KazitaTab =
  | 'resumen'
  | 'productos'
  | 'nueva_venta'
  | 'encargos'
  | 'catalogo'
  | 'vendedores'
  | 'ajustes';

export type ActiveTab =
  | 'resumen'
  | 'panel_admin'
  | 'productos'
  | 'vendedores'
  | 'ventas'
  | 'usuarios'
  | 'catalogo'
  | 'whatsapp'
  | 'ajustes'
  | 'android';
