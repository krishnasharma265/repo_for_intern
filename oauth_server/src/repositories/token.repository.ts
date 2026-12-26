import type {
    AccessToken,
    RefreshToken,
    OAuthClientInformationFull
} from "mcp-oauth-server";

import { pool } from "../database/pool.js";

import { hashToken } from "../utils/token-hash.js";

import { grantRepository } from "./grant.repository.js";


interface TokenRow {

    token_hash: string;

    client_id: string;

    user_id: string | null;

    grant_id: string | null;

    scopes: string[];

    resource: string | null;

    expires_at: Date;

}


export class TokenRepository {

    // ============================================
    // Convert database row into access token
    // ============================================

    private toAccessToken(

        row: TokenRow,

        token: string

    ): AccessToken {

        return {

            token,

            clientId: row.client_id,

            userId: row.user_id ?? undefined,

            grantId: row.grant_id ?? undefined,

            scopes: row.scopes,

            resource: row.resource ?? undefined,

            expiresAt: row.expires_at

        };

    }


    // ============================================
    // Convert database row into refresh token
    // ============================================

    private toRefreshToken(

        row: TokenRow,

        token: string

    ): RefreshToken {

        return {

            token,

            clientId: row.client_id,

            userId: row.user_id ?? undefined,

            grantId: row.grant_id ?? undefined,

            scopes: row.scopes,

            resource: row.resource ?? undefined,

            expiresAt: row.expires_at

        };

    }


    // ============================================
    // Save access token
    // Protected by grant transaction lock
    // ============================================

    async saveAccessToken(

        token: AccessToken,

        client: OAuthClientInformationFull

    ): Promise<void> {

        if (token.clientId !== client.client_id) {

            throw new Error("Access token client mismatch");

        }


        await grantRepository.withActiveGrant(

            token.grantId,

            async (db) => {

                await db.query(

                    `
                    INSERT INTO oauth.access_tokens (

                        token_hash,

                        client_id,

                        user_id,

                        grant_id,

                        scopes,

                        resource,

                        expires_at

                    )

                    VALUES ($1, $2, $3, $4, $5, $6, $7)
                    `,

                    [

                        hashToken(token.token),

                        token.clientId,

                        token.userId ?? null,

                        token.grantId ?? null,

                        token.scopes,

                        token.resource ?? null,

                        token.expiresAt

                    ]

                );

            }

        );

    }


    // ============================================
    // Retrieve valid access token
    // Reject expired tokens and revoked grants
    // ============================================

    async getAccessToken(

        accessToken: string

    ): Promise<AccessToken | undefined> {

        const result = await pool.query<TokenRow>(

            `
            SELECT token.*

            FROM oauth.access_tokens AS token

            WHERE token.token_hash = $1

            AND token.expires_at > NOW()

            AND NOT EXISTS (

                SELECT 1

                FROM oauth.revoked_grants AS revoked

                WHERE revoked.grant_id = token.grant_id

            )
            `,

            [hashToken(accessToken)]

        );


        const row = result.rows[0];


        if (!row) {

            return undefined;

        }


        return this.toAccessToken(

            row,

            accessToken

        );

    }


    // ============================================
    // Revoke access token
    // ============================================

    async revokeAccessToken(

        accessToken: string,

        clientId: string

    ): Promise<AccessToken | undefined> {

        const result = await pool.query<TokenRow>(

            `
            DELETE FROM oauth.access_tokens

            WHERE token_hash = $1

            AND client_id = $2

            RETURNING *
            `,

            [

                hashToken(accessToken),

                clientId

            ]

        );


        const row = result.rows[0];


        if (!row) {

            return undefined;

        }


        return this.toAccessToken(

            row,

            accessToken

        );

    }


    // ============================================
    // Save or restore refresh token
    // Protected by grant transaction lock
    // ============================================

