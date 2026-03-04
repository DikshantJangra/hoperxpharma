const express = require('express');
const router = express.Router();
const prisma = require('../../db/prisma');
const { authenticate } = require('../../middlewares/auth');

/**
 * GET /api/v1/drugs/sync
 * Get medicine updates since a specific timestamp
 */
router.get('/sync', authenticate, async (req, res) => {
  try {
    const { since } = req.query;
    const storeId = req.user.stores?.find(s => s.isPrimary)?.id || req.user.stores?.[0]?.id;

    if (!storeId) {
      return res.status(400).json({ error: 'No store found for user' });
    }

    // Build query
    const where = {
      storeId,
      deletedAt: null
    };

    // If since timestamp provided, only get updates after that
    if (since) {
      where.updatedAt = {
        gt: new Date(since)
      };
    }

    // Fetch updated drugs
    const drugs = await prisma.drug.findMany({
      where,
      select: {
        id: true,
        name: true,
        genericName: true,
        strength: true,
        form: true,
        manufacturer: true,
        hsnCode: true,
        gstRate: true,
        requiresPrescription: true,
        defaultUnit: true,
        schedule: true,
        updatedAt: true,
        saltLinks: {
          include: {
            salt: true
          }
        }
      },
      orderBy: {
        updatedAt: 'asc'
      },
      take: 1000 // Limit to 1000 updates per sync
    });

    // Transform to sync format
    const updates = drugs.map(drug => {
      const compositionText = drug.saltLinks
        .map(link => `${link.salt.name} ${link.strengthValue || ''}${link.strengthUnit || ''}`)
        .join(', ');

      return {
        id: drug.id,
        name: drug.name,
        genericName: drug.genericName,
        strength: drug.strength,
        form: drug.form,
        manufacturerName: drug.manufacturer,
        compositionText: compositionText || null,
        primaryBarcode: null,
        packSize: drug.defaultUnit ? `1 ${drug.defaultUnit}` : null,
        schedule: drug.schedule,
        requiresPrescription: drug.requiresPrescription,
        usageCount: 0,
        updatedAt: drug.updatedAt.toISOString(),
        action: 'updated'
      };
    });

    res.json(updates);
  } catch (error) {
    console.error('Sync error:', error);
    res.status(500).json({ error: 'Failed to sync medicines' });
  }
});

/**
 * GET /api/v1/drugs/sync/count
 * Get count of updates available
 */
router.get('/sync/count', authenticate, async (req, res) => {
  try {
    const { since } = req.query;
    const storeId = req.user.stores?.find(s => s.isPrimary)?.id || req.user.stores?.[0]?.id;

    if (!storeId) {
      return res.status(400).json({ error: 'No store found for user' });
    }

    const where = {
      storeId,
      deletedAt: null
    };

    if (since) {
      where.updatedAt = {
        gt: new Date(since)
      };
    }

    const count = await prisma.drug.count({ where });

    res.json({ count });
  } catch (error) {
    console.error('Sync count error:', error);
    res.status(500).json({ error: 'Failed to get sync count' });
  }
});

module.exports = router;
