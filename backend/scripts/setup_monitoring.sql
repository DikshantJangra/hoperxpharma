-- =====================================================
-- Script: setup_monitoring.sql
-- Phase: 10.1 (Monitoring & Observability - Database Monitoring)
-- Tasks: T10.1.1, T10.1.2, T10.1.3, T10.1.4
-- Description: Set up database monitoring infrastructure
-- =====================================================

-- Prerequisites:
-- 1. PostgreSQL 12+ with pg_stat_statements extension
-- 2. Superuser or appropriate permissions
-- 3. Backup database before running

-- =====================================================
-- T10.1.1: Set up pg_stat_statements for query monitoring
-- =====================================================

-- Enable pg_stat_statements extension
CREATE EXTENSION IF NOT EXISTS pg_stat_statements;

-- Configure pg_stat_statements (add to postgresql.conf)
/*
shared_preload_libraries = 'pg_stat_statements'
pg_stat_statements.max = 10000
pg_stat_statements.track = all
pg_stat_statements.track_utility = on
pg_stat_statements.save = on
*/

-- Create view for slow queries
CREATE OR REPLACE VIEW slow_queries AS
SELECT 
    query,
    calls,
    total_exec_time,
    mean_exec_time,
    max_exec_time,
    min_exec_time,
    stddev_exec_time,
    rows,
    100.0 * shared_blks_hit / NULLIF(shared_blks_hit + shared_blks_read, 0) AS cache_hit_ratio
FROM pg_stat_statements
WHERE mean_exec_time > 100  -- Queries slower than 100ms
ORDER BY mean_exec_time DESC
LIMIT 100;

COMMENT ON VIEW slow_queries IS 'Top 100 slowest queries by mean execution time';

-- Create view for most called queries
CREATE OR REPLACE VIEW most_called_queries AS
SELECT 
    query,
    calls,
    total_exec_time,
    mean_exec_time,
    rows,
    100.0 * shared_blks_hit / NULLIF(shared_blks_hit + shared_blks_read, 0) AS cache_hit_ratio
FROM pg_stat_statements
ORDER BY calls DESC
LIMIT 100;

COMMENT ON VIEW most_called_queries IS 'Top 100 most frequently called queries';

-- Create view for queries with low cache hit ratio
CREATE OR REPLACE VIEW cache_miss_queries AS
SELECT 
    query,
    calls,
    shared_blks_hit,
    shared_blks_read,
    100.0 * shared_blks_hit / NULLIF(shared_blks_hit + shared_blks_read, 0) AS cache_hit_ratio
FROM pg_stat_statements
WHERE shared_blks_read > 0
ORDER BY cache_hit_ratio ASC
LIMIT 100;

COMMENT ON VIEW cache_miss_queries IS 'Queries with lowest cache hit ratio';

-- =====================================================
-- T10.1.2: Configure slow query logging
-- =====================================================

-- Configure slow query logging (add to postgresql.conf)
/*
log_min_duration_statement = 100  -- Log queries slower than 100ms
log_line_prefix = '%t [%p]: [%l-1] user=%u,db=%d,app=%a,client=%h '
log_checkpoints = on
log_connections = on
log_disconnections = on
log_duration = off
log_lock_waits = on
log_statement = 'none'
log_temp_files = 0
*/

-- Create table to store slow query logs
CREATE TABLE IF NOT EXISTS "SlowQueryLog" (
    "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
    "query" TEXT NOT NULL,
    "duration" DECIMAL(10, 3) NOT NULL,
    "executedAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "userId" TEXT,
    "database" TEXT,
    "application" TEXT,
    "clientIp" TEXT,
    "parameters" JSONB,
    "planText" TEXT,
    "createdAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);

COMMENT ON TABLE "SlowQueryLog" IS 'Log of slow queries for analysis';

CREATE INDEX IF NOT EXISTS "SlowQueryLog_duration_idx" ON "SlowQueryLog"("duration" DESC);
CREATE INDEX IF NOT EXISTS "SlowQueryLog_executedAt_idx" ON "SlowQueryLog"("executedAt");
CREATE INDEX IF NOT EXISTS "SlowQueryLog_userId_idx" ON "SlowQueryLog"("userId");

-- =====================================================
-- T10.1.3: Monitor connection pool usage
-- =====================================================

-- Create view for connection statistics
CREATE OR REPLACE VIEW connection_stats AS
SELECT 
    datname AS database,
    usename AS username,
    application_name,
    client_addr,
    state,
    COUNT(*) AS connection_count,
    MAX(EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - state_change))) AS max_idle_seconds
FROM pg_stat_activity
WHERE pid != pg_backend_pid()
GROUP BY datname, usename, application_name, client_addr, state
ORDER BY connection_count DESC;

