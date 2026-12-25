/**
 * Medicine Cache Service using IndexedDB
 * 
 * Stores medicines locally in the browser for ultra-fast search
 * - No server memory issues
 * - Offline capability
 * - Smart sync with server
 */

import Dexie, { Table } from 'dexie';
import { medicineSyncApi, MedicineUpdate } from '@/lib/api/medicineSync';

// Type definitions
interface CachedMedicine {
    id: string;
    name: string;
    genericName?: string | null;
    strength?: string | null;
    form?: string | null;
    manufacturerName?: string | null;
    compositionText?: string | null;
    primaryBarcode?: string | null;
    packSize?: string | null;
    schedule?: string | null;
    requiresPrescription?: boolean | null;
    usageCount?: number;
}

interface CacheMetadata {
    key: string;
    value: any;
    updatedAt: Date;
}

// IndexedDB Database class
class MedicineCacheDB extends Dexie {
    medicines!: Table<CachedMedicine, string>;
    metadata!: Table<CacheMetadata, string>;

    constructor() {
        super('MedicineCache');

        this.version(1).stores({
            // Index by id (primary key), name, and manufacturer for fast lookups
            medicines: 'id, name, genericName, manufacturerName',
            // Metadata for version tracking and sync info
            metadata: 'key'
        });
    }
}

const db = new MedicineCacheDB();

// Cache Service Class
class MedicineCacheService {
    private isLoading = false;
    private loadProgress = 0;
    private onProgressCallback?: (loaded: number, total: number) => void;

    /**
     * Check if local cache exists and get metadata
     */
    async getCacheInfo() {
        const [count, lastSync] = await Promise.all([
            db.medicines.count(),
            db.metadata.get('lastSync')
        ]);

        return {
            count,
            lastSync: lastSync?.value ? new Date(lastSync.value) : null,
            hasCache: count > 0
        };
    }

    /**
     * Search medicines locally using Fuse.js for fuzzy matching
     */
    async search(query: string, options?: { limit?: number }) {
        const limit = options?.limit || 20;

        if (!query || query.trim().length === 0) {
            return [];
        }

        // Get all medicines from cache
        const allMedicines = await db.medicines.toArray();

        // Use Fuse.js for intelligent fuzzy search
        const Fuse = (await import('fuse.js')).default;

        const fuse = new Fuse(allMedicines, {
            keys: [
                { name: 'name', weight: 0.5 },           // Highest priority - medicine name
                { name: 'genericName', weight: 0.2 },    // Second priority - generic name
                { name: 'compositionText', weight: 0.2 }, // Composition/salt
                { name: 'manufacturerName', weight: 0.1 } // Manufacturer
            ],
            threshold: 0.4,        // 0 = perfect match, 1 = match anything
            ignoreLocation: true,  // Search anywhere in string
            minMatchCharLength: 2, // Minimum characters to match
            includeScore: true     // Include relevance score
        });

        // Perform fuzzy search
        const fuseResults = fuse.search(query);

        // Transform results and sort by score (lower is better in Fuse.js)
        const results = fuseResults
            .slice(0, limit * 2) // Get more than needed for further filtering
            .map(result => ({
                ...result.item,
                searchScore: result.score || 1
            }))
            .sort((a, b) => {
                // Sort by score first (lower is better)
                if (a.searchScore !== b.searchScore) {
                    return a.searchScore - b.searchScore;
                }
                // Then by usage count (higher is better)
                return (b.usageCount || 0) - (a.usageCount || 0);
            })
            .slice(0, limit);

        console.log(`🔍 Fuse.js found ${fuseResults.length} results for "${query}", returning top ${results.length}`);

        return results;
    }

    /**
     * Clear all cache
     */
    async clearCache() {
        await db.medicines.clear();
        await db.metadata.clear();
        console.log('🗑️ Cache cleared');
    }

    /**
     * Get cache size estimate
     */
    async getCacheSize() {
        const count = await db.medicines.count();
        // Rough estimate: ~300 bytes per medicine
        const estimatedBytes = count * 300;
        const estimatedMB = estimatedBytes / (1024 * 1024);

        return {
            count,
            estimatedBytes,
            estimatedMB: Math.round(estimatedMB * 10) / 10 // Round to 1 decimal
        };
    }

    /**
     * Add a single custom medicine to the cache immediately
     * Used when user creates a custom drug
     */
    async addCustomMedicine(medicine: CachedMedicine) {
        try {
            await db.medicines.put(medicine);
            console.log(`✅ Added custom medicine to cache: ${medicine.name}`);
            return true;
        } catch (error) {
            console.error('Failed to add custom medicine to cache:', error);
            return false;
        }
    }

