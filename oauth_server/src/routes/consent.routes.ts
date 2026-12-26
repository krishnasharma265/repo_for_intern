import { Router, type Request } from "express";

import { randomBytes } from "node:crypto";

import { rateLimit } from "express-rate-limit";

import { z } from "zod";

import { authenticateHandler } from "mcp-oauth-server";

import {
    oauthProvider,
    issuerUrl,
    OAUTH_SCOPES
} from "../provider.js";

import {
    authorizationStore
} from "../storage/authorization.store.js";

import {
    consentStore
} from "../storage/consent.store.js";

import {
    commerceService,
    CommerceAuthError
} from "../services/commerce.service.js";

import {
    renderConsentPage
} from "../views/consent.view.js";


export const consentRouter = Router();


// ============================================
// Configuration
// ============================================

const COOKIE_NAME = "twiggy_oauth_binding";

const COOKIE_TTL_MS = 10 * 60 * 1000;

const SECURE_COOKIE = issuerUrl.protocol === "https:";


// ============================================
// Validation schemas
// ============================================

const TokenSchema = z.string().regex(/^[a-f0-9]{64}$/);


const ConfirmationSchema = z.object({

    session_id: TokenSchema,

    csrf_token: TokenSchema,

    decision: z.enum(["approve", "deny"]),

    email: z.string().max(254).optional(),

    password: z.string().max(1024).optional()

});


function parseRequestedScopes(rawScope: string | undefined): string[] | null {
    if (!rawScope?.trim()) return null;

    const scopes = Array.from(new Set(rawScope.trim().split(/\s+/)));
    const supportedScopes = new Set<string>(OAUTH_SCOPES);

    if (scopes.some(scope => !supportedScopes.has(scope))) return null;
    if (!scopes.includes("mcp:tools")) return null;

    return scopes;
}


// ============================================
// Rate limiting
// ============================================

const confirmationLimiter = rateLimit({

    windowMs: 15 * 60 * 1000,

    max: 30,

    standardHeaders: true,

    legacyHeaders: false,

    message: {

        error: "too_many_requests",

        message: "Too many authorization attempts"

    }

});


// ============================================
// Verified user identity
// ============================================

const authenticatedUsers = new WeakMap<Request, string>();


// ============================================
// OAuth authorization handler
// ============================================

const completeAuthorization = authenticateHandler({

    provider: oauthProvider,

    getUser: async (req: Request): Promise<string> => {

        const userId = authenticatedUsers.get(req);

        if (!userId) {

            throw new Error(
                "Authenticated user not found"
            );

        }

        return userId;

    }

});


// ============================================
// Security headers
// ============================================

consentRouter.use((_req, res, next) => {

    res.setHeader(
        "Cache-Control",
        "no-store"
    );

    res.setHeader(
        "Pragma",
        "no-cache"
    );

    res.setHeader(
        "Referrer-Policy",
        "same-origin"
    );

    next();

});


// ============================================
// GET /consent
// ============================================

consentRouter.get("/consent", async (req, res) => {

    const parsed = TokenSchema.safeParse(
        req.query.transaction_id
    );


    if (!parsed.success) {

        res.status(400).send(
            "Invalid authorization transaction"
        );

        return;

    }


    // Retrieve and consume the authorization transaction.

    const transaction = authorizationStore.consume(
        parsed.data
    );


    if (!transaction) {

        res.status(400).send(
            "Authorization request expired or already used. " +
            "Please reconnect from your application."
        );

        return;

    }


    const scopes = parseRequestedScopes(transaction.params.scope);

    if (!scopes) {
        res.status(400).send("Invalid or unsupported authorization scopes");
        return;
    }

    try {

        // Retrieve existing browser binding.

        const existingBinding = TokenSchema.safeParse(
            req.cookies?.[COOKIE_NAME]
        );


        const browserBinding = existingBinding.success

            ? existingBinding.data

            : randomBytes(32).toString("hex");


        // Set secure browser binding cookie.

        res.cookie(

            COOKIE_NAME,

            browserBinding,

            {

                httpOnly: true,

                secure: SECURE_COOKIE,

                sameSite: "strict",

                path: "/",

                maxAge: COOKIE_TTL_MS

            }

        );


        // Create temporary consent session.

        const session = consentStore.create(

            {

                ...transaction.params,

                scope: scopes.join(" "),

                client_name: transaction.clientName

            },

            browserBinding

        );


        // Render Twiggy login and consent page.

        res.status(200).type("html").send(

            renderConsentPage({

                sessionId: session.id,

                csrfToken: session.csrfToken,

                clientName: transaction.clientName,

                redirectUri:
                    transaction.params.redirect_uri,

                scopes

            })

        );

    } catch {

        res.status(503).send(
            "Authorization service temporarily unavailable"
        );

    }

});


// ============================================
// POST /confirm
// ============================================

