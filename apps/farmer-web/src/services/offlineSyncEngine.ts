/**
 * Offline Sync Engine & Mutation Outbox for Farm AI
 * Enables 100% offline-first field operation for Indian smallholder farmers:
 * - Local IndexedDB persistence for farms, fields, crops, and soil tests
 * - Outbox mutation queue with optimistic UI updates
 * - Sequential queue drain & temporary-to-permanent ID reconciliation
 * - Automatic background synchronization upon reconnection
 */

import type { Crop, Field } from '../api';

export type EntityType = 'farms' | 'fields' | 'crops' | 'soilTests';

export type MutationType =
  | 'CREATE_FARM'
  | 'DELETE_FARM'
  | 'CREATE_FIELD'
  | 'DELETE_FIELD'
  | 'CREATE_CROP'
  | 'DELETE_CROP'
  | 'CREATE_SOIL_TEST';

export interface QueuedMutation {
  id: string;
  type: MutationType;
  payload: any;
  url?: string;
  tempId?: string;
  createdAt: string;
  retryCount: number;
  status: 'pending' | 'syncing' | 'failed';
  lastError?: string;
}

export interface SyncStatus {
  isOnline: boolean;
  isSyncing: boolean;
  pendingCount: number;
  lastSyncTime: string | null;
  lastError?: string;
}

const DB_NAME = 'farm_ai_offline_db';
const DB_VERSION = 1;
const MUTATION_STORE = 'mutations';
const METADATA_STORE = 'metadata';

let dbInstance: IDBDatabase | null = null;
const listeners = new Set<(status: SyncStatus) => void>();

let currentSyncStatus: SyncStatus = {
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  isSyncing: false,
  pendingCount: 0,
  lastSyncTime: typeof localStorage !== 'undefined' ? localStorage.getItem('farm_ai_last_sync_time') : null,
};

function notifyListeners() {
  listeners.forEach((listener) => {
    try {
      listener({ ...currentSyncStatus });
    } catch (e) {
      console.warn('[OfflineSyncEngine] Listener error:', e);
    }
  });
}

/**
 * Open and initialize IndexedDB database
 */
export function openOfflineDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !window.indexedDB) {
    return Promise.resolve(null);
  }
  if (dbInstance) {
    return Promise.resolve(dbInstance);
  }

  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;

        // Entity stores
        if (!db.objectStoreNames.contains('farms')) {
          db.createObjectStore('farms', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('fields')) {
          db.createObjectStore('fields', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('crops')) {
          db.createObjectStore('crops', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('soilTests')) {
          db.createObjectStore('soilTests', { keyPath: 'id' });
        }

        // Outbox mutation queue & metadata
        if (!db.objectStoreNames.contains(MUTATION_STORE)) {
          const mutStore = db.createObjectStore(MUTATION_STORE, { keyPath: 'id' });
          mutStore.createIndex('status', 'status', { unique: false });
          mutStore.createIndex('createdAt', 'createdAt', { unique: false });
        }
        if (!db.objectStoreNames.contains(METADATA_STORE)) {
          db.createObjectStore(METADATA_STORE, { keyPath: 'key' });
        }
      };

      request.onsuccess = (event) => {
        dbInstance = (event.target as IDBOpenDBRequest).result;
        void refreshPendingCount();
        resolve(dbInstance);
      };

      request.onerror = (err) => {
        console.warn('[OfflineSyncEngine] IndexedDB open error:', err);
        resolve(null);
      };
    } catch (e) {
      console.warn('[OfflineSyncEngine] IndexedDB initialization error:', e);
      resolve(null);
    }
  });
}

/**
 * Cache array of entities into local IndexedDB
 */
