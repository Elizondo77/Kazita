import { Timestamp } from 'firebase/firestore';

export const KAZITA_APP_VERSION = '2.1.3';

export type UserRole = 'super_usuario' | 'admin' | 'vendedor';

export type KazitaRole = 'admin' | 'vendedor';

export type KazitaDemoRole = 'admin' | 'vendedor';

export interface Usuario {
  uid: string;
  email: string;
  nombre: string;
  rol: UserRole;
  activo: boolean;
  negocioId?: string;
  miembroId?: string;
  photoURL?: string;
  whatsapp?: string;
  catalogoSlug?: string;
  fechaCreacion?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Negocio {
  id: string;
  nombreComercio: string;
  duenoPrincipalEmail: string;
  esTiendaPropiaSuperUsuario?: boolean;
  maxAdmins: number;
  maxVendedores: number;
  adminsUtilizados: number;
  vendedoresUtilizados: number;
  diasHabilitados: number;
  fechaInicioMs: number;
  fechaVencimientoMs: number;
  bloqueado: boolean;
  motivoBloqueo?: string;
  maxHorasOffline: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface MiembroEquipo {
  id: string;
  negocioId: string;
  email: string;
  nombre: string;
  rol: 'admin' | 'vendedor';
  activo: boolean;
  whatsapp?: string;
  uid?: string;
  invitedByUid: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface PlataformaConfig {
  id: 'global';
  versionMinima: string;
  avisoActivo: boolean;
  avisoTitulo: string;
  avisoMensaje: string;
  bloqueoPorActualizacion: boolean;
  updatedBy: string;
  updatedAtMs: number;
}

export interface Producto {
  id: string;
  negocioId?: string;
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
  permitirEncargoSinStock?: boolean;
  ownerId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface CatalogoPublicoItem {
  id: string;
  negocioId?: string;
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
  negocioId?: string;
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
  negocioId?: string;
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
  negocioId?: string;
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

export interface Cliente {
  id: string;
  negocioId?: string;
  nombre: string;
  telefono: string;
  email?: string;
  notas?: string;
  vendedorAsignadoId?: string;
  vendedorAsignadoNombre?: string;
  totalEncargos: number;
  ultimoEncargoMs?: number;
  ownerId: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface NotificacionEncargo {
  id: string;
  negocioId?: string;
  encargoId: string;
  productoId: string;
  productoNombre: string;
  cantidad: number;
  totalEncargo: number;
  clienteId?: string;
  clienteNombre: string;
  clienteTelefono: string;
  vendedorId: string;
  vendedorNombre: string;
  vendedorEmail?: string;
  duenoEmail?: string;
  titulo: string;
  cuerpo: string;
  origen: 'catalogo' | 'manual';
  canalEnvio: 'cloud_function_fcm' | 'cliente_fcm_firestore';
  tokensDestinoCount: number;
  leida: boolean;
  createdAtMs: number;
}

export interface Encargo {
  id: string;
  negocioId?: string;
  productoId: string;
  productoNombre: string;
  cantidad: number;
  precioUnitario: number;
  totalEncargo: number;
  montoSena: number;
  clienteId?: string;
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
  ocultarStockValoradoYCostos: boolean;
  pinRequeridoEnTuerca: boolean;
}

export type SuperUsuarioSection = 'licencias' | 'mis_tiendas';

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
