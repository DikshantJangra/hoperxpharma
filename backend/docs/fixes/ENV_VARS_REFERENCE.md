# Environment Variables for Memory Optimization

## 🎯 Quick Setup for Render Free Tier

Copy these to your Render Dashboard → Environment:

```bash
# Core Settings
NODE_ENV=production
PORT=10000
LOG_LEVEL=warn

# Memory Optimization (Disable Background Jobs)
DISABLE_SCHEDULER=true
DISABLE_PAYMENT_JOBS=true
DISABLE_BEHAVIORAL_JOBS=true
ENABLE_WORKERS=false
ENABLE_TYPESENSE_KEEPALIVE=false

# Your existing variables
DATABASE_URL=<your-database-url>
JWT_SECRET=<your-jwt-secret>
FRONTEND_URL=https://hoperxpharma.vercel.app
# ... add other required variables
```

## 📊 Memory Impact

| Variable | Impact | Savings |
|----------|--------|---------|
| `LOG_LEVEL=warn` | Reduces console output | ~10MB |
| `DISABLE_SCHEDULER=true` | Disables cron jobs | ~20MB |
| `DISABLE_PAYMENT_JOBS=true` | Disables payment workers | ~15MB |
| `DISABLE_BEHAVIORAL_JOBS=true` | Disables analytics | ~15MB |
| `ENABLE_WORKERS=false` | Disables WhatsApp workers | ~50MB |
| File logging disabled (code) | No log files | ~168MB |
| **Total Savings** | | **~278MB** |

## 🔄 For Paid Plans (512MB+ RAM)

```bash
# Enable all features
DISABLE_SCHEDULER=false
DISABLE_PAYMENT_JOBS=false
DISABLE_BEHAVIORAL_JOBS=false
ENABLE_WORKERS=true
ENABLE_TYPESENSE_KEEPALIVE=true
LOG_LEVEL=info
```

## 🧪 Local Development

```bash
# .env.local
NODE_ENV=development
ENABLE_WORKERS=true
LOG_LEVEL=debug
# All jobs enabled by default in dev
```

## ⚡ Quick Commands

```bash
# Deploy to Render
git add .
git commit -m "fix: optimize memory for Render"
git push

# Check logs
render logs -s hoperxpharma-backend --tail

# Test health
curl https://hoperxpharma.onrender.com/api/v1/health
```