export async function cacheEntities<T extends { id: string }>(
  storeName: EntityType,
  entities: T[]
): Promise<void> {
  const db = await openOfflineDb();
  if (!db) {
    // LocalStorage fallback for memory-constrained environments
    try {
      localStorage.setItem(`farm_ai_cache_${storeName}`, JSON.stringify(entities));
    } catch {}
    return;
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction([storeName], 'readwrite');
      const store = tx.objectStore(storeName);
      store.clear();
      for (const item of entities) {
        store.put(item);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

/**
 * Retrieve cached entities from local IndexedDB
 */
export async function getCachedEntities<T>(storeName: EntityType): Promise<T[]> {
  const db = await openOfflineDb();
  if (!db) {
    try {
      const raw = localStorage.getItem(`farm_ai_cache_${storeName}`);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction([storeName], 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.getAll();
      req.onsuccess = () => {
        resolve(req.result || []);
      };
      req.onerror = () => {
        resolve([]);
      };
    } catch {
      resolve([]);
    }
  });
}

/**
 * Add or update a single cached entity
 */
export async function putCachedEntity<T extends { id: string }>(
  storeName: EntityType,
  entity: T
): Promise<void> {
  const db = await openOfflineDb();
  if (!db) return;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction([storeName], 'readwrite');
      const store = tx.objectStore(storeName);
      store.put(entity);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

/**
 * Delete a single cached entity
 */
export async function deleteCachedEntity(storeName: EntityType, id: string): Promise<void> {
  const db = await openOfflineDb();
  if (!db) return;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction([storeName], 'readwrite');
      const store = tx.objectStore(storeName);
      store.delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

/**
 * Enqueue a mutation to the persistent outbox
 */
export async function enqueueMutation(
  type: MutationType,
  payload: any,
  tempId?: string,
  url?: string
): Promise<QueuedMutation> {
  const mutation: QueuedMutation = {
    id: `mut_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    type,
    payload,
    url,
    tempId,
    createdAt: new Date().toISOString(),
    retryCount: 0,
    status: 'pending',
  };

  const db = await openOfflineDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction([MUTATION_STORE], 'readwrite');
        const store = tx.objectStore(MUTATION_STORE);
        store.put(mutation);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  } else {
    // Fallback store in localStorage
    try {
      const existing: QueuedMutation[] = JSON.parse(
        localStorage.getItem('farm_ai_mutation_queue') || '[]'
      );
      existing.push(mutation);
      localStorage.setItem('farm_ai_mutation_queue', JSON.stringify(existing));
    } catch {}
  }

  await refreshPendingCount();
  return mutation;
}

/**
 * Get all pending mutations from outbox
 */
export async function getPendingMutations(): Promise<QueuedMutation[]> {
  const db = await openOfflineDb();
  if (!db) {
    try {
      return JSON.parse(localStorage.getItem('farm_ai_mutation_queue') || '[]');
    } catch {
      return [];
    }
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction([MUTATION_STORE], 'readonly');
      const store = tx.objectStore(MUTATION_STORE);
      const req = store.getAll();
      req.onsuccess = () => {
        const list: QueuedMutation[] = req.result || [];
        // Sort FIFO
        list.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
        resolve(list);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

/**
 * Remove mutation from outbox once synced
 */
export async function removeMutation(id: string): Promise<void> {
  const db = await openOfflineDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction([MUTATION_STORE], 'readwrite');
        const store = tx.objectStore(MUTATION_STORE);
        store.delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  } else {
    try {
      const existing: QueuedMutation[] = JSON.parse(
        localStorage.getItem('farm_ai_mutation_queue') || '[]'
      );
      const filtered = existing.filter((m) => m.id !== id);
      localStorage.setItem('farm_ai_mutation_queue', JSON.stringify(filtered));
    } catch {}
  }

  await refreshPendingCount();
}

/**
 * Reconcile temporary client ID to permanent server ID in downstream mutations and cache
 */
export async function reconcileTempId(tempId: string, serverId: string): Promise<void> {
  if (!tempId || tempId === serverId) return;

  const db = await openOfflineDb();
  if (!db) return;

  // 1. Remap downstream mutations in outbox
  const mutations = await getPendingMutations();
  for (const mut of mutations) {
    let modified = false;
    if (mut.payload) {
      if (mut.payload.farmId === tempId) {
        mut.payload.farmId = serverId;
        modified = true;
      }
      if (mut.payload.fieldId === tempId) {
        mut.payload.fieldId = serverId;
        modified = true;
      }
    }
    if (modified) {
      await new Promise<void>((resolve) => {
        try {
          const tx = db.transaction([MUTATION_STORE], 'readwrite');
          tx.objectStore(MUTATION_STORE).put(mut);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch {
          resolve();
        }
      });
    }
  }

  // 2. Remap cached fields and crops
  const cachedFields = await getCachedEntities<Field>('fields');
  for (const field of cachedFields) {
    if (field.farmId === tempId) {
      field.farmId = serverId;
      await putCachedEntity('fields', field);
    }
  }

  const cachedCrops = await getCachedEntities<Crop>('crops');
  for (const crop of cachedCrops) {
    if (crop.fieldId === tempId) {
      crop.fieldId = serverId;
      await putCachedEntity('crops', crop);
    }
  }
}

/**
 * Count pending mutations
 */
export async function refreshPendingCount(): Promise<number> {
  const mutations = await getPendingMutations();
  const count = mutations.filter((m) => m.status !== 'syncing').length;
  currentSyncStatus.pendingCount = count;
  notifyListeners();
  return count;
}

/**
 * Sequential Queue Drain: Sends all pending mutations to the server in chronological order
 */
export async function drainMutationQueue(apiClient: any): Promise<{
  syncedCount: number;
  errors: Array<{ id: string; error: string }>;
}> {
  if (currentSyncStatus.isSyncing) {
    return { syncedCount: 0, errors: [] };
  }

  currentSyncStatus.isSyncing = true;
  notifyListeners();

  const errors: Array<{ id: string; error: string }> = [];
  let syncedCount = 0;

  try {
    const mutations = await getPendingMutations();
    if (mutations.length === 0) {
      currentSyncStatus.isSyncing = false;
      notifyListeners();
      return { syncedCount: 0, errors: [] };
    }

    for (const mutation of mutations) {
      try {
        switch (mutation.type) {
          case 'CREATE_FARM': {
            const createdFarm = await apiClient.farms.create(mutation.payload, { skipOfflineQueue: true });
            if (mutation.tempId && createdFarm?.id) {
              await reconcileTempId(mutation.tempId, createdFarm.id);
              await deleteCachedEntity('farms', mutation.tempId);
            }
            if (createdFarm?.id) {
              await putCachedEntity('farms', createdFarm);
            }
            break;
          }
          case 'DELETE_FARM': {
            await apiClient.farms.remove(mutation.payload.id, { skipOfflineQueue: true });
            await deleteCachedEntity('farms', mutation.payload.id);
            break;
          }
          case 'CREATE_FIELD': {
            const createdField = await apiClient.fields.create(mutation.payload, { skipOfflineQueue: true });
            if (mutation.tempId && createdField?.id) {
              await reconcileTempId(mutation.tempId, createdField.id);
              await deleteCachedEntity('fields', mutation.tempId);
            }
            if (createdField?.id) {
              await putCachedEntity('fields', createdField);
            }
            break;
          }
          case 'DELETE_FIELD': {
            await apiClient.fields.remove(mutation.payload.id, { skipOfflineQueue: true });
            await deleteCachedEntity('fields', mutation.payload.id);
            break;
          }
          case 'CREATE_CROP': {
            const createdCrop = await apiClient.crops.create(mutation.payload, { skipOfflineQueue: true });
            if (mutation.tempId && createdCrop?.id) {
              await deleteCachedEntity('crops', mutation.tempId);
            }
            if (createdCrop?.id) {
              await putCachedEntity('crops', createdCrop);
            }
            break;
          }
          case 'DELETE_CROP': {
            await apiClient.crops.remove(mutation.payload.id, { skipOfflineQueue: true });
            await deleteCachedEntity('crops', mutation.payload.id);
            break;
          }
          case 'CREATE_SOIL_TEST': {
            const createdSoil = await apiClient.soil.create(mutation.payload, { skipOfflineQueue: true });
            if (mutation.tempId && createdSoil?.id) {
              await deleteCachedEntity('soilTests', mutation.tempId);
            }
            if (createdSoil?.id) {
              await putCachedEntity('soilTests', createdSoil);
            }
            break;
          }
        }

        // Successfully synced
        await removeMutation(mutation.id);
        syncedCount++;
      } catch (err: any) {
        console.warn(`[OfflineSyncEngine] Error syncing mutation ${mutation.id}:`, err);
        errors.push({ id: mutation.id, error: err?.message || 'Sync failed' });
        // Increment retry count
        mutation.retryCount = (mutation.retryCount || 0) + 1;
        mutation.status = 'failed';
        mutation.lastError = err?.message || 'Sync failed';
        const db = await openOfflineDb();
        if (db) {
          try {
            const tx = db.transaction([MUTATION_STORE], 'readwrite');
            tx.objectStore(MUTATION_STORE).put(mutation);
          } catch {}
        }
      }
    }

    const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    currentSyncStatus.lastSyncTime = now;
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('farm_ai_last_sync_time', now);
    }
  } finally {
    currentSyncStatus.isSyncing = false;
    await refreshPendingCount();
    notifyListeners();
  }

  return { syncedCount, errors };
}

/**
 * Subscribe to sync engine status changes
 */
export function subscribeSyncStatus(callback: (status: SyncStatus) => void): () => void {
  listeners.add(callback);
  callback({ ...currentSyncStatus });
  return () => {
    listeners.delete(callback);
  };
}

/**
 * Set online/offline state
 */
export function setNetworkOnline(isOnline: boolean) {
  currentSyncStatus.isOnline = isOnline;
  notifyListeners();
}

/**
 * Get current sync snapshot
 */
export function getSyncStatus(): SyncStatus {
  return { ...currentSyncStatus };
}

/**
 * Clear all cached entities and queued mutations (used on account logout)
 */
export async function clearOfflineData(): Promise<void> {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem('farm_ai_mutation_queue');
      localStorage.removeItem('farm_ai_last_sync_time');
      (['farms', 'fields', 'crops', 'soilTests'] as EntityType[]).forEach((store) => {
        localStorage.removeItem(`farm_ai_cache_${store}`);
      });
    }
  } catch {}

  const db = await openOfflineDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const stores = ['farms', 'fields', 'crops', 'soilTests', MUTATION_STORE];
        const tx = db.transaction(stores, 'readwrite');
        for (const s of stores) {
          tx.objectStore(s).clear();
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  currentSyncStatus.pendingCount = 0;
  currentSyncStatus.lastSyncTime = null;
  notifyListeners();
}