COMMENT ON VIEW connection_stats IS 'Current connection statistics by database, user, and state';

-- Create view for connection pool health
CREATE OR REPLACE VIEW connection_pool_health AS
SELECT 
    (SELECT setting::int FROM pg_settings WHERE name = 'max_connections') AS max_connections,
    (SELECT COUNT(*) FROM pg_stat_activity) AS current_connections,
    (SELECT COUNT(*) FROM pg_stat_activity WHERE state = 'active') AS active_connections,
    (SELECT COUNT(*) FROM pg_stat_activity WHERE state = 'idle') AS idle_connections,
    (SELECT COUNT(*) FROM pg_stat_activity WHERE state = 'idle in transaction') AS idle_in_transaction,
    (SELECT COUNT(*) FROM pg_stat_activity WHERE wait_event_type IS NOT NULL) AS waiting_connections,
    ROUND(100.0 * (SELECT COUNT(*) FROM pg_stat_activity) / 
          (SELECT setting::int FROM pg_settings WHERE name = 'max_connections'), 2) AS usage_percent;

COMMENT ON VIEW connection_pool_health IS 'Overall connection pool health metrics';

-- Create table to track connection pool metrics over time
CREATE TABLE IF NOT EXISTS "ConnectionPoolMetrics" (
    "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
    "timestamp" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "maxConnections" INTEGER NOT NULL,
    "currentConnections" INTEGER NOT NULL,
    "activeConnections" INTEGER NOT NULL,
    "idleConnections" INTEGER NOT NULL,
    "idleInTransaction" INTEGER NOT NULL,
    "waitingConnections" INTEGER NOT NULL,
    "usagePercent" DECIMAL(5, 2) NOT NULL,
    "createdAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);

COMMENT ON TABLE "ConnectionPoolMetrics" IS 'Historical connection pool metrics';

CREATE INDEX IF NOT EXISTS "ConnectionPoolMetrics_timestamp_idx" ON "ConnectionPoolMetrics"("timestamp");

-- Function to record connection pool metrics
CREATE OR REPLACE FUNCTION record_connection_pool_metrics()
RETURNS VOID AS $$
BEGIN
    INSERT INTO "ConnectionPoolMetrics" (
        "maxConnections",
        "currentConnections",
        "activeConnections",
        "idleConnections",
        "idleInTransaction",
        "waitingConnections",
        "usagePercent"
    )
    SELECT 
        max_connections,
        current_connections,
        active_connections,
        idle_connections,
        idle_in_transaction,
        waiting_connections,
        usage_percent
    FROM connection_pool_health;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION record_connection_pool_metrics IS 'Record current connection pool metrics (run as scheduled job every 5 minutes)';

-- =====================================================
-- T10.1.4: Monitor table bloat and vacuum effectiveness
-- =====================================================

-- Create view for table bloat
CREATE OR REPLACE VIEW table_bloat AS
SELECT 
    schemaname,
    tablename,
    pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename)) AS total_size,
    pg_size_pretty(pg_relation_size(schemaname||'.'||tablename)) AS table_size,
    pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename) - pg_relation_size(schemaname||'.'||tablename)) AS index_size,
    n_live_tup AS live_tuples,
    n_dead_tup AS dead_tuples,
    ROUND(100.0 * n_dead_tup / NULLIF(n_live_tup + n_dead_tup, 0), 2) AS dead_tuple_percent,
    last_vacuum,
    last_autovacuum,
    last_analyze,
    last_autoanalyze
FROM pg_stat_user_tables
ORDER BY n_dead_tup DESC;

COMMENT ON VIEW table_bloat IS 'Table bloat and vacuum statistics';

-- Create view for tables needing vacuum
CREATE OR REPLACE VIEW tables_needing_vacuum AS
SELECT 
    schemaname,
    tablename,
    n_live_tup AS live_tuples,
    n_dead_tup AS dead_tuples,
    ROUND(100.0 * n_dead_tup / NULLIF(n_live_tup + n_dead_tup, 0), 2) AS dead_tuple_percent,
    last_vacuum,
    last_autovacuum,
    EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - COALESCE(last_autovacuum, last_vacuum, '1970-01-01'::timestamp))) / 3600 AS hours_since_vacuum
FROM pg_stat_user_tables
WHERE n_dead_tup > 1000  -- More than 1000 dead tuples
AND (
    n_dead_tup > n_live_tup * 0.1  -- More than 10% dead tuples
    OR last_autovacuum IS NULL
    OR last_autovacuum < CURRENT_TIMESTAMP - INTERVAL '7 days'
)
ORDER BY dead_tuple_percent DESC;

COMMENT ON VIEW tables_needing_vacuum IS 'Tables that need vacuum based on dead tuple ratio';

