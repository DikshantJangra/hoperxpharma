const express = require('express');

jest.mock('../../src/middlewares/auth', () => ({
    authenticate: (req, res, next) => {
        req.user = { id: 'user-1' };
        next();
    },
}));

jest.mock('../../src/middlewares/rbac', () => ({
    requireStoreAccess: (req, res, next) => {
        req.storeId = 'store-1';
        next();
    },
    requirePharmacist: (req, res, next) => {
        req.storeId = 'store-1';
        next();
    },
}));

jest.mock('../../src/middlewares/auditLogger', () => ({
    logActivity: () => (req, res, next) => next(),
}));

jest.mock('../../src/controllers/patients/patientController', () => {
    const ok = (name) => (req, res) => res.status(200).json({ handler: name, params: req.params, body: req.body });
    return {
        searchPatients: ok('searchPatients'),
        getPatients: ok('getPatients'),
        getPatientStats: ok('getPatientStats'),
        getDebtors: ok('getDebtors'),
        getStoreCreditPolicy: ok('getStoreCreditPolicy'),
        updateStoreCreditPolicy: ok('updateStoreCreditPolicy'),
        getRefillsDue: ok('getRefillsDue'),
        syncRefills: ok('syncRefills'),
        getAllConsents: ok('getAllConsents'),
        createConsent: ok('createConsent'),
        withdrawConsent: ok('withdrawConsent'),
        createInsurance: (req, res) => res.status(201).json({ handler: 'createInsurance', params: req.params, body: req.body }),
        updateInsurance: ok('updateInsurance'),
        getPatientById: ok('getPatientById'),
        getPatientInsights: ok('getPatientInsights'),
        getCreditAssessment: ok('getCreditAssessment'),
        updatePatient: ok('updatePatient'),
        deletePatient: ok('deletePatient'),
        getPatientHistory: ok('getPatientHistory'),
        getPatientConsents: ok('getPatientConsents'),
        processRefill: ok('processRefill'),
        getAdherence: ok('getAdherence'),
        recordAdherence: ok('recordAdherence'),
        getLedger: ok('getLedger'),
        getUnpaidInvoices: ok('getUnpaidInvoices'),
        syncBalance: ok('syncBalance'),
        processPayment: ok('processPayment'),
        createPatient: (req, res) => res.status(201).json({ handler: 'createPatient', body: req.body }),
    };
});

jest.mock('../../src/controllers/patients/patientRelationController', () => ({
    addRelation: (req, res) => res.status(201).json({ handler: 'addRelation' }),
    getRelations: (req, res) => res.status(200).json({ handler: 'getRelations' }),
    updateRelation: (req, res) => res.status(200).json({ handler: 'updateRelation' }),
    removeRelation: (req, res) => res.status(200).json({ handler: 'removeRelation' }),
}));

const patientsRoutes = require('../../src/routes/v1/patients.routes');
const {
    patientCreateSchema,
    patientUpdateSchema,
    insuranceCreateSchema,
} = require('../../src/validators/patient.validator');

describe('Patient Validators & Routes', () => {
    describe('patientCreateSchema', () => {
        test('accepts quick-add payload without lastName and normalizes +91/0 phone, gender, and empty strings', () => {
            const parsed = patientCreateSchema.parse({
                firstName: 'Aarav',
                lastName: '   ',
                phoneNumber: '+91 98765-43210',
                gender: 'male',
                email: '',
                dateOfBirth: '1995-04-12',
                pinCode: '',
            });

            expect(parsed.firstName).toBe('Aarav');
            expect(parsed.lastName).toBe('');
            expect(parsed.phoneNumber).toBe('9876543210');
            expect(parsed.gender).toBe('MALE');
            expect(parsed.email).toBeUndefined();
            expect(parsed.pinCode).toBeUndefined();
            expect(parsed.dateOfBirth).toBe('1995-04-12T00:00:00.000Z');
        });

        test('normalizes leading 0 phone numbers and rejects invalid phone numbers', () => {
            const parsed = patientCreateSchema.parse({
                firstName: 'Meera',
                phoneNumber: '09876543210',
                gender: 'Female',
            });
            expect(parsed.phoneNumber).toBe('9876543210');
            expect(parsed.gender).toBe('FEMALE');

            expect(() => patientCreateSchema.parse({
                firstName: 'Bad',
                phoneNumber: '1234567890',
            })).toThrow(/Invalid Indian phone number/);
        });
    });

    describe('patientUpdateSchema', () => {
        test('accepts partial updates with lowercase gender and empty optional strings', () => {
            const parsed = patientUpdateSchema.parse({
                gender: 'other',
                email: '',
                phoneNumber: '+919123456789',
            });
            expect(parsed.gender).toBe('OTHER');
            expect(parsed.email).toBeUndefined();
            expect(parsed.phoneNumber).toBe('9123456789');
        });
    });

    describe('insuranceCreateSchema', () => {
        test('accepts either validUntil or validTo and requires at least one', () => {
            const withValidUntil = insuranceCreateSchema.parse({
                provider: 'Star Health',
                policyNumber: 'POL-100',
                validUntil: '2027-12-31',
            });
            expect(withValidUntil.validUntil).toBe('2027-12-31');

            const withValidTo = insuranceCreateSchema.parse({
                provider: 'HDFC ERGO',
                policyNumber: 'POL-200',
                validTo: '2028-01-31',
            });
            expect(withValidTo.validTo).toBe('2028-01-31');

            expect(() => insuranceCreateSchema.parse({
                provider: 'Missing Expiry',
                policyNumber: 'POL-300',
            })).toThrow(/Valid until date is required/);
        });
    });

    describe('patients.routes.js HTTP wiring', () => {
        let server;
        let baseUrl;

        beforeAll(async () => {
            const app = express();
            app.use(express.json());
            app.use('/api/v1/patients', patientsRoutes);
            app.use((err, req, res, next) => {
                res.status(err.statusCode || 500).json({ error: err.message });
            });
            server = app.listen(0, '127.0.0.1');
            await new Promise((resolve) => server.once('listening', resolve));
            baseUrl = `http://127.0.0.1:${server.address().port}/api/v1/patients`;
        });

        afterAll(async () => {
            await new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
        });

        test('GET /stats resolves before parameterized /:id route', async () => {
            const res = await fetch(`${baseUrl}/stats`);
            const body = await res.json();
            expect(res.status).toBe(200);
            expect(body.handler).toBe('getPatientStats');
        });

        test('POST /:id/insurance hits createInsurance and accepts validTo', async () => {
            const res = await fetch(`${baseUrl}/pat-123/insurance`, {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({
                    provider: 'ICICI Lombard',
                    policyNumber: 'IC-999',
                    validTo: '2027-06-30',
                }),
            });
            const body = await res.json();
            expect(res.status).toBe(201);
            expect(body.handler).toBe('createInsurance');
            expect(body.params.id).toBe('pat-123');
            expect(body.body.validTo).toBe('2027-06-30');
        });

        test('POST / accepts quick-add customer without lastName and strips empty fields', async () => {
            const res = await fetch(`${baseUrl}`, {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({
                    firstName: 'Walkin',
                    phoneNumber: '+91 9811122233',
                    gender: 'female',
                    email: '',
                }),
            });
            const body = await res.json();
            expect(res.status).toBe(201);
            expect(body.handler).toBe('createPatient');
            expect(body.body.lastName).toBe('');
            expect(body.body.phoneNumber).toBe('9811122233');
            expect(body.body.gender).toBe('FEMALE');
            expect(body.body.email).toBeUndefined();
        });
    });
});
