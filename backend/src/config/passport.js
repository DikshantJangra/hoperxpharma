const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const db = require('./database');
const prisma = db.getClient();
const logger = require('./logger');
const userRepository = require('../repositories/userRepository');

passport.use(
    new GoogleStrategy(
        {
            clientID: process.env.GOOGLE_CLIENT_ID,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET,
            callbackURL: `${process.env.API_BASE_URL}/api/v1/auth/google/callback`,
            prompt: 'select_account',
            passReqToCallback: true, // Enable access to req (and query.state)
        },
        async (req, accessToken, refreshToken, profile, done) => {
            try {
                // Get intent from state (passed from /google route)
                // Google returns state in query params of the callback request
                const intent = req.query.state || 'login';

                // Robust profile extraction
                const email = profile.emails?.[0]?.value;
                const firstName = profile.name?.givenName || email?.split('@')[0];
                const lastName = profile.name?.familyName;

                if (!email) {
                    logger.error('Google OAuth: No email provided');
                    return done(null, false);
                }

                logger.info(`Google ${intent} attempt: ${email}`);

                // Check if user exists
                let user = await prisma.user.findUnique({
                    where: { email },
                    include: {
                        storeUsers: {
                            include: {
                                store: true
                            }
                        },
                        onboarding: true
                    }
                });

                // STRICT LOGIN ENFORCEMENT
                if (intent === 'login' && !user) {
                    logger.warn(`Login failed: User ${email} does not exist.`);
                    return done(null, false, { message: 'Account not found. Please sign up first.' });
                }

                if (user) {
                    logger.info(`User found: ${user.email}`);
                    return done(null, user);
                }

                // SIGNUP LOGIC (Only runs if intent === 'signup' AND user doesn't exist)
                logger.info(`Creating new user from Google: ${email}`);

                const employeeId = await userRepository.generateNextEmployeeId();
                const uniqueId = Date.now().toString(36) + Math.random().toString(36).substr(2, 5);
                const placeholderPhone = `000-${uniqueId}`;

                user = await prisma.user.create({
                    data: {
                        email,
                        firstName,
                        lastName,
                        phoneNumber: placeholderPhone,
                        passwordHash: 'oauth_user',
                        employeeId,
                        onboarding: {
                            create: {
                                currentStep: 1,
                                isComplete: false,
                                mode: null, // Explicitly null to trigger Welcome screen
                                completedSteps: [],
                                data: {}
                            }
                        }
                    },
                    include: {
                        storeUsers: {
                            include: {
                                store: true
                            }
                        },
                        onboarding: true
                    }
                });

                // Create initial RBAC role assignment - ADMIN for direct signups
                const roleRecord = await prisma.role.findFirst({
                    where: { name: 'ADMIN', builtIn: true }
                });
                if (roleRecord) {
                    await prisma.userRoleAssignment.create({
                        data: {
                            userId: user.id,
                            roleId: roleRecord.id,
                            storeId: null
                        }
                    });
                    logger.info(`Assigned ADMIN role to new user: ${email}`);
                }

                return done(null, user);
            } catch (error) {
                logger.error('Google OAuth Error:', error);
                return done(null, false, { message: 'Authentication failed' });
            }
        }
    )
);

// Serialize user for session (or JWT)
// Since we use JWT, we might not need session serialization if we manually issue token in callback.
// But Passport usually requires these for session support. 
// We will skip session support in route config `session: false`.
passport.serializeUser((user, done) => done(null, user.id));
passport.deserializeUser((id, done) => done(null, { id }));

module.exports = passport;
