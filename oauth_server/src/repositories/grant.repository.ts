import type { PoolClient } from "pg";

import type { GrantId } from "mcp-oauth-server";

import { pool } from "../database/pool.js";

import {
    withTransaction
} from "../database/transaction.js";


// ============================================
// Grant revoked error
// ============================================

export class GrantRevokedError extends Error {

    constructor() {

        super("Authorization grant has been revoked");

        this.name = "GrantRevokedError";

    }

}


export class GrantRepository {

    // ============================================
    // Acquire transaction-level grant lock
    // ============================================

    async lockGrant(

        client: PoolClient,

        grantId: GrantId

    ): Promise<void> {

        if (!grantId.trim()) {

            throw new Error("Invalid grant ID");

        }


        await client.query(

            `
            SELECT pg_advisory_xact_lock(

                hashtextextended($1::text, 0)

            )
            `,

            [`twiggy:oauth:grant:${grantId}`]

        );

    }


    // ============================================
    // Check whether grant has been revoked
    // ============================================

    async isGrantRevoked(

        grantId: GrantId,

        client?: PoolClient

    ): Promise<boolean> {

        const executor = client ?? pool;


        const result = await executor.query<{

            revoked: boolean;

        }>(

            `
            SELECT EXISTS (

                SELECT 1

                FROM oauth.revoked_grants

                WHERE grant_id = $1

            ) AS revoked
            `,

            [grantId]

        );


        return result.rows[0].revoked;

    }


    // ============================================
    // Ensure grant remains active
    // ============================================

    async assertGrantActive(

        client: PoolClient,

        grantId?: GrantId

    ): Promise<void> {

        // Legacy records may not have a grant ID.

        if (grantId === undefined) {

            return;

        }


        await this.lockGrant(client, grantId);


        const revoked = await this.isGrantRevoked(

            grantId,

            client

        );


        if (revoked) {

            throw new GrantRevokedError();

        }

    }


    // ============================================
    // Execute operation against an active grant
    // ============================================

    async withActiveGrant<T>(

        grantId: GrantId | undefined,

        operation: (client: PoolClient) => Promise<T>

    ): Promise<T> {

        return withTransaction(async (client) => {

            await this.assertGrantActive(

                client,

                grantId

            );


            return operation(client);

        });

    }


    // ============================================
    // Revoke entire authorization grant
    // ============================================

    async revokeGrant(

        grantId: GrantId

    ): Promise<void> {

        await withTransaction(async (client) => {

            // Prevent concurrent credential issuance.

            await this.lockGrant(client, grantId);


            // Persist revocation marker.

            await client.query(

                `
                INSERT INTO oauth.revoked_grants (

                    grant_id

                )

                VALUES ($1)

                ON CONFLICT (grant_id)

                DO NOTHING
                `,

                [grantId]

            );


            // Revoke every access token in this grant.

            await client.query(

                `
                DELETE FROM oauth.access_tokens

                WHERE grant_id = $1
                `,

                [grantId]

            );


            // Revoke active refresh tokens.
            // Preserve consumed tokens for replay detection.

            await client.query(

                `
                DELETE FROM oauth.refresh_tokens

                WHERE grant_id = $1

                AND consumed_at IS NULL
                `,

                [grantId]

            );

        });

    }

}


export const grantRepository = new GrantRepository();