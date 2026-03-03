/**
 * Purchase Order Email Template Generator
 * Generates professional HTML email for sending POs to suppliers
 */

const formatCurrency = (amount) => {
    return `₹${Number(amount || 0).toFixed(2)}`;
};

const formatDate = (date) => {
    if (!date) return 'N/A';
    return new Date(date).toLocaleDateString('en-IN', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
    });
};

/**
 * Generate PO Email HTML
 */
function generatePOEmail({ po, store, recipientEmail }) {
    const items = po.items || [];
    const subtotal = Number(po.subtotal || 0);
    const total = Number(po.total || 0);
    const taxAmount = total - subtotal;

    // Generate items table rows
    const itemsHtml = items.map((item, index) => {
        const qty = Number(item.quantity || 0);
        const unitPrice = Number(item.unitPrice || 0);
        const discountPercent = Number(item.discountPercent || 0);
        const gstPercent = Number(item.gstPercent || 0);
        const lineTotal = qty * unitPrice * (1 - discountPercent / 100);

        return `
            <tr style="border-bottom: 1px solid #e5e7eb;">
                <td style="padding: 12px 8px; text-align: center; color: #6b7280;">${index + 1}</td>
                <td style="padding: 12px 8px;">
                    <div style="font-weight: 500; color: #111827;">${item.drug?.name || item.drugId}</div>
                    ${item.drug?.strength ? `<div style="font-size: 12px; color: #6b7280; margin-top: 2px;">${item.drug.strength}</div>` : ''}
                </td>
                <td style="padding: 12px 8px; text-align: center; color: #374151;">${qty} ${item.packUnit || 'Unit'}</td>
                <td style="padding: 12px 8px; text-align: right; color: #374151;">${formatCurrency(unitPrice)}</td>
                ${discountPercent > 0 ? `<td style="padding: 12px 8px; text-align: center; color: #059669;">${discountPercent}%</td>` : '<td style="padding: 12px 8px; text-align: center; color: #6b7280;">-</td>'}
                <td style="padding: 12px 8px; text-align: center; color: #6b7280;">${gstPercent}%</td>
                <td style="padding: 12px 8px; text-align: right; font-weight: 500; color: #111827;">${formatCurrency(lineTotal)}</td>
            </tr>
        `;
    }).join('');

    // Build store address
    const storeAddress = [
        store.addressLine1,
        store.addressLine2,
        store.city,
        store.state,
        store.pinCode
    ].filter(Boolean).join(', ');

    const html = `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Purchase Order ${po.poNumber}</title>
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: #f9fafb; line-height: 1.6;">
    <div style="max-width: 800px; margin: 0 auto; padding: 20px;">
        <!-- Header -->
        <div style="background: linear-gradient(135deg, #059669 0%, #047857 100%); color: white; padding: 32px; border-radius: 12px 12px 0 0; text-align: center;">
            <h1 style="margin: 0 0 8px 0; font-size: 28px; font-weight: 700;">Purchase Order</h1>
            <p style="margin: 0; font-size: 18px; opacity: 0.95;">${po.poNumber}</p>
        </div>

        <!-- Main Content -->
        <div style="background: white; padding: 32px; border-radius: 0 0 12px 12px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);">
            <!-- Greeting -->
            <div style="margin-bottom: 24px;">
                <p style="margin: 0 0 16px 0; font-size: 16px; color: #374151;">Dear ${po.supplier?.name || 'Supplier'},</p>
                <p style="margin: 0; font-size: 14px; color: #6b7280;">We would like to place the following purchase order. Please review the details below and confirm receipt.</p>
            </div>

            <!-- Order Info -->
            <div style="background: #f9fafb; border-radius: 8px; padding: 20px; margin-bottom: 24px; border-left: 4px solid #059669;">
                <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 16px;">
                    <div>
                        <div style="font-size: 12px; color: #6b7280; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 4px;">PO Number</div>
                        <div style="font-size: 16px; font-weight: 600; color: #111827;">${po.poNumber}</div>
                    </div>
                    <div>
                        <div style="font-size: 12px; color: #6b7280; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 4px;">Date</div>
                        <div style="font-size: 16px; font-weight: 600; color: #111827;">${formatDate(po.createdAt)}</div>
                    </div>
                    ${po.expectedDeliveryDate ? `
                    <div>
                        <div style="font-size: 12px; color: #6b7280; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 4px;">Expected Delivery</div>
                        <div style="font-size: 16px; font-weight: 600; color: #059669;">${formatDate(po.expectedDeliveryDate)}</div>
                    </div>
                    ` : ''}
                    ${po.paymentTerms ? `
                    <div>
                        <div style="font-size: 12px; color: #6b7280; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 4px;">Payment Terms</div>
                        <div style="font-size: 16px; font-weight: 600; color: #111827;">${po.paymentTerms}</div>
                    </div>
                    ` : ''}
                </div>
            </div>

            <!-- Store Details -->
            <div style="margin-bottom: 24px;">
                <h3 style="margin: 0 0 12px 0; font-size: 14px; font-weight: 600; color: #111827; text-transform: uppercase; letter-spacing: 0.5px;">Delivery Address</h3>
                <div style="padding: 16px; background: #f9fafb; border-radius: 8px; font-size: 14px; color: #374151;">
                    <div style="font-weight: 600; margin-bottom: 8px; color: #111827;">${store.name}</div>
                    ${storeAddress ? `<div style="margin-bottom: 4px;">${storeAddress}</div>` : ''}
                    ${store.phoneNumber ? `<div style="margin-bottom: 4px;">Phone: ${store.phoneNumber}</div>` : ''}
                    ${store.email ? `<div style="margin-bottom: 4px;">Email: ${store.email}</div>` : ''}
                    ${store.gstin ? `<div style="margin-bottom: 4px;">GSTIN: ${store.gstin}</div>` : ''}
                    ${store.licenseNumber ? `<div>License: ${store.licenseNumber}</div>` : ''}
                </div>
            </div>

            <!-- Items Table -->
            <div style="margin-bottom: 24px; overflow-x: auto;">
                <h3 style="margin: 0 0 12px 0; font-size: 14px; font-weight: 600; color: #111827; text-transform: uppercase; letter-spacing: 0.5px;">Order Items</h3>
                <table style="width: 100%; border-collapse: collapse; background: white; border: 1px solid #e5e7eb; border-radius: 8px; overflow: hidden;">
                    <thead>
                        <tr style="background: #f9fafb; border-bottom: 2px solid #e5e7eb;">
                            <th style="padding: 12px 8px; text-align: center; font-size: 12px; font-weight: 600; color: #6b7280; text-transform: uppercase;">#</th>
                            <th style="padding: 12px 8px; text-align: left; font-size: 12px; font-weight: 600; color: #6b7280; text-transform: uppercase;">Item</th>
                            <th style="padding: 12px 8px; text-align: center; font-size: 12px; font-weight: 600; color: #6b7280; text-transform: uppercase;">Quantity</th>
                            <th style="padding: 12px 8px; text-align: right; font-size: 12px; font-weight: 600; color: #6b7280; text-transform: uppercase;">Unit Price</th>
                            <th style="padding: 12px 8px; text-align: center; font-size: 12px; font-weight: 600; color: #6b7280; text-transform: uppercase;">Discount</th>
                            <th style="padding: 12px 8px; text-align: center; font-size: 12px; font-weight: 600; color: #6b7280; text-transform: uppercase;">GST</th>
                            <th style="padding: 12px 8px; text-align: right; font-size: 12px; font-weight: 600; color: #6b7280; text-transform: uppercase;">Amount</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${itemsHtml}
                    </tbody>
                </table>
            </div>

            <!-- Summary -->
            <div style="background: #f9fafb; border-radius: 8px; padding: 20px; margin-bottom: 24px;">
                <div style="display: flex; justify-content: space-between; margin-bottom: 12px; font-size: 14px;">
                    <span style="color: #6b7280;">Subtotal</span>
                    <span style="font-weight: 500; color: #374151;">${formatCurrency(subtotal)}</span>
                </div>
                <div style="display: flex; justify-content: space-between; margin-bottom: 12px; font-size: 14px;">
                    <span style="color: #6b7280;">Tax (GST)</span>
                    <span style="font-weight: 500; color: #374151;">${formatCurrency(taxAmount)}</span>
                </div>
                <div style="border-top: 2px solid #e5e7eb; padding-top: 12px; display: flex; justify-content: space-between; font-size: 18px;">
                    <span style="font-weight: 700; color: #111827;">Total Amount</span>
                    <span style="font-weight: 700; color: #059669;">${formatCurrency(total)}</span>
                </div>
            </div>

            ${po.notes ? `
            <!-- Notes -->
            <div style="margin-bottom: 24px;">
                <h3 style="margin: 0 0 12px 0; font-size: 14px; font-weight: 600; color: #111827; text-transform: uppercase; letter-spacing: 0.5px;">Additional Notes</h3>
                <div style="padding: 16px; background: #fef3c7; border-left: 4px solid #f59e0b; border-radius: 4px; font-size: 14px; color: #92400e;">
                    ${po.notes}
                </div>
            </div>
            ` : ''}

            <!-- Call to Action -->
            <div style="text-align: center; padding: 24px; background: linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%); border-radius: 8px; margin-bottom: 24px;">
                <p style="margin: 0 0 16px 0; font-size: 14px; color: #065f46; font-weight: 500;">Please confirm receipt of this order and provide an estimated delivery date.</p>
                ${store.email ? `
                <a href="mailto:${store.email}?subject=RE: Purchase Order ${po.poNumber}" style="display: inline-block; padding: 12px 32px; background: #059669; color: white; text-decoration: none; border-radius: 6px; font-weight: 600; font-size: 14px;">Reply to Confirm</a>
                ` : ''}
            </div>

            <!-- Footer -->
            <div style="text-align: center; padding-top: 24px; border-top: 1px solid #e5e7eb;">
                <p style="margin: 0 0 8px 0; font-size: 14px; color: #374151;">Thank you for your business!</p>
                <p style="margin: 0; font-size: 12px; color: #9ca3af;">This is an automated email. Please do not reply directly to this message.</p>
            </div>
        </div>

        <!-- Email Footer -->
        <div style="text-align: center; padding: 20px; font-size: 12px; color: #9ca3af;">
            <p style="margin: 0;">© ${new Date().getFullYear()} ${store.name}. All rights reserved.</p>
        </div>
    </div>
</body>
</html>
    `;

    return html;
}

module.exports = {
    generatePOEmail
};
