/**
 * Medicine Search Adapter
 * 
 * Provides backward-compatible interface using the new API
 */

import { medicineApi } from '@/lib/api/medicineApi';
import type { Medicine, MedicineSearchResult } from '@/types/medicine';

class MedicineSearchAdapter {
  private indexLoaded = false;
  private totalCount = 0;
  private cacheInitialized = false;

  /**
   * Initialize cache in background (non-blocking)
   */
  private async initializeCacheInBackground() {
    if (this.cacheInitialized) return;
    this.cacheInitialized = true;

    try {
      const { medicineCacheService } = await import('@/lib/cache/medicineCacheService');
      const cacheInfo = await medicineCacheService.getCacheInfo();

      if (!cacheInfo.hasCache) {
        console.log('📥 No cache found - downloading medicines in background...');
        // Start download in background (don't await)
        medicineCacheService.loadAllMedicines((loaded, total) => {
          console.log(`📦 Cache progress: ${loaded}/${total}`);
        }).catch(err => console.error('Cache download failed:', err));
      } else {
        console.log(`✅ Cache ready: ${cacheInfo.count.toLocaleString()} medicines`);
        // Sync in background
        medicineCacheService.syncWithServer().catch(err => console.error('Cache sync failed:', err));
      }
    } catch (error) {
      console.error('Cache initialization failed:', error);
    }
  }

  /**
   * Load the index (fetch stats from API)
   */
  async loadIndex(): Promise<void> {
    if (this.indexLoaded) {
      console.log(`ℹ️  Index already loaded (${this.totalCount.toLocaleString()} medicines)`);
      return;
    }

    try {
      console.log('🔄 Loading medicine index from API...');
      const stats = await medicineApi.getStats();
      console.log('📊 API Stats response:', stats);

      this.totalCount = stats.totalDocuments || stats.numDocuments || 0;
      this.indexLoaded = true;

      console.log(`✅ Connected to medicine API (${this.totalCount.toLocaleString()} medicines)`);

      // Initialize cache in background (non-blocking)
      this.initializeCacheInBackground();
    } catch (error) {
      console.error('❌ Failed to connect to medicine API:', error);
      throw error;
    }
  }

  /**
   * Search for medicines (hybrid: local cache first, API fallback)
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
      // ALWAYS try local cache first (ultra-fast)
      const { medicineCacheService } = await import('@/lib/cache/medicineCacheService');

      try {
        const results = await medicineCacheService.search(query, { limit: options?.limit });
        if (results.length > 0) {
          console.log('🚀 Cache hit:', results.length, 'results');
          // Transform to match expected format
          return results.map(result => ({
            id: result.id,
            name: result.name,
            genericName: result.genericName || undefined,
            price: 0,
            manufacturerName: result.manufacturerName || undefined,
            packSize: result.packSize || undefined,
            composition: result.compositionText || undefined,
            type: result.form || undefined,
            discontinued: false,
            score: 1,
            match: {}
          }));
        }
      } catch (cacheError) {
        console.warn('Cache search failed, using API:', cacheError);
      }

      // Fallback to API search only if cache fails or returns no results
      console.log('📡 Using API search');
      const searchResponse = await medicineApi.search({
        q: query,
        limit: options?.limit || 50,
        discontinued: options?.includeDiscontinued,
      });

      // Handle both formats: direct array or MedicineSearchResponse object
      const results = Array.isArray(searchResponse) ? searchResponse : (searchResponse as any).results || [];

      if (!Array.isArray(results)) {
        console.error('Unexpected API response format:', searchResponse);
        return [];
      }

      return results.map((result: any) => ({
        id: result.id || result.canonicalId,
        name: result.name,
        price: result.defaultPrice || 0,
        manufacturerName: result.manufacturerName, // Correct mapping
        packSize: result.packSize,
        composition: result.compositionText,
        type: result.form,
        discontinued: result.status === 'DISCONTINUED',
        score: result.score || 1,
        match: result.match || {}
      }));
    } catch (error) {
      console.error('Search error:', error);
      return [];
    }
  }

  /**
   * Search by composition (salt/active ingredient)
   */
  async searchByComposition(salt: string): Promise<MedicineSearchResult[]> {
    if (!this.indexLoaded) {
      await this.loadIndex();
    }

    try {
      const results = await medicineApi.searchByComposition(salt);

      return results.map((result: any) => ({
        id: result.id || result.canonicalId,
        name: result.name,
        price: result.defaultPrice || 0,
        manufacturer: result.manufacturerName,
        packSize: result.packSize,
        composition: result.compositionText,
        type: result.form,
        discontinued: result.status === 'DISCONTINUED',
        score: 1,
        match: { composition: [salt] }
      }));
    } catch (error) {
      console.error('Search by composition error:', error);
      return [];
    }
  }

  /**
   * Search by manufacturer
   */
  async searchByManufacturer(manufacturer: string): Promise<MedicineSearchResult[]> {
    if (!this.indexLoaded) {
      await this.loadIndex();
    }

    try {
      const results = await medicineApi.searchByManufacturer(manufacturer);

      return results.map((result: any) => ({
        id: result.id || result.canonicalId,
        name: result.name,
        price: result.defaultPrice || 0,
        manufacturer: result.manufacturerName,
        packSize: result.packSize,
        composition: result.compositionText,
        type: result.form,
        discontinued: result.status === 'DISCONTINUED',
        score: 1,
        match: { manufacturer: [manufacturer] }
      }));
    } catch (error) {
      console.error('Search by manufacturer error:', error);
      return [];
    }
  }

  /**
   * Get medicine by ID
   */
  async getMedicineById(id: string): Promise<Medicine | null> {
    try {
      const result = await medicineApi.getMedicineById(id);
      if (!result) return null;

      return {
        id: result.id || result.canonicalId,
        name: result.name,
        price: result.defaultPrice || 0,
        manufacturerName: result.manufacturerName,
        packSize: result.packSize,
        composition: result.compositionText,
        type: result.form,
        discontinued: result.status === 'DISCONTINUED',
      };
    } catch (error) {
      console.error('Get medicine by ID error:', error);
      return null;
    }
  }

  /**
   * Get random medicines (not supported by API, return empty)
   */
  async getRandomMedicines(count: number = 10): Promise<Medicine[]> {
    // This feature is not supported by the new API
    // Could be implemented by fetching recent medicines or popular medicines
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