-- Create view for index bloat
CREATE OR REPLACE VIEW index_bloat AS
SELECT 
    schemaname,
    tablename,
    indexname,
    pg_size_pretty(pg_relation_size(indexrelid)) AS index_size,
    idx_scan AS index_scans,
    idx_tup_read AS tuples_read,
    idx_tup_fetch AS tuples_fetched,
    CASE 
        WHEN idx_scan = 0 THEN 'UNUSED'
        WHEN idx_scan < 100 THEN 'RARELY USED'
        ELSE 'ACTIVE'
    END AS usage_status
FROM pg_stat_user_indexes
ORDER BY pg_relation_size(indexrelid) DESC;

COMMENT ON VIEW index_bloat IS 'Index size and usage statistics';

-- Create table to track vacuum operations
CREATE TABLE IF NOT EXISTS "VacuumLog" (
    "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
    "tableName" TEXT NOT NULL,
    "vacuumType" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "completedAt" TIMESTAMP(3),
    "duration" DECIMAL(10, 3),
    "deadTuplesBefore" BIGINT,
    "deadTuplesAfter" BIGINT,
    "pagesRemoved" BIGINT,
    "success" BOOLEAN DEFAULT true,
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);

COMMENT ON TABLE "VacuumLog" IS 'Log of vacuum operations';

CREATE INDEX IF NOT EXISTS "VacuumLog_tableName_idx" ON "VacuumLog"("tableName");
CREATE INDEX IF NOT EXISTS "VacuumLog_startedAt_idx" ON "VacuumLog"("startedAt");

-- =====================================================
-- Additional monitoring views
-- =====================================================

-- Database size and growth
CREATE OR REPLACE VIEW database_size AS
SELECT 
    datname AS database,
    pg_size_pretty(pg_database_size(datname)) AS size,
    pg_database_size(datname) AS size_bytes
FROM pg_database
WHERE datname NOT IN ('template0', 'template1', 'postgres')
ORDER BY pg_database_size(datname) DESC;

COMMENT ON VIEW database_size IS 'Database sizes';

-- Table sizes
CREATE OR REPLACE VIEW table_sizes AS
SELECT 
    schemaname,
    tablename,
    pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename)) AS total_size,
    pg_size_pretty(pg_relation_size(schemaname||'.'||tablename)) AS table_size,
    pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename) - pg_relation_size(schemaname||'.'||tablename)) AS index_size,
    pg_total_relation_size(schemaname||'.'||tablename) AS total_size_bytes
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY pg_total_relation_size(schemaname||'.'||tablename) DESC;

COMMENT ON VIEW table_sizes IS 'Table and index sizes';

-- Lock monitoring
CREATE OR REPLACE VIEW current_locks AS
SELECT 
    l.locktype,
    l.database,
    l.relation::regclass AS relation,
    l.page,
    l.tuple,
    l.virtualxid,
    l.transactionid,
    l.mode,
    l.granted,
    a.usename,
    a.query,
    a.state,
    a.wait_event_type,
    a.wait_event
FROM pg_locks l
LEFT JOIN pg_stat_activity a ON l.pid = a.pid
WHERE l.pid != pg_backend_pid()
ORDER BY l.granted, l.mode;

COMMENT ON VIEW current_locks IS 'Current database locks';

-- Long-running queries
CREATE OR REPLACE VIEW long_running_queries AS
SELECT 
    pid,
    usename,
    application_name,
    client_addr,
    state,
    query,
    EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - query_start)) AS duration_seconds,
    query_start,
    state_change,
    wait_event_type,
    wait_event
FROM pg_stat_activity
WHERE state != 'idle'
AND pid != pg_backend_pid()
AND query_start < CURRENT_TIMESTAMP - INTERVAL '30 seconds'
ORDER BY query_start;

COMMENT ON VIEW long_running_queries IS 'Queries running longer than 30 seconds';

-- =====================================================
-- Monitoring functions
-- =====================================================

-- Function to get query plan for slow query
CREATE OR REPLACE FUNCTION get_query_plan(p_query TEXT)
RETURNS TABLE (plan TEXT) AS $$
BEGIN
    RETURN QUERY EXECUTE 'EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT) ' || p_query;
EXCEPTION
    WHEN OTHERS THEN
        RETURN QUERY SELECT 'Error getting plan: ' || SQLERRM;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION get_query_plan IS 'Get execution plan for a query';

-- Function to kill long-running queries
CREATE OR REPLACE FUNCTION kill_long_running_queries(p_max_duration_seconds INTEGER DEFAULT 300)
RETURNS TABLE (
    killed_pid INTEGER,
    username TEXT,
    query TEXT,
    duration_seconds NUMERIC
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        a.pid,
        a.usename,
        a.query,
        EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - a.query_start))
    FROM pg_stat_activity a
    WHERE a.state != 'idle'
    AND a.pid != pg_backend_pid()
    AND EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - a.query_start)) > p_max_duration_seconds
    AND pg_terminate_backend(a.pid);
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION kill_long_running_queries IS 'Terminate queries running longer than specified duration';