consentRouter.post(

    "/confirm",

    confirmationLimiter,

    async (req, res, next) => {

        // ----------------------------------------
        // Validate request origin
        // ----------------------------------------

        if (req.get("origin") !== issuerUrl.origin) {

            res.status(403).send(
                "Invalid request origin"
            );

            return;

        }


        // ----------------------------------------
        // Validate submitted form
        // ----------------------------------------

        const parsed = ConfirmationSchema.safeParse(
            req.body
        );


        if (!parsed.success) {

            res.status(400).send(
                "Invalid confirmation request"
            );

            return;

        }


        const {

            session_id,

            csrf_token,

            decision,

            email,

            password

        } = parsed.data;


        // ----------------------------------------
        // Validate browser binding
        // ----------------------------------------

        const bindingResult = TokenSchema.safeParse(
            req.cookies?.[COOKIE_NAME]
        );


        if (!bindingResult.success) {

            res.status(403).send(
                "Missing browser authorization binding"
            );

            return;

        }


        const browserBinding = bindingResult.data;


        // ----------------------------------------
        // Validate consent session and CSRF token
        // ----------------------------------------

        const session = consentStore.validate(

            session_id,

            csrf_token,

            browserBinding

        );


        if (!session) {

            res.status(403).send(
                "Invalid or expired consent session"
            );

            return;

        }


        const params = session.authorizationParams;
        const scopes = parseRequestedScopes(params.scope);

        if (!scopes) {
            res.status(400).send("Invalid authorization scopes");
            return;
        }


        // ========================================
        // User denies authorization
        // ========================================

        if (decision === "deny") {

            const consumed = consentStore.consume(

                session_id,

                csrf_token,

                browserBinding

            );


            if (!consumed) {

                res.status(403).send(
                    "Consent session already used"
                );

                return;

            }


            const redirectUrl = new URL(
                params.redirect_uri
            );


            redirectUrl.searchParams.set(

                "error",

                "access_denied"

            );


            redirectUrl.searchParams.set(

                "error_description",

                "The user denied the authorization request"

            );


            if (params.state !== undefined) {

                redirectUrl.searchParams.set(

                    "state",

                    params.state

                );

            }


            redirectUrl.searchParams.set(

                "iss",

                issuerUrl.href

            );


            res.redirect(303, redirectUrl.href);

            return;

        }


        // ========================================
        // User approves authorization
        // ========================================

        const renderError = (

            message: string,

            statusCode: number

        ) => {

            res.status(statusCode).type("html").send(

                renderConsentPage({

                    sessionId: session.id,

                    csrfToken: session.csrfToken,

                    clientName: params.client_name,

                    redirectUri: params.redirect_uri,

                    scopes,

                    error: message

                })

            );

        };


        // ----------------------------------------
        // Validate credentials
        // ----------------------------------------

        if (!email || !password) {

            renderError(

                "Email and password are required",

                400

            );

            return;

        }


        let userId: string;


        // ----------------------------------------
        // Authenticate real Twiggy user
        // ----------------------------------------

        try {

            const user = await commerceService.authenticate(

                email,

                password

            );


            userId = user.id;

        } catch (error) {

            if (error instanceof CommerceAuthError) {

                if (

                    [401, 403, 422].includes(
                        error.statusCode
                    )

                ) {

                    renderError(

                        "Invalid email or password",

                        401

                    );

                    return;

                }


                if (error.statusCode === 429) {

                    renderError(

                        "Too many login attempts. Try again later.",

                        429

                    );

                    return;

                }

            }


            renderError(

                "Authentication service temporarily unavailable",

                503

            );

            return;

        }


        // ----------------------------------------
        // Consume consent session
        // ----------------------------------------

        const consumed = consentStore.consume(

            session_id,

            csrf_token,

            browserBinding

        );


        if (!consumed) {

            res.status(403).send(
                "Consent session expired or already used"
            );

            return;

        }


        // ----------------------------------------
        // Store verified user identity
        // ----------------------------------------

        authenticatedUsers.set(req, userId);


        // ----------------------------------------
        // Restore trusted OAuth parameters
        // ----------------------------------------

        req.body = {

            ...consumed.authorizationParams

        };


        // ----------------------------------------
        // Continue to mounted OAuth router
        // ----------------------------------------

        next();

    }

);


// ============================================
// Complete OAuth authorization
// ============================================

consentRouter.use(

    "/confirm",

    (req, res, next) => {

        // Prevent direct access to authorization handler.

        if (!authenticatedUsers.has(req)) {

            res.status(403).json({

                error: "access_denied",

                error_description:
                    "Verified user authentication required"

            });

            return;

        }


        // Clean up verified identity when request ends.

        const cleanup = () => {

            authenticatedUsers.delete(req);

        };


        res.once("finish", cleanup);

        res.once("close", cleanup);


        next();

    },

    completeAuthorization

);