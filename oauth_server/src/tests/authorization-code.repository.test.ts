import assert from "node:assert/strict";

import {
    randomUUID,
    randomBytes,
    createHash
} from "node:crypto";

import type {
    AuthorizationCode,
    OAuthClientInformationFull
} from "mcp-oauth-server";

import {
    authorizationCodeRepository as repository
} from "../repositories/authorization-code.repository.js";

import {
    pool,
    closeDatabasePool
} from "../database/pool.js";

import { hashToken } from "../utils/token-hash.js";


// ============================================
// Test client
// ============================================

const client: OAuthClientInformationFull = {

    client_id: randomUUID(),

    client_name: "Authorization Code Test Client",

    redirect_uris: [
        "http://localhost:9000/callback"
    ],

    grant_types: [
        "authorization_code",
        "refresh_token"
    ],

    response_types: ["code"],

    token_endpoint_auth_method: "none"

};


const userId = randomUUID();


// ============================================
// Generate test authorization code
// ============================================

function createAuthorizationCode(

    overrides: Partial<AuthorizationCode> = {}

): AuthorizationCode {

    const verifier = randomBytes(32)
        .toString("base64url");

    const challenge = createHash("sha256")
        .update(verifier)
        .digest("base64url");


    return {

        authorizationCode: randomBytes(32).toString("hex"),

        clientId: client.client_id,

        userId,

        grantId: randomUUID(),

        codeChallenge: challenge,

        redirectUri: client.redirect_uris[0],

        scopes: ["mcp:tools"],

        state: randomUUID(),

        resource: "http://localhost:8001/mcp",

        expiresAt: new Date(Date.now() + 300_000),

        ...overrides

    };

}


// ============================================
// Run integration tests
// ============================================

async function main(): Promise<void> {

    try {

        // ========================================
        // Test 1: Save authorization code
        // ========================================

        const code = createAuthorizationCode();

        await repository.saveAuthorizationCode(
            code,
            client
        );

        console.log("[PASS] Authorization code saved");


        // ========================================
        // Test 2: Verify hashed storage
        // ========================================

        const stored = await pool.query<{ code_hash: string }>(

            `
            SELECT code_hash

            FROM oauth.authorization_codes

            WHERE code_hash = $1
            `,

            [hashToken(code.authorizationCode)]

        );


        assert.equal(stored.rowCount, 1);

        assert.notEqual(

            stored.rows[0].code_hash,

            code.authorizationCode

        );

        assert.equal(

            stored.rows[0].code_hash,

            hashToken(code.authorizationCode)

        );

        console.log(
            "[PASS] Authorization code stored as hash"
        );


        // ========================================
        // Test 3: Consume authorization code
        // ========================================

        const consumed =
            await repository.consumeAuthorizationCode(

                code.authorizationCode,

                client.client_id

            );


        assert.deepEqual(consumed, code);

        console.log("[PASS] Authorization code consumed");


        // ========================================
        // Test 4: Reject replay
        // ========================================

        const replay =
            await repository.consumeAuthorizationCode(

                code.authorizationCode,

                client.client_id

            );


        assert.equal(replay, undefined);

        console.log(
            "[PASS] Authorization code replay rejected"
        );


        // ========================================
        // Test 5: Wrong client isolation
        // ========================================

        const isolatedCode = createAuthorizationCode();


        await repository.saveAuthorizationCode(

            isolatedCode,

            client

        );


        const wrongClient =
            await repository.consumeAuthorizationCode(

                isolatedCode.authorizationCode,

                randomUUID()

            );


        assert.equal(wrongClient, undefined);


        const correctClient =
            await repository.consumeAuthorizationCode(

                isolatedCode.authorizationCode,

                client.client_id

            );


        assert.deepEqual(correctClient, isolatedCode);

        console.log("[PASS] Client isolation verified");


        // ========================================
        // Test 6: Expired authorization code
        // ========================================

        const expiredCode = createAuthorizationCode({

            expiresAt: new Date(Date.now() - 60_000)

        });


        await repository.saveAuthorizationCode(

            expiredCode,

            client

        );


        const expired =
            await repository.consumeAuthorizationCode(

                expiredCode.authorizationCode,

                client.client_id

            );


        assert.equal(expired, undefined);

        console.log(
            "[PASS] Expired authorization code rejected"
        );


        // ========================================
        // Test 7: Concurrent consumption
        // ========================================

        const concurrentCode = createAuthorizationCode();


        await repository.saveAuthorizationCode(

            concurrentCode,

            client

        );


        const results: (AuthorizationCode | undefined)[] =
            await Promise.all(

                Array.from({ length: 20 }, () =>

                    repository.consumeAuthorizationCode(

                        concurrentCode.authorizationCode,

                        client.client_id

                    )

                )

            );


        const successful = results.filter(

            (result): result is AuthorizationCode =>

                result !== undefined

        );


        assert.equal(successful.length, 1);

        assert.deepEqual(successful[0], concurrentCode);

        console.log(
            "[PASS] Atomic consumption: 1 of 20 succeeded"
        );


        // ========================================
        // Test 8: Explicit revocation
        // ========================================

        const revokedCode = createAuthorizationCode();


        await repository.saveAuthorizationCode(

            revokedCode,

            client

        );


        await repository.revokeAuthorizationCode(

            revokedCode.authorizationCode

        );


        const revoked =
            await repository.consumeAuthorizationCode(

                revokedCode.authorizationCode,

                client.client_id

            );


        assert.equal(revoked, undefined);

        console.log("[PASS] Authorization code revoked");


        // ========================================
        // Test 9: Optional fields
        // ========================================

        const minimalCode = createAuthorizationCode({

            grantId: undefined,

            scopes: undefined,

            state: undefined,

            resource: undefined

        });


        await repository.saveAuthorizationCode(

            minimalCode,

            client

        );


        const minimalResult =
            await repository.consumeAuthorizationCode(

                minimalCode.authorizationCode,

                client.client_id

            );


        assert.deepEqual(minimalResult, minimalCode);

        console.log("[PASS] Optional fields preserved");


        // ========================================
        // Test 10: Empty scopes preserved
        // ========================================

        const emptyScopesCode = createAuthorizationCode({

            scopes: []

        });


        await repository.saveAuthorizationCode(

            emptyScopesCode,

            client

        );


        const emptyScopesResult =
            await repository.consumeAuthorizationCode(

                emptyScopesCode.authorizationCode,

                client.client_id

            );


        assert.deepEqual(emptyScopesResult, emptyScopesCode);

        console.log("[PASS] Empty scopes preserved");


        console.log(
            "\nAll authorization code repository tests passed."
        );


    } finally {

        // ========================================
        // Remove test records
        // ========================================

        try {

            await pool.query(

                `
                DELETE FROM oauth.authorization_codes

                WHERE client_id = $1
                `,

                [client.client_id]

            );

        } finally {

            await closeDatabasePool();

        }

    }

}


// ============================================
// Entry point
// ============================================

main().catch((error) => {

    console.error("[FAIL]", error);

    process.exitCode = 1;

});