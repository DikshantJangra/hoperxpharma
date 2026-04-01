#!/bin/bash

# Sync Remote Neon DB to Local PostgreSQL efficiently
# 
# Why this is the best approach for compute:
# Even though `pg_dump` moves all data, it takes only a few seconds because PostgreSQL 
# streams the data efficiently. Since NeonDB charges for "active compute time", 
# running this fast `pg_dump` script keeps the database awake for the shortest 
# possible duration (just a few seconds), which uses way LESS compute time than a 
# custom Node.js/Prisma script that fetches records table by table in batches.

# Remote Neon DB Direct URL (No Pooler)
REMOTE_DB_URL="postgresql://neondb_owner:npg_hU6NpRLqWst2@ep-rapid-queen-a1xgr4f7.ap-southeast-1.aws.neon.tech/neondb?sslmode=require"

# Local DB URL
LOCAL_DB_URL="postgresql://postgres:postgres@localhost:5432/hoperxpharma"

echo "Starting sync from Remote NeonDB to Local Database..."
echo "Note: Using pg_dump to minimize active connection time and compute usage."

# Clean local DB's public schema before importing to prevent conflicts
echo "Cleaning local database schema..."
psql $LOCAL_DB_URL -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;"

# Dump and restore in one step (no local file kept, pipe directly)
echo "Downloading and syncing data..."
pg_dump --clean --if-exists --no-owner --no-privileges -d $REMOTE_DB_URL | psql -d $LOCAL_DB_URL -q

echo "============================================="
echo "Sync completed successfully in minimum time!"
echo "Your local database is now up to date."
echo "============================================="
