import assert from "node:assert/strict";

import { randomUUID } from "node:crypto";

import type {
    OAuthClientInformationFull
} from "mcp-oauth-server";

import {
    clientRepository
} from "../repositories/client.repository.js";

import {
    pool,
    closeDatabasePool
} from "../database/pool.js";


async function main(): Promise<void> {

    const clientId = randomUUID();

    const cimdId =
        `https://example.com/${randomUUID()}.json`;


    const client: OAuthClientInformationFull = {

        client_id: clientId,

        client_name: "Twiggy Repository Test",

        redirect_uris: [
            "http://localhost:9000/callback"
        ],

        grant_types: [
            "authorization_code",
            "refresh_token"
        ],

        response_types: ["code"],

        token_endpoint_auth_method: "none",

        client_id_issued_at: Math.floor(Date.now() / 1000)

    };


    try {

        // Test 1: Register client

        await clientRepository.registerClient(client);

        console.log("[PASS] Client registration");


        // Test 2: Retrieve client

        const registered =
            await clientRepository.getClient(clientId);

        assert.deepEqual(registered, client);

        console.log("[PASS] Client retrieval");


        // Test 3: Unknown client

        const unknown =
            await clientRepository.getClient(randomUUID());

        assert.equal(unknown, undefined);

        console.log("[PASS] Unknown client");


        // Test 4: Duplicate client registration

        await assert.rejects(

            clientRepository.registerClient(client),

            { code: "23505" }

        );

        console.log("[PASS] Duplicate registration rejected");


        // Test 5: Save CIMD document

        const document = {

            client: {

                ...client,

                client_id: cimdId

            },

            expiresAt: new Date(Date.now() + 60_000)

        };


        await clientRepository
            .saveClientIdMetadataDocument(document);

        console.log("[PASS] CIMD document saved");


        // Test 6: Retrieve CIMD document

        const cached = await clientRepository
            .getClientIdMetadataDocument(cimdId);

        assert.deepEqual(cached, document);

        console.log("[PASS] CIMD document retrieval");


        // Test 7: Update CIMD document

        const updatedDocument = {

            ...document,

            expiresAt: new Date(Date.now() + 120_000)

        };


        await clientRepository
            .saveClientIdMetadataDocument(updatedDocument);


        const updated = await clientRepository
            .getClientIdMetadataDocument(cimdId);

        assert.deepEqual(updated, updatedDocument);

        console.log("[PASS] CIMD document update");


        // Test 8: Expired CIMD document

        await pool.query(

            `
            UPDATE oauth.client_metadata_documents

            SET expires_at = NOW() - INTERVAL '1 minute'

            WHERE client_id = $1
            `,

            [cimdId]

        );


        const expired = await clientRepository
            .getClientIdMetadataDocument(cimdId);

        assert.equal(expired, undefined);

        console.log("[PASS] Expired CIMD document rejected");


        console.log("\nAll client repository tests passed.");

    } finally {

        try {

            await pool.query(

                "DELETE FROM oauth.clients WHERE client_id = $1",

                [clientId]

            );


            await pool.query(

                `
                DELETE FROM oauth.client_metadata_documents

                WHERE client_id = $1
                `,

                [cimdId]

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