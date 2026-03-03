require('dotenv').config({ path: './backend/.env' });
const grnService = require('./backend/src/services/grn/grnService');
const pdfService = require('./backend/src/services/pdf/pdfService');

async function test() {
    try {
        const grn = await grnService.getGRNById('cmmax4zxg0003itmb9x9ejqsb');
        if (!grn) throw new Error("GRN Not Found");
        await pdfService.generateGRNPdf(grn);
        console.log("PDF Generation Success!");
    } catch (e) {
        console.error("ERROR:");
        console.error(e);
    }
    process.exit(0);
}
test();
