const dotenv = require('dotenv');

// Load environment variables FIRST
dotenv.config();

// Validate environment variables BEFORE loading other modules
// Validate environment variables BEFORE loading other modules
const validateEnv = require('./config/env.validator');
validateEnv();
const validatedEnv = process.env;

console.log('Starting HopeRxPharma Backend (Restarted)...');
console.log(`Environment: ${validatedEnv.NODE_ENV}`);
console.log(`[System] Backend restarts applied. DB Stability & Dashboard Fixes ENABLED.`);
console.log(`Port: ${validatedEnv.PORT}`);
console.log(`Database URL configured: ${validatedEnv.DATABASE_URL ? 'Yes' : 'No'}`);

try {
    var app = require('./app');
    console.log('App loaded');
    var database = require('./config/database');
    console.log('Database module loaded');
    var logger = require('./config/logger');
    console.log('Logger loaded');
} catch (error) {
    console.error('Failed to load modules:', error.message);
    console.error(error.stack);
    process.exit(1);
}

const PORT = validatedEnv.PORT;
const DATABASE_RETRY_DELAY_MS = 30 * 1000;
const backgroundWorkersEnabled = process.env.ENABLE_WORKERS === 'true'
    || (validatedEnv.NODE_ENV !== 'production' && process.env.ENABLE_WORKERS !== 'false');
let databaseRetryTimer = null;
let databaseServicesInitialized = false;
let isShuttingDown = false;

const initializeDatabaseServices = () => {
    // Initialize Alert Event Listener (connects events to alerts)
    const alertEventListener = require('./events/alertEventListener');
    alertEventListener.initialize();
    logger.info('✅ Alert event system initialized');

    // Initialize Scheduler (only if not disabled)
    if (backgroundWorkersEnabled && process.env.DISABLE_SCHEDULER !== 'true') {
        const schedulerService = require('./services/schedulerService');
        schedulerService.init();
        logger.info('✅ Scheduler service initialized');
    } else {
        logger.info('⏸️  Scheduler disabled');
    }

    // Initialize Payment Background Jobs (only if not disabled)
    if (backgroundWorkersEnabled && process.env.DISABLE_PAYMENT_JOBS !== 'true') {
        const { initializeJobs } = require('./jobs');
        initializeJobs();
        logger.info('✅ Payment background jobs initialized');
    } else {
        logger.info('⏸️  Payment jobs disabled');
    }

    // Initialize Indian Pharmacy System Background Jobs (only if not disabled)
    if (backgroundWorkersEnabled && process.env.DISABLE_BEHAVIORAL_JOBS !== 'true') {
        const { startDailyBehavioralScoringJob } = require('./jobs/dailyBehavioralScoringJob');
        startDailyBehavioralScoringJob();
        logger.info('✅ Indian Pharmacy behavioral jobs scheduled');
    } else {
        logger.info('⏸️  Behavioral jobs disabled');
    }

    // Initialize Typesense Keep-Alive (Production Only)
    if (validatedEnv.NODE_ENV === 'production' && validatedEnv.TYPESENSE_HOST && process.env.ENABLE_TYPESENSE_KEEPALIVE === 'true') {
        const { checkTypesenseHealth } = require('./lib/typesense/client');

        setInterval(async () => {
            try {
                const isHealthy = await checkTypesenseHealth();
                if (isHealthy) {
                    logger.info('✅ Typesense keep-alive ping successful');
                } else {
                    logger.warn('⚠️ Typesense health check returned unhealthy status');
                }
            } catch (error) {
                logger.warn('⚠️ Typesense keep-alive ping failed:', error.message);
            }
        }, 10 * 60 * 1000);

        logger.info('✅ Typesense keep-alive initialized (10-minute interval)');
    }
};

const connectDatabase = async () => {
    try {
        await database.connect();
        logger.info('✅ Database connected');
    } catch (error) {
        logger.error('Database is unavailable; API remains online and will retry.', {
            error: error.message,
        });

        if (!isShuttingDown) {
            databaseRetryTimer = setTimeout(() => {
                databaseRetryTimer = null;
                void connectDatabase();
            }, DATABASE_RETRY_DELAY_MS);
        }
        return;
    }

    if (!databaseServicesInitialized) {
        initializeDatabaseServices();
        databaseServicesInitialized = true;
    }
};

// Keep HTTP health and liveness endpoints available while the database is recovering.
const server = app.listen(PORT, '0.0.0.0', () => {
    logger.info(`Server is running on port http://localhost:${PORT}`);
    logger.info('API Documentation: /api-docs');
    logger.info('Health Check: /api/v1/health');
});

const gracefulShutdown = async (signal) => {
    if (isShuttingDown) return;
    isShuttingDown = true;
    if (databaseRetryTimer) clearTimeout(databaseRetryTimer);
    logger.info(`${signal} received. Starting graceful shutdown...`);

    server.close(async () => {
        logger.info('HTTP server closed');
        await database.disconnect();
        logger.info('Database connection closed');
        process.exit(0);
    });

    setTimeout(() => {
        logger.error('Forced shutdown after timeout');
        process.exit(1);
    }, 10000);
};

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

process.once('SIGUSR2', () => {
    logger.info('SIGUSR2 received (Nodemon restart). Closing database...');
    isShuttingDown = true;
    if (databaseRetryTimer) clearTimeout(databaseRetryTimer);
    database.disconnect().then(() => process.kill(process.pid, 'SIGUSR2'));
});

process.on('uncaughtException', (error) => {
    logger.error('Uncaught Exception:', error);
    gracefulShutdown('uncaughtException');
});

process.on('unhandledRejection', (reason, promise) => {
    logger.error('Unhandled Rejection at:', promise, 'reason:', reason);
    gracefulShutdown('unhandledRejection');
});

void connectDatabase();
