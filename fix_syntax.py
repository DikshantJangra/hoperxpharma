#!/usr/bin/env python3
import re

file_path = "/Users/dikshantjangra/Desktop/hoperxpharma/app/(main)/pos/new-sale/page.tsx"

with open(file_path, 'r') as f:
    content = f.read()

# Find and replace the problematic section with correct syntax
old_section = r'} else \{\s+console\.log\(`\[Import\] No valid stock found\. All batches:`.*?\} else \{\s+console\.log\(`\[Import\] No batches exist at all'

new_section = '''} else if (allowNegativeStock && batches.length > 0) {
                            const anyBatch = batches[0];
                            if (anyBatch && anyBatch.batchNumber && anyBatch.batchNumber !== 'N/A') {
                                console.log(`[Import] Using batch with negative stock allowed:`, anyBatch.batchNumber);
                                newItems.push({
                                    id: anyBatch.drug?.id || anyBatch.drugId || item.drug.id,
                                    name: anyBatch.drug?.name || item.drug.name,
                                    sku: item.drug.sku || item.drug.id,
                                    batchId: anyBatch.id,
                                    batchNumber: anyBatch.batchNumber,
                                    location: anyBatch.location,
                                    expiryDate: anyBatch.expiryDate,
                                    stock: Number(anyBatch.baseUnitQuantity),
                                    mrp: Number(anyBatch.mrp),
                                    qty: Number(item.quantityPrescribed) || 1,
                                    discount: 0,
                                    gstRate: Number(anyBatch.drug?.gstRate || item.drug.gstRate) || 5,
                                    type: 'RX',
                                    baseUnit: anyBatch.drug?.baseUnit || item.drug.baseUnit,
                                    displayUnit: anyBatch.drug?.displayUnit || item.drug.displayUnit,
                                    unit: item.unit || item.drug.displayUnit,
                                    conversionFactor: item.conversionFactor || item.drug.conversionFactor || 1,
                                    unitConfigurations: item.drug.unitConfigurations
                                });
                                missingBatches.push(`${item.drug?.name} (Low Stock)`);
                            } else {
                                missingBatches.push(item.drug?.name || 'Unknown Drug');
                            }
                        } else {
                            missingBatches.push(item.drug?.name || 'Unknown Drug');
                        }
                    } catch (err) {
                        console.error('Error fetching batches for', item.drug?.name, err);
                        missingBatches.push(item.drug?.name || 'Unknown Drug');
                    }
                }
            }

            if (newItems.length > 0) {
                setBasketItems(newItems);

                if (substitutions.length > 0 || missingBatches.length > 0) {
                    const messages = [];

                    if (substitutions.length > 0) {
                        messages.push(`⚠️ Batch Substitutions (${substitutions.length}):`);
                        substitutions.forEach(sub => {
                            let msg = `• ${sub.drug}: ${sub.reason}`;
                            messages.push(msg);
                        });
                    }

                    if (missingBatches.length > 0) {
                        messages.push(`\\n❌ Out of Stock (${missingBatches.length}):`);
                        missingBatches.forEach(drug => messages.push(`• ${drug}`));
                    }

                    toast.warning(
                        <div className="text-sm">
                            <div className="font-bold mb-2">Prescription Import Summary</div>
                            <div className="space-y-1 max-h-60 overflow-y-auto">
                                {messages.map((msg, i) => (
                                    <div key={i} className="whitespace-pre-wrap">{msg}</div>
                                ))}
                            </div>
                            <div className="mt-2 text-xs opacity-75">
                                Please review the imported items and adjust quantities if needed.
                            </div>
                        </div>,
                        {
                            duration: 10000,
                        }
                    );
                }
            } else {
                toast.warning('No available batches found for prescription items');
            }

        } catch (error) {
            console.error("Import error:", error);
            toast.error('Error importing prescription');
        } finally {
            setIsLoadingRx(false);
            setImportStatus(null);
        }
    };'''

# Use a more targeted replacement
lines = content.split('\n')
new_lines = []
i = 0
while i < len(lines):
    if 'NO VALID STOCK FOUND but negative stock allowed' in lines[i]:
        # Found the problematic section, replace it
        # Skip until we find the end of the problematic block
        while i < len(lines) and 'catch (err)' not in lines[i]:
            i += 1
        # Now we're at the catch block, keep it
        new_lines.append(lines[i])
        i += 1
    else:
        new_lines.append(lines[i])
        i += 1

# Write back
with open(file_path, 'w') as f:
    f.write('\n'.join(new_lines))

print("Fixed syntax error")
