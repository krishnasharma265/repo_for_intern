import express from "express";

import helmet from "helmet";

import cookieParser from "cookie-parser";

import { settings } from "./config.js";

import {

    oauthRouter,

    issuerUrl,

    resourceServerUrl

} from "./provider.js";

import {

    consentRouter

} from "./routes/consent.routes.js";


const app = express();


app.disable("x-powered-by");


// Security middleware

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

                formAction: ["'self'"],

                frameAncestors: ["'none'"],

                baseUri: ["'none'"],

                upgradeInsecureRequests:

                    issuerUrl.protocol === "https:"

                        ? []

                        : null

            }

        },

        referrerPolicy: {

            policy: "same-origin"

        },

        strictTransportSecurity:

            issuerUrl.protocol === "https:"

                ? undefined

                : false

    })

);


// Request parsing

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


// Request logging

app.use((req, res, next) => {

    const startedAt = Date.now();


    res.on("finish", () => {

        console.log(

            `${req.method} ${req.path} ` +

            `${res.statusCode} ` +

            `${Date.now() - startedAt}ms`

        );

    });


    next();

});


// Health endpoint

app.get("/health", (_req, res) => {

    res.status(200).json({

        status: "healthy",

        service: "twiggy-oauth-server",

        environment: settings.NODE_ENV

    });

});


// Standard OAuth endpoints

app.use(oauthRouter);


// Twiggy login and consent endpoints

app.use(consentRouter);


// Start server

app.listen(

    settings.PORT,

    settings.HOST,

    () => {

        console.log("--------------------------------");

        console.log("Twiggy OAuth Server");

        console.log(

            `Listening: http://${settings.HOST}:${settings.PORT}`

        );

        console.log(

            `Issuer: ${issuerUrl.href}`

        );

        console.log(

            `MCP Resource: ${resourceServerUrl.href}`

        );

        console.log("--------------------------------");

    }

);