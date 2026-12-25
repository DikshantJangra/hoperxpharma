/**
 * API Error class
 */
export class ApiRequestError extends Error {
    public response: { status: number; data: any };

    constructor(
        public statusCode: number,
        message: string,
        public data?: any
    ) {
        super(message);
        this.name = 'ApiRequestError';
        this.response = { status: statusCode, data };
    }
}

export class OfflineError extends Error {
    constructor() {
        super('Network offline. Action queued for sync.');
        this.name = 'OfflineError';
    }
}
