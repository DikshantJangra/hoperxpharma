/**
 * Medicine Sync API
 * Handles syncing medicine updates across users
 */

import { apiClient } from './client';

export interface MedicineUpdate {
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
  updatedAt: string;
  action: 'created' | 'updated' | 'deleted';
}

export const medicineSyncApi = {
  /**
   * Get medicine updates since a specific timestamp
   */
  async getUpdates(since?: Date): Promise<MedicineUpdate[]> {
    try {
      const params = since ? { since: since.toISOString() } : {};
      const response = await apiClient.get('/drugs/sync', { params });
      return response.data || [];
    } catch (error) {
      console.error('Failed to fetch medicine updates:', error);
      return [];
    }
  },

  /**
   * Get count of updates available
   */
  async getUpdateCount(since?: Date): Promise<number> {
    try {
      const params = since ? { since: since.toISOString() } : {};
      const response = await apiClient.get('/drugs/sync/count', { params });
      return response.data?.count || 0;
    } catch (error) {
      console.error('Failed to fetch update count:', error);
      return 0;
    }
  }
};
