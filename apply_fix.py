#!/usr/bin/env python3

file_path = "/Users/dikshantjangra/Desktop/hoperxpharma/app/(main)/pos/new-sale/page.tsx"

with open(file_path, 'r') as f:
    content = f.read()

# Simple replacement: change the condition to check allowNegativeStock
old = "} else {\n                            console.log(`[Import] No valid stock found. All batches:`, batches);\n                            // NO VALID STOCK FOUND - Add first available batch (even if 0) to show item in POS\n                            const anyBatch = batches[0];\n                            if (anyBatch) {"

new = "} else if (allowNegativeStock && batches.length > 0) {\n                            const anyBatch = batches[0];\n                            if (anyBatch && anyBatch.batchNumber && anyBatch.batchNumber !== 'N/A') {"

content = content.replace(old, new)

# Update the message
content = content.replace(
    "missingBatches.push(`${item.drug?.name} (Out of Stock)`);\n                            } else {\n                                console.log(`[Import] No batches exist at all for ${item.drug.name}`);\n                                missingBatches.push(item.drug?.name || 'Unknown Drug');\n                            }",
    "missingBatches.push(`${item.drug?.name} (Low Stock)`);\n                            } else {\n                                missingBatches.push(item.drug?.name || 'Unknown Drug');\n                            }\n                        } else {\n                            missingBatches.push(item.drug?.name || 'Unknown Drug');\n                        }"
)

with open(file_path, 'w') as f:
    f.write(content)

print("Applied clean fix")
