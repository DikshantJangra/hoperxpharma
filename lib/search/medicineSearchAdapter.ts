/**
 * Medicine Search Adapter
 * 
 * Uses ONLY local IndexedDB cache (client-side only, no server load)
 */

import type { Medicine, MedicineSearchResult } from '@/types/medicine';
import { medicineCacheService } from '@/lib/cache/medicineCacheService';

class MedicineSearchAdapter {
  private indexLoaded = false;
  private totalCount = 0;

  /**
   * Load the index (check local cache only)
   */
  async loadIndex(): Promise<void> {
    if (this.indexLoaded) {
      console.log(`ℹ️  Index already loaded (${this.totalCount.toLocaleString()} medicines)`);
      return;
    }

    try {
      console.log('🔄 Loading medicine index from local cache...');
      const cacheInfo = await medicineCacheService.getCacheInfo();

      this.totalCount = cacheInfo.count;
      this.indexLoaded = true;

      console.log(`✅ Local cache ready (${this.totalCount.toLocaleString()} medicines)`);
    } catch (error) {
      console.error('❌ Failed to load local cache:', error);
      // Don't throw - allow empty cache
      this.indexLoaded = true;
      this.totalCount = 0;
    }
  }

  /**
   * Search for medicines (local cache only)
   */
  async search(query: string, options?: {
    limit?: number;
    includeDiscontinued?: boolean;
  }): Promise<MedicineSearchResult[]> {
    if (!this.indexLoaded) {
      await this.loadIndex();
    }

    if (!query || query.trim().length === 0) {
      return [];
    }

    try {
      // Search ONLY in local cache
      const results = await medicineCacheService.search(query, options);
      
      return results.map((result: any) => ({
        id: result.id,
        name: result.name,
        price: result.price || 0,
        manufacturerName: result.manufacturerName,
        packSize: result.packSize,
        composition: result.compositionText,
        form: result.form,
        discontinued: result.discontinued || false,
        score: result.searchScore || 1,
        match: {}
      }));
    } catch (error) {
      console.error('Local search error:', error);
      return [];
    }
  }

  /**
   * Search by composition (local cache only)
   */
  async searchByComposition(salt: string): Promise<MedicineSearchResult[]> {
    if (!this.indexLoaded) {
      await this.loadIndex();
    }

    try {
      // Search in local cache by composition
      const results = await medicineCacheService.search(salt, { limit: 50 });
      
      // Filter to only those that actually contain the salt
      const filtered = results.filter((r: any) => 
        r.compositionText?.toLowerCase().includes(salt.toLowerCase())
      );

      return filtered.map((result: any) => ({
        id: result.id,
        name: result.name,
        price: result.price || 0,
        manufacturerName: result.manufacturerName,
        packSize: result.packSize,
        composition: result.compositionText,
        form: result.form,
        discontinued: result.discontinued || false,
        score: 1,
        match: { composition: [salt] }
      }));
    } catch (error) {
      console.error('Search by composition error:', error);
      return [];
    }
  }

  /**
   * Search by manufacturer (local cache only)
   */
  async searchByManufacturer(manufacturer: string): Promise<MedicineSearchResult[]> {
    if (!this.indexLoaded) {
      await this.loadIndex();
    }

    try {
      // Search in local cache
      const results = await medicineCacheService.search(manufacturer, { limit: 50 });
      
      // Filter to only those from this manufacturer
      const filtered = results.filter((r: any) => 
        r.manufacturerName?.toLowerCase().includes(manufacturer.toLowerCase())
      );

      return filtered.map((result: any) => ({
        id: result.id,
        name: result.name,
        price: result.price || 0,
        manufacturerName: result.manufacturerName,
        packSize: result.packSize,
        composition: result.compositionText,
        form: result.form,
        discontinued: result.discontinued || false,
        score: 1,
        match: { manufacturer: [manufacturer] }
      }));
    } catch (error) {
      console.error('Search by manufacturer error:', error);
      return [];
    }
  }

  /**
   * Get medicine by ID (local cache only)
   */
  async getMedicineById(id: string): Promise<Medicine | null> {
    try {
      const result = await medicineCacheService.getMedicineById(id);
      if (!result) return null;

      return {
        id: result.id,
        name: result.name,
        price: 0, // Price not stored in cache
        manufacturerName: result.manufacturerName || undefined,
        packSize: result.packSize || undefined,
        composition: result.compositionText || undefined,
        form: result.form || undefined,
        discontinued: false,
      };
    } catch (error) {
      console.error('Get medicine by ID error:', error);
      return null;
    }
  }

  /**
   * Get random medicines (from local cache)
   */
  async getRandomMedicines(count: number = 10): Promise<Medicine[]> {
    // Not implemented for local cache
    return [];
  }

  /**
   * Check if index is loaded
   */
  isLoaded(): boolean {
    return this.indexLoaded;
  }

  /**
   * Get total medicine count
   */
  getTotalCount(): number {
    return this.totalCount;
  }
}

// Export singleton instance
export const medicineSearchAdapter = new MedicineSearchAdapter();
