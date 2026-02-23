import { PrismaClient } from '@prisma/client'
import * as bcrypt from 'bcrypt'

const prisma = new PrismaClient()

async function main() {
    console.log('🌱 Starting database seed...')

    // ============================================================================
    // 1. SUBSCRIPTION PLANS
    // ============================================================================
    console.log('📦 Creating subscription plans...')

    const freeTrial = await prisma.subscriptionPlan.upsert({
        where: { name: 'free_trial' },
        update: {
            displayName: 'Free Trial',
            description: '14-day free trial with full access',
            price: 0,
            yearlyPrice: 0,
            sortOrder: 0,
            isActive: true,
        },
        create: {
            name: 'free_trial',
            displayName: 'Free Trial',
            description: '14-day free trial with full access',
            price: 0,
            yearlyPrice: 0,
            currency: 'INR',
            billingCycle: 'monthly',
            patientLimit: 500,
            prescriptionLimit: 1000,
            storageLimit: 500,
            multiStore: false,
            sortOrder: 0,
            isActive: true,
        }
    })

    const starterPlan = await prisma.subscriptionPlan.upsert({
        where: { name: 'starter' },
        update: {
            displayName: 'Starter',
            description: 'Everything to run a single pharmacy efficiently',
            price: 999,
            yearlyPrice: 899,
            sortOrder: 1,
            isActive: true,
        },
        create: {
            name: 'starter',
            displayName: 'Starter',
            description: 'Everything to run a single pharmacy efficiently',
            price: 999,
            yearlyPrice: 899,
            currency: 'INR',
            billingCycle: 'monthly',
            patientLimit: 500,
            prescriptionLimit: null,
            storageLimit: 1000,
            multiStore: false,
            sortOrder: 1,
            isActive: true,
        }
    })

    const growthPlan = await prisma.subscriptionPlan.upsert({
        where: { name: 'growth' },
        update: {
            displayName: 'Growth',
            description: 'Advanced features for expanding pharmacies',
            price: 2499,
            yearlyPrice: 1999,
            sortOrder: 2,
            isActive: true,
        },
        create: {
            name: 'growth',
            displayName: 'Growth',
            description: 'Advanced features for expanding pharmacies',
            price: 2499,
            yearlyPrice: 1999,
            currency: 'INR',
            billingCycle: 'monthly',
            patientLimit: null,
            prescriptionLimit: null,
            storageLimit: 5000,
            multiStore: true,
            sortOrder: 2,
            isActive: true,
        }
    })

    const scalePlan = await prisma.subscriptionPlan.upsert({
        where: { name: 'scale' },
        update: {
            displayName: 'Scale',
            description: 'Complete solution for pharmacy chains',
            price: 4999,
            yearlyPrice: 3999,
            sortOrder: 3,
            isActive: true,
        },
        create: {
            name: 'scale',
            displayName: 'Scale',
            description: 'Complete solution for pharmacy chains',
            price: 4999,
            yearlyPrice: 3999,
            currency: 'INR',
            billingCycle: 'monthly',
            patientLimit: null,
            prescriptionLimit: null,
            storageLimit: null,
            multiStore: true,
            sortOrder: 3,
            isActive: true,
        }
    })

    console.log('✅ Created 4 subscription plans')

    // ============================================================================
    // 2. ROLES & PERMISSIONS
    // ============================================================================
    console.log('🔐 Creating roles and permissions...')

    const permissions = [
        { code: 'patient.create', name: 'Create Patients', description: 'Create new patients', category: 'patient', resource: 'patient' },
        { code: 'patient.read', name: 'View Patients', description: 'View patient information', category: 'patient', resource: 'patient' },
        { code: 'patient.update', name: 'Update Patients', description: 'Update patient information', category: 'patient', resource: 'patient' },
        { code: 'patient.delete', name: 'Delete Patients', description: 'Delete patients', category: 'patient', resource: 'patient' },
        { code: 'prescription.create', name: 'Create Prescriptions', description: 'Create prescriptions', category: 'prescription', resource: 'prescription' },
        { code: 'prescription.read', name: 'View Prescriptions', description: 'View prescriptions', category: 'prescription', resource: 'prescription' },
        { code: 'prescription.update', name: 'Update Prescriptions', description: 'Update prescriptions', category: 'prescription', resource: 'prescription' },
        { code: 'prescription.delete', name: 'Delete Prescriptions', description: 'Delete prescriptions', category: 'prescription', resource: 'prescription' },
        { code: 'dispense.create', name: 'Dispense Medications', description: 'Dispense medications', category: 'dispense', resource: 'dispense' },
        { code: 'inventory.read', name: 'View Inventory', description: 'View inventory', category: 'inventory', resource: 'inventory' },
        { code: 'inventory.adjust', name: 'Adjust Inventory', description: 'Adjust inventory', category: 'inventory', resource: 'inventory' },
        { code: 'sale.create', name: 'Create Sales', description: 'Create sales', category: 'sale', resource: 'sale' },
        { code: 'sale.read', name: 'View Sales', description: 'View sales', category: 'sale', resource: 'sale' },
        { code: 'po.create', name: 'Create POs', description: 'Create purchase orders', category: 'procurement', resource: 'po' },
        { code: 'po.approve', name: 'Approve POs', description: 'Approve purchase orders', category: 'procurement', resource: 'po' },
        { code: 'expense.create', name: 'Create Expenses', description: 'Create expenses', category: 'finance', resource: 'expense' },
        { code: 'expense.approve', name: 'Approve Expenses', description: 'Approve expenses', category: 'finance', resource: 'expense' },
        { code: 'reports.view', name: 'View Reports', description: 'View reports', category: 'reports', resource: 'reports' },
        { code: 'settings.manage', name: 'Manage Settings', description: 'Manage store settings', category: 'settings', resource: 'settings' },
        { code: 'users.manage', name: 'Manage Users', description: 'Manage users', category: 'users', resource: 'users' }
    ]

    for (const perm of permissions) {
        await prisma.permission.upsert({
            where: { code: perm.code },
            update: {},
            create: perm
        })
    }

    const rbacRoles = [
        { name: 'ADMIN', description: 'Full system access', builtIn: true },
        { name: 'PHARMACIST', description: 'Can dispense medications and manage inventory', builtIn: true },
        { name: 'TECHNICIAN', description: 'Can assist with dispensing', builtIn: true },
        { name: 'CASHIER', description: 'Can process sales and returns', builtIn: true }
    ]

    const createdRoles: Record<string, any> = {}

    for (const role of rbacRoles) {
        createdRoles[role.name] = await prisma.role.upsert({
            where: { name: role.name },
            update: {
                builtIn: true,
                description: role.description
            },
            create: role
        })
    }

    const adminRole = createdRoles['ADMIN']

    // Assign all permissions to Admin
    const allPermissions = await prisma.permission.findMany()
    for (const perm of allPermissions) {
        await prisma.rolePermission.upsert({
            where: {
                roleId_permissionId: {
                    roleId: adminRole.id,
                    permissionId: perm.id
                }
            },
            update: {},
            create: {
                roleId: adminRole.id,
                permissionId: perm.id
            }
        })
    }

    console.log('✅ Created roles and permissions')

    console.log('\n🎉 Database seeding completed successfully!')
}

main()
    .catch((e) => {
        console.error('❌ Error seeding database:', e)
        process.exit(1)
    })
    .finally(async () => {
        await prisma.$disconnect()
    })