    /**
     * Update a medicine in the cache
     */
    async updateMedicine(id: string, updates: Partial<CachedMedicine>) {
        try {
            const existing = await db.medicines.get(id);
            if (existing) {
                await db.medicines.put({ ...existing, ...updates });
                console.log(`✅ Updated medicine in cache: ${id}`);
                return true;
            }
            return false;
        } catch (error) {
            console.error('Failed to update medicine in cache:', error);
            return false;
        }
    }

    /**
     * Remove a medicine from the cache
     */
    async removeMedicine(id: string) {
        try {
            await db.medicines.delete(id);
            console.log(`✅ Removed medicine from cache: ${id}`);
            return true;
        } catch (error) {
            console.error('Failed to remove medicine from cache:', error);
            return false;
        }
    }

    /**
     * Get a single medicine by ID
     */
    async getMedicineById(id: string) {
        try {
            return await db.medicines.get(id);
        } catch (error) {
            console.error('Failed to get medicine from cache:', error);
            return null;
        }
    }

    /**
     * Sync updates from server
     * Fetches medicines created/updated since last sync
     */
    async syncUpdates(): Promise<{ added: number; updated: number; deleted: number }> {
        try {
            // Get last sync time
            const lastSyncMeta = await db.metadata.get('lastSync');
            const lastSync = lastSyncMeta?.value ? new Date(lastSyncMeta.value) : undefined;

            // Fetch updates from server
            const updates = await medicineSyncApi.getUpdates(lastSync);

            let added = 0;
            let updated = 0;
            let deleted = 0;

            // Apply updates to cache
            for (const update of updates) {
                if (update.action === 'deleted') {
                    await db.medicines.delete(update.id);
                    deleted++;
                } else {
                    const existing = await db.medicines.get(update.id);
                    if (existing) {
                        await db.medicines.put({
                            id: update.id,
                            name: update.name,
                            genericName: update.genericName,
                            strength: update.strength,
                            form: update.form,
                            manufacturerName: update.manufacturerName,
                            compositionText: update.compositionText,
                            primaryBarcode: update.primaryBarcode,
                            packSize: update.packSize,
                            schedule: update.schedule,
                            requiresPrescription: update.requiresPrescription,
                            usageCount: update.usageCount
                        });
                        updated++;
                    } else {
                        await db.medicines.add({
                            id: update.id,
                            name: update.name,
                            genericName: update.genericName,
                            strength: update.strength,
                            form: update.form,
                            manufacturerName: update.manufacturerName,
                            compositionText: update.compositionText,
                            primaryBarcode: update.primaryBarcode,
                            packSize: update.packSize,
                            schedule: update.schedule,
                            requiresPrescription: update.requiresPrescription,
                            usageCount: update.usageCount
                        });
                        added++;
                    }
                }
            }

            // Update last sync time
            await db.metadata.put({
                key: 'lastSync',
                value: new Date().toISOString(),
                updatedAt: new Date()
            });

            console.log(`🔄 Sync complete: ${added} added, ${updated} updated, ${deleted} deleted`);

            return { added, updated, deleted };
        } catch (error) {
            console.error('Failed to sync updates:', error);
            throw error;
        }
    }

    /**
     * Download/refresh full medicine catalog into IndexedDB
     */
    async loadAllMedicines(onProgress?: (loaded: number, total: number) => void): Promise<{ added: number; updated: number; deleted: number }> {
        this.isLoading = true;
        this.onProgressCallback = onProgress;
        try {
            onProgress?.(0, 1);
            const result = await this.syncUpdates();
            this.loadProgress = 100;
            onProgress?.(1, 1);
            return result;
        } finally {
            this.isLoading = false;
            this.onProgressCallback = undefined;
        }
    }

    /**
     * Incremental sync with server
     */
    async syncWithServer(): Promise<{ added: number; updated: number; deleted: number }> {
        return this.syncUpdates();
    }

    /**
     * Check if updates are available
     */
    async checkForUpdates(): Promise<{ hasUpdates: boolean; count: number }> {
        try {
            const lastSyncMeta = await db.metadata.get('lastSync');
            const lastSync = lastSyncMeta?.value ? new Date(lastSyncMeta.value) : undefined;

            const count = await medicineSyncApi.getUpdateCount(lastSync);

            return {
                hasUpdates: count > 0,
                count
            };
        } catch (error) {
            console.error('Failed to check for updates:', error);
            return { hasUpdates: false, count: 0 };
        }
    }
}

// Export singleton
export const medicineCacheService = new MedicineCacheService();
export { db as medicineCacheDB };
