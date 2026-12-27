# AGENTS.md - HoperX Pharma Development Guide

Guidelines for AI agents in the HoperX Pharma codebase.

## Project Overview

- **Frontend**: Next.js 15 with App Router (React 18)
- **Backend**: Express.js with TypeScript
- **Database**: PostgreSQL with Prisma ORM
- **Styling**: Tailwind CSS

---

## Build/Lint/Test Commands

### Frontend (Root)
```bash
npm run dev                    # Start Next.js dev server
npm run dev:https              # Start with HTTPS
npm run build                  # Build Next.js app
npm run start                  # Run production server
npm run lint                   # Run ESLint
npm run typecheck              # Run frontend TypeScript check
npm run test                   # Run frontend/shared unit tests (tests/unit/*.test.ts)
npm run test:backend           # Run backend Jest suite
npm run typecheck:backend      # Run backend TypeScript check
npm run check                  # Run all typechecks, lint, frontend unit tests, and backend tests
npm run seed:medicines         # Seed medicine master data
npm run generate:client        # Generate Prisma client
```

### Backend (./backend)
```bash
cd backend
npm run dev                    # Start Express server with nodemon
npm run test                   # Run Jest tests
npm run test:watch            # Run Jest in watch mode
npm run test:coverage         # Run with coverage
npm run type-check            # TypeScript check
npm run build                 # Generate Prisma client (no database access)
npm run migrate               # Deploy migrations
npm run seed                  # Run database seeder
```

### Running a Single Test
```bash
cd backend
npm test -- --testPathPattern="image-deduplication"
```

---

## Code Style Guidelines

### Versions & Config
- **Frontend**: TypeScript 5, React 18, Next.js 15
- **Backend**: TypeScript 5.3, Express.js 5
- Both have `strict: true` enabled

### Imports

**Frontend:**
```typescript
"use client"
import { useState, useEffect } from 'react';
import { apiClient } from '@/lib/api-client';
// @/* maps to project root
```

**Backend:**
```typescript
import { PrismaClient } from '@prisma/client';
import { Request, Response } from 'express';
```

### Naming Conventions

| Element | Convention | Example |
|---------|------------|---------|
| Files | kebab-case | `auth-api.ts` |
| Components | PascalCase | `PaymentHistory.tsx` |
| Functions | camelCase | `getPaymentHistory()` |
| Constants | UPPER_SNAKE | `MAX_RETRY_COUNT` |
| Types/Interfaces | PascalCase | `UserProfile` |
| Database models | PascalCase | `User`, `Medicine` |

### Component Structure

```typescript
"use client"
import { useState, useEffect, useCallback } from 'react';

interface Props {
  storeId: string;
  limit?: number;
}

export function Component({ storeId, limit = 50 }: Props) {
  const [data, setData] = useState<Type[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {}, [storeId]);
  useEffect(() => { if (storeId) load(); }, [storeId, load]);

  return <div>{/* JSX */}</div>;
}
```

### Error Handling

**Frontend:**
```typescript
try {
  const data = await apiClient.get('/endpoint');
} catch (err) {
  console.error('Failed:', err);
  setError('User message');
} finally {
  setLoading(false);
}
```

**Backend:**
```typescript
const validateRequest = (req: Request, res: Response, next: NextFunction) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }
  next();
};
```

### State Management
- **Zustand** - global client state (`lib/store/`)
- **React Query** - server state
- **useState/useReducer** - local component state

### API Patterns
```typescript
// Frontend
import { apiClient } from '@/lib/api-client';
const response = await apiClient.post('/endpoint', data);

// Backend
router.post('/endpoint', validateRequest, authenticate, controller.handler);
```

### Database (Prisma)
```typescript
// Use transactions for multi-step DB operations
const result = await prisma.$transaction(async (tx) => {
  const user = await tx.user.create({ data });
  await tx.log.create({ data: { action: 'USER_CREATED', userId: user.id }});
  return user;
});
```

### Testing (Jest)
```typescript
import { describe, it, expect } from '@jest/globals';

describe('Feature', () => {
  it('should work', async () => {
    expect(await service.method(input)).toEqual(expected);
  });
});
```

---

## Project Structure

```text
hoperxpharma/
├── app/                    # Next.js App Router routes, layouts, and API routes
├── backend/                # Express API, Prisma schema, migrations, tests, and manual diagnostics
├── components/             # React UI grouped by product area
├── contexts/               # React context providers
├── data/                   # Checked-in application data
├── docs/                   # Maintained guides, architecture, exports, and archive
├── hooks/                  # Reusable React hooks
├── lib/                    # Frontend APIs, state, services, types, and utilities
├── pages/                  # Pages Router compatibility entry points
├── playwright/             # Browser tests, fixtures, configuration, and artifacts
├── public/                 # Static assets
├── scripts/                # Maintained project and data utilities
├── src/                    # Legacy JavaScript components and services
├── tests/                  # Unit, E2E, load, and manual checks
├── types/                  # Shared TypeScript declarations
└── utils/                  # Shared utility modules
```

Keep Next.js-required entry points and framework configuration at the repository root. Historical implementation reports belong in `docs/archive/implementation-notes/`; one-off repair scripts belong in `scripts/maintenance/legacy-fixes/`; manual diagnostics belong in `tests/manual/`.
---

## Environment Variables

- Root `.env.local`: `NEXT_PUBLIC_API_URL=http://localhost:8000`
- Backend `.env`: `DATABASE_URL`, `JWT_SECRET`, `PORT=8000`

---

## Key Dependencies

**Frontend:** next (^15.5.9), react (^18.2.0), zustand (^5.0.8), @tanstack/react-query (^5.90.12), zod (^4.1.13), react-hook-form (^7.66.1), tailwindcss (^3.4.1)

**Backend:** express (^5.1.0), prisma (^6.18.0), joi/zod, winston, jsonwebtoken

---

## Notes

1. Use `"use client"` at top of client component files
2. Frontend `/api/*` routes proxy to backend (next.config.ts)
3. Always use `$transaction` for multi-step DB ops
4. Use Winston logger in backend, console.error in frontend
5. Zod for frontend, Joi/express-validator for backend
6. Check `.env.example` for required variables
