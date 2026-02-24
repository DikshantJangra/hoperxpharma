const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function check() {
    try {
        const accounts = await prisma.whatsAppAccount.findMany({
            select: { id: true, storeId: true, phoneNumber: true, phoneNumberId: true, status: true }
        });
        console.log('WhatsApp Accounts:', JSON.stringify(accounts, null, 2));

        const convs = await prisma.conversation.findMany({
            select: { id: true, phoneNumber: true, storeId: true }
        });
        console.log('Conversations:', JSON.stringify(convs, null, 2));
    } catch (e) {
        console.error(e);
    } finally {
        await prisma.$disconnect();
    }
}

check();
