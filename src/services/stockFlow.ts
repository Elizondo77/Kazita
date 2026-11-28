import { useSyncExternalStore } from 'react';
import { collection, onSnapshot, query, where, type Unsubscribe } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { Producto, UserRole } from '../types';

export const LOW_STOCK_THRESHOLD = 5;

export type StockLevel = 'disponible' | 'bajo' | 'agotado';

export interface StockStatusInfo {
  level: StockLevel;
  label: string;
  detail: string;
}

export function getStockStatus(stock: number): StockStatusInfo {
  if (stock <= 0) {
    return {
      level: 'agotado',
      label: 'Agotado',
      detail: 'Sin existencias (0 uds.)',
    };
  }
  if (stock <= LOW_STOCK_THRESHOLD) {
    return {
      level: 'bajo',
      label: 'Stock bajo',
      detail: `Quedan ${stock} ${stock === 1 ? 'unidad' : 'unidades'}`,
    };
  }
  return {
    level: 'disponible',
    label: 'Disponible',
    detail: `${stock} uds. en stock`,
  };
}

export interface StockChangeDelta {
  productoId: string;
  previousStock: number;
  currentStock: number;
  delta: number;
  changedAt: number;
}

export interface StockFlowSummary {
  totalActivos: number;
  disponibles: number;
  stockBajo: number;
  agotados: number;
}

export interface StockFlowState {
  productos: Producto[];
  loading: boolean;
  connected: boolean;
  fromCache: boolean;
  lastSnapshotAt: number | null;
  recentChanges: Record<string, StockChangeDelta>;
  summary: StockFlowSummary;
  error: Error | null;
}

/**
 * Reactive StateFlow-style container compatible with React 19 useSyncExternalStore.
 */
export class StateFlow<T> {
  private currentValue: T;
  private listeners = new Set<() => void>();

  constructor(initialValue: T) {
    this.currentValue = initialValue;
  }

  get value(): T {
    return this.currentValue;
  }

  emit(nextValue: T): void {
    this.currentValue = nextValue;
    for (const listener of this.listeners) {
      listener();
    }
  }

  update(updater: (prev: T) => T): void {
    this.emit(updater(this.currentValue));
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
}

export function useStateFlow<T>(flow: StateFlow<T>): T {
  return useSyncExternalStore(flow.subscribe, () => flow.value, () => flow.value);
}

const EMPTY_SUMMARY: StockFlowSummary = {
  totalActivos: 0,
  disponibles: 0,
  stockBajo: 0,
  agotados: 0,
};

export function createInitialStockFlowState(): StockFlowState {
  return {
    productos: [],
    loading: true,
    connected: false,
    fromCache: false,
    lastSnapshotAt: null,
    recentChanges: {},
    summary: EMPTY_SUMMARY,
    error: null,
  };
}

function computeSummary(productos: Producto[]): StockFlowSummary {
  let totalActivos = 0;
  let disponibles = 0;
  let stockBajo = 0;
  let agotados = 0;

  for (const p of productos) {
    if (!p.activo) continue;
    totalActivos += 1;
    if (p.stock <= 0) {
      agotados += 1;
    } else if (p.stock <= LOW_STOCK_THRESHOLD) {
      stockBajo += 1;
    } else {
      disponibles += 1;
    }
  }

  return { totalActivos, disponibles, stockBajo, agotados };
}

export function createIdleStockFlow(): StateFlow<StockFlowState> {
  return new StateFlow<StockFlowState>(createInitialStockFlowState());
}

/**
 * Opens a live Firestore snapshot listener wrapped in a reactive StateFlow.
 * Tracks per-product stock deltas across snapshots so UI badges highlight live changes.
 */
export function startStockSnapshotFlow(
  flow: StateFlow<StockFlowState>,
  rol: UserRole
): Unsubscribe {
  flow.emit(createInitialStockFlowState());

  const colRef = collection(db, 'productos');
  const q =
    rol === 'super_usuario' || rol === 'admin'
      ? colRef
      : query(colRef, where('activo', '==', true));

  let previousStockById: Record<string, number> | null = null;

  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snapshot) => {
      const list = snapshot.docs.map((d) => ({ ...(d.data() as Producto), id: d.id }));
      list.sort((a, b) => a.nombre.localeCompare(b.nombre));

      const now = Date.now();
      const nextStockById: Record<string, number> = {};
      const nextRecentChanges: Record<string, StockChangeDelta> = {};

      // Preserve non-expired deltas (8s window)
      for (const [id, existingDelta] of Object.entries(flow.value.recentChanges)) {
        if (now - existingDelta.changedAt < 8000) {
          nextRecentChanges[id] = existingDelta;
        }
      }

      for (const prod of list) {
        nextStockById[prod.id] = prod.stock;
        if (previousStockById && prod.id in previousStockById) {
          const prevStock = previousStockById[prod.id];
          if (prevStock !== prod.stock) {
            nextRecentChanges[prod.id] = {
              productoId: prod.id,
              previousStock: prevStock,
              currentStock: prod.stock,
              delta: prod.stock - prevStock,
              changedAt: now,
            };
          }
        }
      }

      previousStockById = nextStockById;

      flow.emit({
        productos: list,
        loading: false,
        connected: true,
        fromCache: snapshot.metadata.fromCache,
        lastSnapshotAt: now,
        recentChanges: nextRecentChanges,
        summary: computeSummary(list),
        error: null,
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'productos');
      } catch (wrapped) {
        flow.update((prev) => ({
          ...prev,
          loading: false,
          connected: false,
          error: wrapped instanceof Error ? wrapped : new Error(String(wrapped)),
        }));
      }
    }
  );
}
