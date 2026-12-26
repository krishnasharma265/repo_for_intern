import assert from "node:assert/strict";

import {
    PostgresOAuthServerModel
} from "../models/postgres-oauth.model.js";

import {
    closeDatabasePool
} from "../database/pool.js";


async function main(): Promise<void> {

    try {

        const accessToken = process.env.ACCESS_TOKEN;

        const clientId = process.env.CLIENT_ID;


        assert.ok(
            accessToken,
            "ACCESS_TOKEN is missing"
        );

        assert.ok(
            clientId,
            "CLIENT_ID is missing"
        );


        const model = new PostgresOAuthServerModel();


        const token = await model.getAccessToken(

            accessToken

        );


        assert.ok(
            token,
            "Access token not found"
        );


        assert.equal(

            token.clientId,

            clientId

        );


        assert.ok(token.userId);

        assert.ok(token.grantId);

        assert.ok(token.expiresAt > new Date());


        console.log("[PASS] Access token survived restart");

        console.log("[PASS] Client identity preserved");

        console.log("[PASS] User identity preserved");

        console.log("[PASS] Grant identity preserved");

        console.log("[PASS] Token remains valid");


    } finally {

        await closeDatabasePool();

    }

}


main().catch((error) => {

    console.error("[FAIL]", error);

    process.exitCode = 1;

});