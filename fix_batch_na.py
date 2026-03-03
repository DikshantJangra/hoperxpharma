import re

file_path = "/Users/dikshantjangra/Desktop/hoperxpharma/app/(main)/pos/new-sale/page.tsx"

with open(file_path, 'r') as f:
    lines = f.readlines()

# Find the line with "NO VALID STOCK FOUND" comment (around line 1050)
for i, line in enumerate(lines):
    if "NO VALID STOCK FOUND" in line:
        # Replace the else block starting from this line
        # Find the closing brace of this else block
        start_idx = i - 1  # The "} else {" line
        
        # Replace lines from start_idx onwards
        if i < len(lines) - 20:
            # Replace the problematic section
            lines[start_idx] = lines[start_idx].replace("} else {", "} else if (allowNegativeStock && batches.length > 0) {")
            lines[i] = lines[i].replace("NO VALID STOCK FOUND - Add first available batch (even if 0)", "NO VALID STOCK FOUND but negative stock allowed")
            
            # Find and update the batch validation
            for j in range(i, min(i + 30, len(lines))):
                if "if (anyBatch) {" in lines[j]:
                    lines[j] = lines[j].replace("if (anyBatch) {", "if (anyBatch && anyBatch.batchNumber && anyBatch.batchNumber !== 'N/A') {")
                    break
            
            # Find and update the console log
            for j in range(i, min(i + 30, len(lines))):
                if "Using fallback batch (0 stock)" in lines[j]:
                    lines[j] = lines[j].replace("Using fallback batch (0 stock)", "Using batch with negative stock allowed")
                    break
            
            # Find and update the missing batches message
            for j in range(i, min(i + 30, len(lines))):
                if 'missingBatches.push(`${item.drug?.name} (Out of Stock)`)' in lines[j]:
                    lines[j] = lines[j].replace("(Out of Stock)", "(Low Stock)")
                    # Add the else clause after this
                    indent = len(lines[j]) - len(lines[j].lstrip())
                    lines.insert(j + 1, " " * indent + "} else {\n")
                    lines.insert(j + 2, " " * indent + "console.log(`[Import] No valid batch found for ${item.drug.name}`);\n")
                    lines.insert(j + 3, " " * indent + "missingBatches.push(item.drug?.name || 'Unknown Drug');\n")
                    lines.insert(j + 4, " " * indent + "}\n")
                    lines.insert(j + 5, " " * (indent - 4) + "} else {\n")
                    lines.insert(j + 6, " " * indent + "console.log(`[Import] No valid stock found and negative stock not allowed`);\n")
                    lines.insert(j + 7, " " * indent + "missingBatches.push(item.drug?.name || 'Unknown Drug');\n")
                    lines.insert(j + 8, " " * (indent - 4) + "}\n")
                    break
        break

with open(file_path, 'w') as f:
    f.writelines(lines)

print("Fixed batch N/A issue")