-- Function to reset pg_stat_statements
CREATE OR REPLACE FUNCTION reset_query_stats()
RETURNS VOID AS $$
BEGIN
    PERFORM pg_stat_statements_reset();
    RAISE NOTICE 'Query statistics reset';
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION reset_query_stats IS 'Reset pg_stat_statements statistics';

-- =====================================================
-- Cleanup functions
-- =====================================================

-- Function to clean up old monitoring data
CREATE OR REPLACE FUNCTION cleanup_monitoring_data(p_retention_days INTEGER DEFAULT 90)
RETURNS JSONB AS $$
DECLARE
    v_slow_query_count INTEGER;
    v_connection_metrics_count INTEGER;
    v_vacuum_log_count INTEGER;
BEGIN
    -- Clean up slow query logs
    DELETE FROM "SlowQueryLog"
    WHERE "executedAt" < CURRENT_TIMESTAMP - (p_retention_days || ' days')::INTERVAL;
    GET DIAGNOSTICS v_slow_query_count = ROW_COUNT;
    
    -- Clean up connection pool metrics
    DELETE FROM "ConnectionPoolMetrics"
    WHERE "timestamp" < CURRENT_TIMESTAMP - (p_retention_days || ' days')::INTERVAL;
    GET DIAGNOSTICS v_connection_metrics_count = ROW_COUNT;
    
    -- Clean up vacuum logs
    DELETE FROM "VacuumLog"
    WHERE "startedAt" < CURRENT_TIMESTAMP - (p_retention_days || ' days')::INTERVAL;
    GET DIAGNOSTICS v_vacuum_log_count = ROW_COUNT;
    
    RETURN jsonb_build_object(
        'slowQueryLogsDeleted', v_slow_query_count,
        'connectionMetricsDeleted', v_connection_metrics_count,
        'vacuumLogsDeleted', v_vacuum_log_count
    );
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION cleanup_monitoring_data IS 'Clean up old monitoring data (run as scheduled job)';

-- =====================================================
-- Verification
-- =====================================================

DO $$
BEGIN
    RAISE NOTICE 'Verifying monitoring setup...';
    
    IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_stat_statements') THEN
        RAISE NOTICE '✓ pg_stat_statements extension enabled';
    ELSE
        RAISE WARNING '⚠ pg_stat_statements extension not enabled';
    END IF;
    
    IF EXISTS (SELECT 1 FROM information_schema.views WHERE table_name = 'slow_queries') THEN
        RAISE NOTICE '✓ Monitoring views created';
    END IF;
    
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'SlowQueryLog') THEN
        RAISE NOTICE '✓ Monitoring tables created';
    END IF;
    
    RAISE NOTICE 'Monitoring setup completed!';
    RAISE NOTICE '';
    RAISE NOTICE 'Next steps:';
    RAISE NOTICE '1. Configure postgresql.conf with recommended settings';
    RAISE NOTICE '2. Restart PostgreSQL to apply configuration';
    RAISE NOTICE '3. Set up scheduled jobs to run monitoring functions';
    RAISE NOTICE '4. Configure alerting based on monitoring views';
END $$;

-- =====================================================
-- Usage Examples
-- =====================================================

-- Example 1: View slow queries
-- SELECT * FROM slow_queries LIMIT 10;

-- Example 2: View connection pool health
-- SELECT * FROM connection_pool_health;

-- Example 3: View tables needing vacuum
-- SELECT * FROM tables_needing_vacuum;

-- Example 4: Record connection pool metrics
-- SELECT record_connection_pool_metrics();

-- Example 5: View long-running queries
-- SELECT * FROM long_running_queries;

-- Example 6: Kill long-running queries (> 5 minutes)
-- SELECT * FROM kill_long_running_queries(300);

-- Example 7: Clean up old monitoring data
-- SELECT cleanup_monitoring_data(90);

-- Example 8: Reset query statistics
-- SELECT reset_query_stats();

-- =====================================================
-- Recommended Scheduled Jobs
-- =====================================================

/*
-- Add these to your cron or pg_cron:

-- Every 5 minutes: Record connection pool metrics
SELECT record_connection_pool_metrics();

-- Every hour: Clean up expired data
SELECT cleanup_monitoring_data(90);

-- Daily: Check for tables needing vacuum
SELECT * FROM tables_needing_vacuum;

-- Weekly: Review slow queries
SELECT * FROM slow_queries LIMIT 50;
*/
