#!/bin/bash

# Email Verification Resend Feature Setup Script
# This script sets up the email verification resend feature

set -e  # Exit on error

echo "🚀 Setting up Email Verification Resend Feature"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

# Check if we're in the backend directory
if [ ! -f "package.json" ]; then
    echo "❌ Error: Please run this script from the backend directory"
    exit 1
fi

# Step 1: Apply database migration
echo "📊 Step 1: Applying database migration..."
node apply_email_verification_migration.js

if [ $? -ne 0 ]; then
    echo "❌ Migration failed. Please check the error above."
    exit 1
fi

echo ""
echo "✅ Migration applied successfully!"
echo ""

# Step 2: Pull Prisma schema
echo "📥 Step 2: Pulling Prisma schema from database..."
npx prisma db pull

if [ $? -ne 0 ]; then
    echo "⚠️  Warning: Prisma db pull failed. You may need to run it manually."
fi

echo ""

# Step 3: Generate Prisma client
echo "⚙️  Step 3: Generating Prisma client..."
npx prisma generate

if [ $? -ne 0 ]; then
    echo "❌ Prisma generate failed. Please check the error above."
    exit 1
fi

echo ""
echo "✅ Prisma client generated successfully!"
echo ""

# Step 4: Verify the setup
echo "🔍 Step 4: Verifying setup..."
echo ""

# Check if the service file exists
if [ -f "src/services/auth/emailVerificationService.js" ]; then
    echo "✅ Email verification service found"
else
    echo "❌ Email verification service not found"
    exit 1
fi

# Check if the routes file exists
if [ -f "src/routes/emailVerificationRoutes.js" ]; then
    echo "✅ Email verification routes found"
else
    echo "❌ Email verification routes not found"
    exit 1
fi

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "✨ Setup completed successfully!"
echo ""
echo "📝 Next steps:"
echo "   1. Restart your backend server: npm run dev"
echo "   2. Test the feature by trying to login with an unverified email"
echo "   3. Check the documentation: EMAIL_VERIFICATION_RESEND.md"
echo ""
echo "🔗 API Endpoints:"
echo "   POST /api/v1/auth/resend-verification"
echo "   GET  /api/v1/auth/resend-eligibility"
echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
