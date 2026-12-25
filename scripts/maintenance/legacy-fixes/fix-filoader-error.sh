#!/bin/bash

# Fix for FiLoader ReferenceError
# This error occurs when Next.js build cache is stale

echo "🔧 Fixing FiLoader ReferenceError..."
echo ""

# Navigate to project root
cd "$(dirname "$0")"

# Step 1: Remove Next.js cache
echo "1️⃣ Removing .next directory..."
if [ -d ".next" ]; then
    rm -rf .next
    echo "   ✅ .next directory removed"
else
    echo "   ℹ️  .next directory not found (already clean)"
fi

# Step 2: Remove node_modules/.cache
echo ""
echo "2️⃣ Removing node_modules cache..."
if [ -d "node_modules/.cache" ]; then
    rm -rf node_modules/.cache
    echo "   ✅ node_modules/.cache removed"
else
    echo "   ℹ️  node_modules/.cache not found"
fi

# Step 3: Clear Next.js cache directory
echo ""
echo "3️⃣ Clearing Next.js cache..."
if [ -d ".next/cache" ]; then
    rm -rf .next/cache
    echo "   ✅ .next/cache cleared"
fi

echo ""
echo "✅ Cache cleared successfully!"
echo ""
echo "📝 Next steps:"
echo "   1. Stop your dev server (Ctrl+C)"
echo "   2. Run: npm run dev"
echo "   3. Refresh your browser"
echo ""
echo "If the error persists:"
echo "   - Try: rm -rf node_modules && npm install"
echo "   - Or: npm run build (to rebuild)"
echo ""
