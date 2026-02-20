
const fs = require('fs');

function generateGroupedDbml(prismaPath) {
    const content = fs.readFileSync(prismaPath, 'utf8');
    const lines = content.split('\n');
    let dbml = '// HopeRx Pharma Organized Schema\n\n';

    const domains = {
        'Identity & Access': [],
        'Organization & Auth': [],
        'Clinical & Patients': [],
        'Inventory & Catalog': [],
        'Retail & POS': [],
        'Financials & GST': [],
        'Messaging & Alerts': [],
        'Other': []
    };

    const rules = [
        { domain: 'Identity & Access', keywords: ['User', 'Role', 'Permission', 'AdminPin', 'MagicLink', 'AccessLog', 'AuditLog', 'Session'] },
        { domain: 'Organization & Auth', keywords: ['Store', 'Subscription', 'HardwareDevice', 'BusinessType', 'OperatingHours', 'Onboarding'] },
        { domain: 'Clinical & Patients', keywords: ['Patient', 'Prescriber', 'Prescription', 'Dispense', 'Refill', 'InteractionCheck', 'Allergy', 'Conditions'] },
        { domain: 'Inventory & Catalog', keywords: ['Drug', 'Medicine', 'Inventory', 'Batch', 'Stock', 'GRN', 'PurchaseOrder', 'HsnCode', 'Salt', 'Barcode'] },
        { domain: 'Retail & POS', keywords: ['Sale', 'Refund', 'Coupon', 'Loyalty', 'Basket', 'Draft', 'IDMapping'] },
        { domain: 'Financials & GST', keywords: ['GST', 'Invoice', 'Expense', 'CreditNote', 'Payment', 'Ledger', 'Bank', 'Settlement', 'Claim'] },
        { domain: 'Messaging & Alerts', keywords: ['Message', 'MessageLog', 'Email', 'WhatsApp', 'Conversation', 'Alert', 'Notification', 'Campaign'] }
    ];

    let currentTable = null;
    let tablesContent = '';
    let relations = [];
    let allModels = [];

    // First pass: extract tables and categorization
    for (let line of lines) {
        line = line.trim();
        if (line.startsWith('model ')) {
            currentTable = line.split(' ')[1];
            allModels.push(currentTable);

            // Categorize
            let assigned = false;
            for (const rule of rules) {
                if (rule.keywords.some(k => currentTable.includes(k))) {
                    domains[rule.domain].push(currentTable);
                    assigned = true;
                    break;
                }
            }
            if (!assigned) domains['Other'].push(currentTable);

            tablesContent += `Table ${currentTable} {\n`;
            continue;
        }
        if (currentTable && line === '}') {
            tablesContent += '}\n\n';
            currentTable = null;
            continue;
        }

        if (currentTable) {
            if (line.startsWith('@@')) continue;
            const parts = line.split(/\s+/);
            if (parts.length < 2) continue;

            let name = parts[0];
            let type = parts[1];

            if (line.includes('@relation')) {
                const targetModel = type.replace('?', '').replace('[]', '');
                const fieldMatch = line.match(/fields:\s*\[(.*?)\]/);
                const refMatch = line.match(/references:\s*\[(.*?)\]/);
                if (fieldMatch && refMatch) {
                    const localFields = fieldMatch[1].split(',').map(f => f.trim());
                    const remoteFields = refMatch[1].split(',').map(f => f.trim());
                    relations.push(`Ref: ${currentTable}.${localFields[localFields.length - 1]} > ${targetModel}.${remoteFields[remoteFields.length - 1]}`);
                }
                continue;
            }

            if (type.endsWith('[]') && type[0] === type[0].toUpperCase()) continue;
            if (type.endsWith('?') && type[0] === type[0].toUpperCase()) continue;

            let dbmlType = type.replace('?', '');
            let tags = [];
            if (line.includes('@id')) tags.push('pk');
            if (line.includes('@unique')) tags.push('unique');
            tablesContent += `  ${name} ${dbmlType} ${tags.length > 0 ? `[${tags.join(', ')}]` : ''}\n`;
        }
    }

    // Second pass: Build Groups
    for (const [domain, tables] of Object.entries(domains)) {
        if (tables.length === 0) continue;
        dbml += `TableGroup "${domain}" {\n`;
        tables.forEach(t => dbml += `  ${t}\n`);
        dbml += `}\n\n`;
    }

    dbml += tablesContent;
    dbml += '\n// Relationships\n';
    dbml += [...new Set(relations)].join('\n') + '\n';

    return dbml;
}

const dbml = generateGroupedDbml('prisma/schema.prisma');
fs.writeFileSync('hoperx_grouped.dbml', dbml);
console.log('Grouped DBML generated as hoperx_grouped.dbml');
