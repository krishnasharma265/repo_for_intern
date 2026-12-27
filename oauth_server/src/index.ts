import express from "express";

import helmet from "helmet";

import cookieParser from "cookie-parser";


import { settings } from "./config.js";


import {

    oauthRouter,

    oauthModel

} from "./provider.js";


import {

    consentRouter

} from "./routes/consent.routes.js";


import {

    pool,

    checkDatabaseConnection,

    closeDatabasePool

} from "./database/pool.js";


import {

    startCleanupJob

} from "./jobs/cleanup.job.js";

import {
    internalRouter
} from "./routes/internal.routes.js";


// ============================================
// Express application
// ============================================

const app = express();

app.set("trust proxy", 1);

const isProduction = settings.NODE_ENV === "production";

const isHttps = new URL(

    settings.OAUTH_ISSUER

).protocol === "https:";


// ============================================
// Security middleware
// ============================================

app.disable("x-powered-by");


app.use(

    helmet({

        contentSecurityPolicy: {

            directives: {

                defaultSrc: ["'none'"],

                styleSrc: [

                    "'self'",

                    "'unsafe-inline'"

                ],

                scriptSrc: ["'none'"],

                imgSrc: ["'self'"],

                formAction:[
                    "'self'",
                    "https://claude.ai"
                ],

                frameAncestors: ["'none'"],

                baseUri: ["'none'"],

                upgradeInsecureRequests:

                    isHttps ? [] : null

            }

        },

        referrerPolicy: {

            policy: "same-origin"

        },

        strictTransportSecurity:

            isProduction && isHttps

                ? {

                    maxAge: 31536000,

                    includeSubDomains: false

                }

                : false

    })

);


// ============================================
// Request parsing
// ============================================

app.use(

    express.json({

        limit: "32kb"

    })

);


app.use(

    express.urlencoded({

        extended: false,

        limit: "32kb"

    })

);


app.use(cookieParser());


// ============================================
// Request logging
// ============================================

app.use((req, res, next) => {

    const startedAt = Date.now();


    res.once("finish", () => {

        console.log(

            `${req.method} ${req.path} ` +

            `${res.statusCode} ` +

            `${Date.now() - startedAt}ms`

        );

    });


    next();

});


// ============================================
// Health check
// ============================================

app.get("/health", async (_req, res) => {

    res.setHeader("Cache-Control", "no-store");


    try {

        await pool.query("SELECT 1");


        res.status(200).json({

            status: "healthy",

            service: "twiggy-oauth-server",

            database: "connected",

            storage: "postgresql"

        });

    } catch {

        res.status(503).json({

            status: "unhealthy",

            service: "twiggy-oauth-server",

            database: "unavailable"

        });

    }

});


// ============================================
// OAuth and consent routes
// ============================================

app.use("/internal", internalRouter);

app.use(oauthRouter);

app.use(consentRouter);

// ============================================
// Server startup
// ============================================

async function startServer(): Promise<void> {

    await checkDatabaseConnection();


    const server = app.listen(

        settings.PORT,

        settings.HOST,

        () => {

            console.log(

                `[OAuth] Server running at ` +

                `http://${settings.HOST}:${settings.PORT}`

            );


            console.log(

                `[OAuth] Issuer: ${settings.OAUTH_ISSUER}`

            );


            console.log(

                "[OAuth] Storage: PostgreSQL"

            );

        }

    );


    const stopCleanupJob = startCleanupJob(oauthModel);


    let shuttingDown = false;


    // ========================================
    // Graceful shutdown
    // ========================================

    async function shutdown(

        signal: string,

        exitCode = 0

    ): Promise<void> {

        if (shuttingDown) {

            return;

        }


        shuttingDown = true;


        console.log(

            `[OAuth] Received ${signal}, shutting down...`

        );


        const forceShutdown = setTimeout(() => {

            console.error("[OAuth] Shutdown timed out");

            process.exit(1);

        }, 10_000);


        forceShutdown.unref();


        try {

            const closeHttpServer = new Promise<void>(

                (resolve, reject) => {

                    server.close((error) => {

                        if (error) {

                            reject(error);

                        } else {

                            resolve();

                        }

                    });

                }

            );


            await stopCleanupJob();


            await closeHttpServer;


            await closeDatabasePool();


            console.log("[OAuth] Shutdown complete");


            process.exitCode = exitCode;

        } catch (error) {

            console.error(

                "[OAuth] Shutdown failed:",

                error

            );

            process.exitCode = 1;

        } finally {

            clearTimeout(forceShutdown);

        }

    }


    server.once("error", (error) => {

        console.error("[OAuth] HTTP server error:", error.message);

        void shutdown("SERVER_ERROR", 1);

    });


    process.once("SIGINT", () => {

        void shutdown("SIGINT");

    });


    process.once("SIGTERM", () => {

        void shutdown("SIGTERM");

    });

}


// ============================================
// Entry point
// ============================================

export default app;

if (process.env.VERCEL !== "1") {
startServer().catch(async (error) => {

    console.error(

        "[OAuth] Startup failed:",

        error

    );


    try {

        await closeDatabasePool();

    } finally {

        process.exitCode = 1;

    }

});
}
