const fs = require('fs');
let code = fs.readFileSync('components/grn/ReceivingCard.tsx', 'utf8');

code = code.replace(
`        if (field === 'packQty' || field === 'packSize') {
            const pQty = field === 'packQty' ? finalValue : (item.receivedQty || 0);
            updates.receivedQty = (Number(pQty) || 0);
        }`,
`        if (field === 'receivedQty' || field === 'packSize') {
            updates.receivedQty = field === 'receivedQty' ? finalValue : (item.receivedQty || 0);
        }`);

code = code.replace(
`        if (field === 'packQty' || field === 'packSize') {
            const pQty = field === 'packQty' ? finalValue : (updatedSplit.receivedQty || 0);
            updatedSplit.receivedQty = (Number(pQty) || 0);
        }`,
`        if (field === 'receivedQty' || field === 'packSize') {
            const rQty = field === 'receivedQty' ? finalValue : (updatedSplit.receivedQty || 0);
            updatedSplit.receivedQty = (Number(rQty) || 0);
        }`);

code = code.replace(/packQty/g, 'receivedQty');

fs.writeFileSync('components/grn/ReceivingCard.tsx', code);
console.log('Done');
