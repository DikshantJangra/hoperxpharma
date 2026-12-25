const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const jwt = require('jsonwebtoken');

async function testApi() {
    const user = await prisma.user.findFirst();
    if (!user) {
        console.error("No users found");
        return;
    }

    // Generate valid token
    const token = jwt.sign({ userId: user.id, role: user.role }, process.env.JWT_SECRET || 'your-secret-key-change-this-in-production', { expiresIn: '1h' });

    try {
        const response = await fetch('http://localhost:3001/api/v1/grn/cmmax4zxg0003itmb9x9ejqsb/pdf', {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        console.log(`Status: ${response.status}`);
        const text = await response.text();
        console.log(`Response: ${text.substring(0, 1000)}`);
    } catch (e) {
        console.error(e);
    }
    process.exit(0);
}
testApi();