    async saveRefreshToken(

        token: RefreshToken,

        client: OAuthClientInformationFull

    ): Promise<void> {

        if (token.clientId !== client.client_id) {

            throw new Error("Refresh token client mismatch");

        }


        await grantRepository.withActiveGrant(

            token.grantId,

            async (db) => {

                const result = await db.query(

                    `
                    INSERT INTO oauth.refresh_tokens AS existing (

                        token_hash,

                        client_id,

                        user_id,

                        grant_id,

                        scopes,

                        resource,

                        expires_at,

                        consumed_at

                    )

                    VALUES (
                        $1, $2, $3, $4,
                        $5, $6, $7, NULL
                    )


                    ON CONFLICT (token_hash)

                    DO UPDATE SET

                        consumed_at = NULL


                    WHERE existing.client_id =
                        EXCLUDED.client_id

                    AND existing.user_id
                        IS NOT DISTINCT FROM EXCLUDED.user_id

                    AND existing.grant_id
                        IS NOT DISTINCT FROM EXCLUDED.grant_id

                    AND existing.scopes =
                        EXCLUDED.scopes

                    AND existing.resource
                        IS NOT DISTINCT FROM EXCLUDED.resource

                    AND existing.expires_at =
                        EXCLUDED.expires_at

                    AND existing.consumed_at IS NOT NULL

                    AND existing.expires_at > NOW()
                    `,

                    [

                        hashToken(token.token),

                        token.clientId,

                        token.userId ?? null,

                        token.grantId ?? null,

                        token.scopes,

                        token.resource ?? null,

                        token.expiresAt

                    ]

                );


                if (result.rowCount !== 1) {

                    throw new Error(

                        "Refresh token already exists, expired or metadata mismatch"

                    );

                }

            }

        );

    }


    // ============================================
    // Atomically consume refresh token
    // Reject expired, consumed and revoked tokens
    // ============================================

    async consumeRefreshToken(

        refreshToken: string,

        clientId: string

    ): Promise<RefreshToken | undefined> {

        const result = await pool.query<TokenRow>(

            `
            UPDATE oauth.refresh_tokens AS token

            SET consumed_at = NOW()

            WHERE token.token_hash = $1

            AND token.client_id = $2

            AND token.consumed_at IS NULL

            AND token.expires_at > NOW()

            AND NOT EXISTS (

                SELECT 1

                FROM oauth.revoked_grants AS revoked

                WHERE revoked.grant_id = token.grant_id

            )

            RETURNING token.*
            `,

            [

                hashToken(refreshToken),

                clientId

            ]

        );


        const row = result.rows[0];


        if (!row) {

            return undefined;

        }


        return this.toRefreshToken(

            row,

            refreshToken

        );

    }


    // ============================================
    // Retrieve previously consumed refresh token
    // Used for refresh token replay detection
    // ============================================

    async getConsumedRefreshToken(

        refreshToken: string,

        clientId: string

    ): Promise<RefreshToken | undefined> {

        const result = await pool.query<TokenRow>(

            `
            SELECT *

            FROM oauth.refresh_tokens

            WHERE token_hash = $1

            AND client_id = $2

            AND consumed_at IS NOT NULL

            AND expires_at > NOW()
            `,

            [

                hashToken(refreshToken),

                clientId

            ]

        );


        const row = result.rows[0];


        if (!row) {

            return undefined;

        }


        return this.toRefreshToken(

            row,

            refreshToken

        );

    }


    // ============================================
    // Revoke active refresh token
    // Preserve previously consumed token history
    // ============================================

    async revokeRefreshToken(

        refreshToken: string,

        clientId: string

    ): Promise<RefreshToken | undefined> {

        const result = await pool.query<TokenRow>(

            `
            DELETE FROM oauth.refresh_tokens

            WHERE token_hash = $1

            AND client_id = $2

            AND consumed_at IS NULL

            RETURNING *
            `,

            [

                hashToken(refreshToken),

                clientId

            ]

        );


        const row = result.rows[0];


        if (!row) {

            return undefined;

        }


        return this.toRefreshToken(

            row,

            refreshToken

        );

    }


    // ============================================
    // Purge expired access and refresh tokens
    // ============================================

    async purgeExpiredTokens(): Promise<number> {

        const accessResult = await pool.query(

            `
            DELETE FROM oauth.access_tokens

            WHERE expires_at <= NOW()
            `

        );


        const refreshResult = await pool.query(

            `
            DELETE FROM oauth.refresh_tokens

            WHERE expires_at <= NOW()
            `

        );


        return (

            (accessResult.rowCount ?? 0) +

            (refreshResult.rowCount ?? 0)

        );

    }

}


export const tokenRepository = new TokenRepository();