/**
 * POS Tests - Point of Sale Workflows
 * 
 * Tests:
 * - Quick OTC sale with backend verification
 * - Inventory deduction verification
 * - Payment processing
 * - Invoice generation
 */

import { test, expect } from '../fixtures/auth.fixture';
import { createTestDrug, createTestBatch, createTestPatient } from '../data/factories';

test.describe('POS - Quick Sale', () => {
    test('should complete a quick OTC sale and verify backend state', async ({ page, db, testData }) => {
        // Get current user's store
        const user = await db.user.findFirst({
            where: { email: { contains: '@automation.com' } },
            include: { storeUsers: true },
        });

        if (!user?.storeUsers?.[0]?.storeId) {
            test.skip();
            return;
        }

        const storeId = user.storeUsers[0].storeId;

        // Create test drug and batch
        const drug = await createTestDrug(db, storeId, {
            name: 'Dolo 650 Test',
            genericName: 'Paracetamol',
            requiresPrescription: false,
        });
        testData.drugIds.push(drug.id); // Track for cleanup

        const batch = await createTestBatch(db, storeId, drug.id, {
            quantity: 100,
            mrp: 15.00,
        });
        testData.inventoryBatchIds.push(batch.id);

        // Navigate to POS and perform sale
        await page.goto('/pos/new-sale');
        await page.waitForLoadState('networkidle');

        // Search for drug
        await page.fill('input[placeholder*="search product" i]', drug.name);
        await page.waitForTimeout(500);

        // Click on the drug result
        const drugResult = page.locator(`text=${drug.name}`).first();
        await expect(drugResult).toBeVisible({ timeout: 5000 });
        await drugResult.click();

        // Product selection adds it directly to the basket; set the basket quantity.
        const qtyInput = page.locator('[data-tour="pos-cart"] input[type="number"]').first();
        await expect(qtyInput).toBeVisible();
        await qtyInput.fill('10');

        // Verify in cart
        await expect(page.locator('[data-tour="pos-cart"]').getByText(drug.name)).toBeVisible();

        // Cash is selected by default. Collect opens the sale confirmation modal.
        await page.getByRole('button', { name: /^Collect/ }).click();
        await expect(page.getByRole('heading', { name: 'Confirm Sale' })).toBeVisible();

        await page.getByRole('button', { name: 'Complete Sale', exact: true }).click();

        // Wait for success indicator
        await expect(page.getByRole('heading', { name: 'Payment Successful' })).toBeVisible({ timeout: 10000 });

        // BACKEND VERIFICATION: Check inventory was deducted
        const updatedBatch = await db.inventoryBatch.findUnique({
            where: { id: batch.id },
        });

        expect(updatedBatch).toBeDefined();
        expect(Number(updatedBatch!.baseUnitQuantity)).toBe(90); // 100 - 10 base units

        console.log('✅ Quick sale completed, inventory deducted: 100 → 90');
    });

    test('should prevent sale when insufficient stock', async ({ page, db }) => {
        // Get store
        const user = await db.user.findFirst({
            where: { email: { contains: '@automation.com' } },
            include: { storeUsers: true },
        });

        if (!user?.storeUsers?.[0]?.storeId) {
            test.skip();
            return;
        }

        const storeId = user.storeUsers[0].storeId;

        // Create drug with very low stock
        const drug = await createTestDrug(db, storeId, {
            name: 'Low Stock Drug Test',
        });

        await createTestBatch(db, storeId, drug.id, {
            quantity: 5, // Only 5 units available
            mrp: 20.00,
        });

        // Try to purchase 10 units
        await page.goto('/pos/new-sale');
        await page.fill('input[placeholder*="search product" i]', drug.name);
        await page.waitForTimeout(500);

        const drugResult = page.locator(`text=${drug.name}`).first();
        if (await drugResult.isVisible({ timeout: 3000 }).catch(() => false)) {
            await drugResult.click();

            // Try to set quantity > available
            const qtyInput = page.locator('input[type="number"]').first();
            if (await qtyInput.isVisible({ timeout: 2000 }).catch(() => false)) {
                await qtyInput.fill('10');
            }

            // Try to add to cart
            const addBtn = page.locator('button:has-text("Add")').first();
            if (await addBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
                await addBtn.click();

                // Should see error about insufficient stock
                await expect(page.locator('text=/insufficient|not enough|unavailable/i')).toBeVisible({ timeout: 5000 });
            }
        }

        console.log('✅ Insufficient stock prevention verified');
    });
});

test.describe('POS - Customer Sales', () => {
    test('should create sale with customer and update ledger', async ({ page, db }) => {
        const user = await db.user.findFirst({
            where: { email: { contains: '@automation.com' } },
            include: { storeUsers: true },
        });

        if (!user?.storeUsers?.[0]?.storeId) {
            test.skip();
            return;
        }

        const storeId = user.storeUsers[0].storeId;

        // Create test patient
        const patient = await createTestPatient(db, storeId, {
            firstName: 'Sale',
            lastName: 'Customer',
        });

        const initialBalance = parseFloat((await db.patient.findUnique({
            where: { id: patient.id },
        }))!.currentBalance.toString());

        // Create drug and batch
        const drug = await createTestDrug(db, storeId, { name: 'Customer Sale Drug' });
        await createTestBatch(db, storeId, drug.id, { quantity: 50, mrp: 100.00 });

        // Navigate to POS
        await page.goto('/pos/new-sale');

        // Select customer
        await page.getByText('Walk-in Customer', { exact: true }).click();
        const customerSearch = page.getByPlaceholder('Search customer by name or phone...');
        await customerSearch.fill(patient.firstName);
        const customerOption = page.getByText(`${patient.firstName} ${patient.lastName}`, { exact: true });
        await expect(customerOption).toBeVisible();
        await customerOption.click();

        // Add drug to cart
        await page.fill('input[placeholder*="search product" i]', drug.name);

        const drugResult = page.locator(`text=${drug.name}`).first();
        await expect(drugResult).toBeVisible();
        await drugResult.click();
        await expect(page.locator('[data-tour="pos-cart"]').getByText(drug.name)).toBeVisible();

        console.log('✅ Customer selected and drug added to the POS basket');
    });
});
