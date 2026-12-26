import type {
    Request,
    Response,
    NextFunction
} from "express";

import {
    createHash,
    timingSafeEqual
} from "node:crypto";

import { settings } from "../config.js";


function digest(value: string): Buffer {

    return createHash("sha256")
        .update(value, "utf8")
        .digest();

}


const expectedKey = digest(
    settings.INTERNAL_SERVICE_KEY
);


export function requireInternalAuth(

    req: Request,

    res: Response,

    next: NextFunction

): void {

    const providedKey = req.get(
        "X-Internal-Service-Key"
    );


    if (!providedKey) {

        res.status(401).json({

            error: "unauthorized"

        });

        return;

    }


    const providedDigest = digest(providedKey);


    const authorized = timingSafeEqual(

        providedDigest,

        expectedKey

    );


    if (!authorized) {

        res.status(401).json({

            error: "unauthorized"

        });

        return;

    }


    next();

}