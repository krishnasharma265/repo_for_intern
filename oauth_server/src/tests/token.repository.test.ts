import assert from "node:assert/strict";

import {
    randomBytes,
    randomUUID
} from "node:crypto";

import type {
    AccessToken,
    RefreshToken,
    OAuthClientInformationFull
} from "mcp-oauth-server";

import {
    tokenRepository as repository
} from "../repositories/token.repository.js";

import {
    pool,
    closeDatabasePool
} from "../database/pool.js";

import { hashToken } from "../utils/token-hash.js";


const client: OAuthClientInformationFull = {

    client_id: randomUUID(),

    client_name: "Token Repository Test Client",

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

const grantId = randomUUID();


// ============================================
// Generate test tokens
// ============================================

function createAccessToken(

    overrides: Partial<AccessToken> = {}

): AccessToken {

    return {

        token: randomBytes(32).toString("hex"),

        clientId: client.client_id,

        userId,

        grantId,

        scopes: ["mcp:tools"],

        resource: "http://localhost:8001/mcp",

        expiresAt: new Date(Date.now() + 3600_000),

        ...overrides

    };

}


function createRefreshToken(

    overrides: Partial<RefreshToken> = {}

): RefreshToken {

    return {

        token: randomBytes(32).toString("hex"),

        clientId: client.client_id,

        userId,

        grantId,

        scopes: ["mcp:tools"],

        resource: "http://localhost:8001/mcp",

        expiresAt: new Date(

            Date.now() + 14 * 24 * 3600_000

        ),

        ...overrides

    };

}


// ============================================
// Integration tests
// ============================================

async function main(): Promise<void> {

    try {

        // ========================================
        // Test 1: Save access token
        // ========================================

        const accessToken = createAccessToken();

        await repository.saveAccessToken(

            accessToken,

            client

        );

        console.log("[PASS] Access token saved");


        // ========================================
        // Test 2: Hashed access token storage
        // ========================================

        const storedAccess = await pool.query<{

            token_hash: string

        }>(

            `
            SELECT token_hash

            FROM oauth.access_tokens

            WHERE token_hash = $1
            `,

            [hashToken(accessToken.token)]

        );


        assert.equal(storedAccess.rowCount, 1);

        assert.notEqual(

            storedAccess.rows[0].token_hash,

            accessToken.token

        );

        assert.equal(

            storedAccess.rows[0].token_hash,

            hashToken(accessToken.token)

        );

        console.log("[PASS] Access token stored as hash");


        // ========================================
        // Test 3: Retrieve access token
        // ========================================

        const retrievedAccess =
            await repository.getAccessToken(

                accessToken.token

            );


        assert.deepEqual(retrievedAccess, accessToken);

        console.log("[PASS] Access token retrieval");


        // ========================================
        // Test 4: Unknown access token
        // ========================================

        assert.equal(

            await repository.getAccessToken(

                randomBytes(32).toString("hex")

            ),

            undefined

        );

        console.log("[PASS] Unknown access token rejected");


        // ========================================
        // Test 5: Expired access token
        // ========================================

        const expiredAccess = createAccessToken({

            expiresAt: new Date(Date.now() - 60_000)

        });


        await repository.saveAccessToken(

            expiredAccess,

            client

        );


        assert.equal(

            await repository.getAccessToken(

                expiredAccess.token

            ),

            undefined

        );

        console.log("[PASS] Expired access token rejected");


        // ========================================
        // Test 6: Access token client isolation
        // ========================================

        const wrongClientAccess =
            await repository.revokeAccessToken(

                accessToken.token,

                randomUUID()

            );


        assert.equal(wrongClientAccess, undefined);


        assert.deepEqual(

            await repository.getAccessToken(

                accessToken.token

            ),

            accessToken

        );

        console.log("[PASS] Access token client isolation");


        // ========================================
        // Test 7: Revoke access token
        // ========================================

        const revokedAccess =
            await repository.revokeAccessToken(

                accessToken.token,

                client.client_id

            );


        assert.deepEqual(revokedAccess, accessToken);


        assert.equal(

            await repository.getAccessToken(

                accessToken.token

            ),

            undefined

        );

        console.log("[PASS] Access token revoked");


        // ========================================
        // Test 8: Save refresh token
        // ========================================

        const refreshToken = createRefreshToken();


        await repository.saveRefreshToken(

            refreshToken,

            client

        );


        const storedRefresh = await pool.query<{

            token_hash: string;

            consumed_at: Date | null;

        }>(

            `
            SELECT token_hash, consumed_at

            FROM oauth.refresh_tokens

            WHERE token_hash = $1
            `,

            [hashToken(refreshToken.token)]

        );


        assert.equal(storedRefresh.rowCount, 1);

        assert.equal(

            storedRefresh.rows[0].token_hash,

            hashToken(refreshToken.token)

        );

        assert.notEqual(

            storedRefresh.rows[0].token_hash,

            refreshToken.token

        );

        assert.equal(

            storedRefresh.rows[0].consumed_at,

            null

        );

        console.log("[PASS] Refresh token stored as hash");


        // ========================================
        // Test 9: Wrong client consumption
        // ========================================

        assert.equal(

            await repository.consumeRefreshToken(

                refreshToken.token,

                randomUUID()

            ),

            undefined

        );

        console.log("[PASS] Refresh token client isolation");


        // ========================================
        // Test 10: Consume refresh token
        // ========================================

        const consumed =
            await repository.consumeRefreshToken(

                refreshToken.token,

                client.client_id

            );


        assert.deepEqual(consumed, refreshToken);

        console.log("[PASS] Refresh token consumed");


        // ========================================
        // Test 11: Reject refresh token replay
        // ========================================

        assert.equal(

            await repository.consumeRefreshToken(

                refreshToken.token,

                client.client_id

            ),

            undefined

        );

        console.log("[PASS] Refresh token replay rejected");


        // ========================================
        // Test 12: Retrieve consumed token
        // ========================================

        const consumedRecord =
            await repository.getConsumedRefreshToken(

                refreshToken.token,

                client.client_id

            );


        assert.deepEqual(consumedRecord, refreshToken);

        assert.equal(consumedRecord?.grantId, grantId);

        console.log("[PASS] Consumed refresh token detected");


        // ========================================
        // Test 13: Restore consumed refresh token
        // ========================================

        await repository.saveRefreshToken(

            refreshToken,

            client

        );


        assert.equal(

            await repository.getConsumedRefreshToken(

                refreshToken.token,

                client.client_id

            ),

            undefined

        );


        assert.deepEqual(

            await repository.consumeRefreshToken(

                refreshToken.token,

                client.client_id

            ),

            refreshToken

        );

        console.log("[PASS] Refresh token restoration");


        // ========================================
        // Test 14: Concurrent refresh consumption
        // ========================================

        const concurrentToken = createRefreshToken();


        await repository.saveRefreshToken(

            concurrentToken,

            client

        );


        const results: (RefreshToken | undefined)[] =
            await Promise.all(

                Array.from({ length: 20 }, () =>

                    repository.consumeRefreshToken(

                        concurrentToken.token,

                        client.client_id

                    )

                )

            );


        const successful = results.filter(

            (result): result is RefreshToken =>

                result !== undefined

        );


        assert.equal(successful.length, 1);

        assert.deepEqual(successful[0], concurrentToken);

        console.log(

            "[PASS] Atomic refresh consumption: 1 of 20 succeeded"

        );


        // ========================================
        // Test 15: Expired refresh token
        // ========================================

        const expiredRefresh = createRefreshToken({

            expiresAt: new Date(Date.now() - 60_000)

        });


        await repository.saveRefreshToken(

            expiredRefresh,

            client

        );


        assert.equal(

            await repository.consumeRefreshToken(

                expiredRefresh.token,

                client.client_id

            ),

            undefined

        );

        console.log("[PASS] Expired refresh token rejected");


        // ========================================
        // Test 16: Revoke refresh token
        // ========================================

        const revocableRefresh = createRefreshToken();


        await repository.saveRefreshToken(

            revocableRefresh,

            client

        );


        assert.equal(

            await repository.revokeRefreshToken(

                revocableRefresh.token,

                randomUUID()

            ),

            undefined

        );


        const revokedRefresh =
            await repository.revokeRefreshToken(

                revocableRefresh.token,

                client.client_id

            );


        assert.deepEqual(

            revokedRefresh,

            revocableRefresh

        );


        assert.equal(

            await repository.consumeRefreshToken(

                revocableRefresh.token,

                client.client_id

            ),

            undefined

        );

        console.log("[PASS] Refresh token revoked");


        // ========================================
        // Test 17: Reject duplicate active token
        // ========================================

        const duplicateToken = createRefreshToken();


        await repository.saveRefreshToken(

            duplicateToken,

            client

        );


        await assert.rejects(

            repository.saveRefreshToken(

                duplicateToken,

                client

            )

        );

        console.log("[PASS] Duplicate active refresh token rejected");


        // ========================================
        // Test 18: Reject modified token restoration
        // ========================================

        const originalToken = createRefreshToken();


        await repository.saveRefreshToken(

            originalToken,

            client

        );


        await repository.consumeRefreshToken(

            originalToken.token,

            client.client_id

        );


        await assert.rejects(

            repository.saveRefreshToken(

                {

                    ...originalToken,

                    userId: randomUUID()

                },

                client

            )

        );


        assert.deepEqual(

            await repository.getConsumedRefreshToken(

                originalToken.token,

                client.client_id

            ),

            originalToken

        );

        console.log("[PASS] Modified token restoration rejected");


        console.log(

            "\nAll token repository tests passed."

        );


    } finally {

        try {

            await pool.query(

                `
                DELETE FROM oauth.access_tokens

                WHERE client_id = $1
                `,

                [client.client_id]

            );


            await pool.query(

                `
                DELETE FROM oauth.refresh_tokens

                WHERE client_id = $1
                `,

                [client.client_id]

            );

        } finally {

            await closeDatabasePool();

        }

    }

}


main().catch((error) => {

    console.error("[FAIL]", error);

    process.exitCode = 1;

});