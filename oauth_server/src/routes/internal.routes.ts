import { Router } from "express";

import { z } from "zod";

import {
    requireInternalAuth
} from "../middleware/internal-auth.middleware.js";

import {
    tokenVerificationService
} from "../services/token-verification.service.js";


export const internalRouter = Router();


// ============================================
// Request validation
// ============================================

const TokenVerificationSchema = z.object({

    token: z.string()
        .min(1)
        .max(4096)

}).strict();


// ============================================
// Internal response security
// ============================================

internalRouter.use((_req, res, next) => {

    res.setHeader(

        "Cache-Control",

        "no-store"

    );


    res.setHeader(

        "Pragma",

        "no-cache"

    );


    next();

});


// ============================================
// Authenticate internal service
// ============================================

internalRouter.use(requireInternalAuth);


// ============================================
// POST /internal/token/verify
// ============================================

internalRouter.post(

    "/token/verify",

    async (req, res): Promise<void> => {

        const parsed = TokenVerificationSchema.safeParse(

            req.body

        );


        if (!parsed.success) {

            res.status(400).json({

                error: "invalid_request"

            });

            return;

        }


        try {

            const result = await tokenVerificationService.verify(

                parsed.data.token

            );


            res.status(200).json(result);

        } catch {

            console.error(

                "[Internal Auth] Token verification failed"

            );


            res.status(503).json({

                error: "temporarily_unavailable"

            });

        }

    }

);