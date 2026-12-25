import express from "express";

import { settings } from "./config.js";

import {
    oauthRouter,
    issuerUrl,
    resourceServerUrl
} from "./provider.js";


const app = express();


app.disable("x-powered-by");


app.use(express.json({
    limit: "32kb"
}));


app.use(express.urlencoded({
    extended: false,
    limit: "32kb"
}));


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


app.get("/health", (_req, res) => {

    res.status(200).json({
        status: "healthy",
        service: "twiggy-oauth-server",
        environment: settings.NODE_ENV
    });

});


app.use(oauthRouter);


app.get("/consent", (_req, res) => {

    res.status(501).json({
        error: "not_implemented",
        message: "Twiggy authentication and consent flow is under development"
    });

});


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