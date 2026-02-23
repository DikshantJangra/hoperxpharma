#!/bin/bash

# Migrate all toast imports to sonner

echo "Migrating toast imports to sonner..."

# Find all TypeScript/TSX files
find /Users/dikshantjangra/Desktop/hoperxpharma/components /Users/dikshantjangra/Desktop/hoperxpharma/app /Users/dikshantjangra/Desktop/hoperxpharma/lib -type f \( -name "*.ts" -o -name "*.tsx" \) | while read file; do
    # Skip if already using sonner
    if grep -q "from ['\"]sonner['\"]" "$file" 2>/dev/null; then
        continue
    fi
    
    # Check if file uses toast
    if grep -q "toast\." "$file" 2>/dev/null; then
        # Add sonner import at the top after other imports
        if ! grep -q "import.*toast.*from" "$file"; then
            # Add import after the last import statement
            sed -i '' '/^import/a\
import { toast } from "sonner";
' "$file"
        else
            # Replace existing toast import
            sed -i '' "s/import.*toast.*from.*/import { toast } from \"sonner\";/" "$file"
        fi
        echo "Updated: $file"
    fi
done

echo "Migration complete!"
