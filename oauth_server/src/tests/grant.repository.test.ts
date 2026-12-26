import assert from "node:assert/strict";

import {
    randomUUID,
    randomBytes
} from "node:crypto";

import type {

    AccessToken,

    RefreshToken,

    OAuthClientInformationFull

} from "mcp-oauth-server";


import {

    grantRepository,

    GrantRevokedError

} from "../repositories/grant.repository.js";


import {

    tokenRepository

} from "../repositories/token.repository.js";


import {

    pool,

    closeDatabasePool

} from "../database/pool.js";


const client: OAuthClientInformationFull = {

    client_id: randomUUID(),

    client_name: "Grant Repository Test",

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

const grantIds: string[] = [];


function createGrant(): string {

    const grantId = randomUUID();

    grantIds.push(grantId);

    return grantId;

}


function createAccessToken(

    grantId: string

): AccessToken {

    return {

        token: randomBytes(32).toString("hex"),

        clientId: client.client_id,

        userId,

        grantId,

        scopes: ["mcp:tools"],

        resource: "http://localhost:8001/mcp",

        expiresAt: new Date(Date.now() + 3600_000)

    };

}


function createRefreshToken(

    grantId: string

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

        )

    };

}


async function main(): Promise<void> {

    try {

        const grantA = createGrant();

        const grantB = createGrant();


        // ========================================
        // Test 1: New grant is active
        // ========================================

        assert.equal(

            await grantRepository.isGrantRevoked(grantA),

            false

        );

        console.log("[PASS] New grant is active");


        // ========================================
        // Test 2: Issue tokens for separate grants
        // ========================================

        const accessA = createAccessToken(grantA);

        const refreshA = createRefreshToken(grantA);

        const accessB = createAccessToken(grantB);

        const refreshB = createRefreshToken(grantB);


        await tokenRepository.saveAccessToken(

            accessA,

            client

        );

        await tokenRepository.saveRefreshToken(

            refreshA,

            client

        );

        await tokenRepository.saveAccessToken(

            accessB,

            client

        );

        await tokenRepository.saveRefreshToken(

            refreshB,

            client

        );

        console.log("[PASS] Tokens issued for separate grants");


        // ========================================
        // Test 3: Preserve consumed refresh token
        // ========================================

        const consumedRefresh = createRefreshToken(grantA);


        await tokenRepository.saveRefreshToken(

            consumedRefresh,

            client

        );


        await tokenRepository.consumeRefreshToken(

            consumedRefresh.token,

            client.client_id

        );

        console.log("[PASS] Refresh consumption recorded");


        // ========================================
        // Test 4: Revoke grant
        // ========================================

        await grantRepository.revokeGrant(grantA);


        assert.equal(

            await grantRepository.isGrantRevoked(grantA),

            true

        );

        console.log("[PASS] Grant revoked");


        // ========================================
        // Test 5: Access token invalidated
        // ========================================

        assert.equal(

            await tokenRepository.getAccessToken(

                accessA.token

            ),

            undefined

        );

        console.log("[PASS] Grant access token invalidated");


        // ========================================
        // Test 6: Refresh token invalidated
        // ========================================

        assert.equal(

            await tokenRepository.consumeRefreshToken(

                refreshA.token,

                client.client_id

            ),

            undefined

        );

        console.log("[PASS] Grant refresh token invalidated");


        // ========================================
        // Test 7: Replay history preserved
        // ========================================

        assert.deepEqual(

            await tokenRepository.getConsumedRefreshToken(

                consumedRefresh.token,

                client.client_id

            ),

            consumedRefresh

        );

        console.log("[PASS] Consumed token history preserved");


        // ========================================
        // Test 8: Separate grant unaffected
        // ========================================

        assert.equal(

            await grantRepository.isGrantRevoked(grantB),

            false

        );


        assert.deepEqual(

            await tokenRepository.getAccessToken(

                accessB.token

            ),

            accessB

        );


        assert.deepEqual(

            await tokenRepository.consumeRefreshToken(

                refreshB.token,

                client.client_id

            ),

            refreshB

        );

        console.log("[PASS] Separate grant unaffected");


        // ========================================
        // Test 9: Block new access token issuance
        // ========================================

        await assert.rejects(

            tokenRepository.saveAccessToken(

                createAccessToken(grantA),

                client

            ),

            GrantRevokedError

        );

        console.log("[PASS] New access token issuance blocked");


        // ========================================
        // Test 10: Block new refresh token issuance
        // ========================================

        await assert.rejects(

            tokenRepository.saveRefreshToken(

                createRefreshToken(grantA),

                client

            ),

            GrantRevokedError

        );

        console.log("[PASS] New refresh token issuance blocked");


        // ========================================
        // Test 11: Block consumed token restoration
        // ========================================

        await assert.rejects(

            tokenRepository.saveRefreshToken(

                consumedRefresh,

                client

            ),

            GrantRevokedError

        );

        console.log("[PASS] Revoked grant restoration blocked");


        // ========================================
        // Test 12: Idempotent grant revocation
        // ========================================

        await grantRepository.revokeGrant(grantA);

        await grantRepository.revokeGrant(grantA);


        assert.equal(

            await grantRepository.isGrantRevoked(grantA),

            true

        );

        console.log("[PASS] Grant revocation is idempotent");


        // ========================================
        // Test 13: Concurrent issuance/revocation
        // ========================================

        const concurrentGrant = createGrant();


        const operations: Promise<void>[] = [];


        for (let index = 0; index < 20; index++) {

            operations.push(

                tokenRepository.saveAccessToken(

                    createAccessToken(concurrentGrant),

                    client

                )

            );


            operations.push(

                tokenRepository.saveRefreshToken(

                    createRefreshToken(concurrentGrant),

                    client

                )

            );


            if (index === 5) {

                operations.push(

                    grantRepository.revokeGrant(

                        concurrentGrant

                    )

                );

            }

        }


        const results: PromiseSettledResult<void>[] =

            await Promise.allSettled(operations);


        for (const result of results) {

            if (result.status === "rejected") {

                assert.ok(

                    result.reason instanceof GrantRevokedError

                );

            }

        }


        assert.equal(

            await grantRepository.isGrantRevoked(

                concurrentGrant

            ),

            true

        );


        const remaining = await pool.query<{

            access_count: number;

            refresh_count: number;

        }>(

            `
            SELECT

                (
                    SELECT COUNT(*)::int

                    FROM oauth.access_tokens

                    WHERE grant_id = $1

                ) AS access_count,

                (
                    SELECT COUNT(*)::int

                    FROM oauth.refresh_tokens

                    WHERE grant_id = $1

                    AND consumed_at IS NULL

                ) AS refresh_count
            `,

            [concurrentGrant]

        );


        assert.equal(

            remaining.rows[0].access_count,

            0

        );


        assert.equal(

            remaining.rows[0].refresh_count,

            0

        );

        console.log(

            "[PASS] Concurrent revocation: no active credentials remain"

        );


        console.log(

            "\nAll grant repository tests passed."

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


            await pool.query(

                `
                DELETE FROM oauth.revoked_grants

                WHERE grant_id = ANY($1::text[])
                `,

                [grantIds]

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