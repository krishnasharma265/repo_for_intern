import type {
    AccessToken,
    RefreshToken,
    OAuthClientInformationFull
} from "mcp-oauth-server";

import { pool } from "../database/pool.js";

import { hashToken } from "../utils/token-hash.js";
import {
    grantRepository
} from "./grant.repository.js";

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
    // Retrieve access token
    // ============================================

    async getAccessToken(

        accessToken: string

    ): Promise<AccessToken | undefined> {

        const result = await pool.query<TokenRow>(

            `
            SELECT *

            FROM oauth.access_tokens

            WHERE token_hash = $1

            AND expires_at > NOW()
            `,

            [hashToken(accessToken)]

        );


        const row = result.rows[0];


        if (!row) {

            return undefined;

        }


        return this.toAccessToken(row, accessToken);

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


        return this.toAccessToken(row, accessToken);

    }


    // ============================================
    // Save or restore refresh token
    // ============================================

    async saveRefreshToken(

        token: RefreshToken,

        client: OAuthClientInformationFull

    ): Promise<void> {

        if (token.clientId !== client.client_id) {

            throw new Error("Refresh token client mismatch");

        }


        const result = await pool.query(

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

            VALUES ($1, $2, $3, $4, $5, $6, $7, NULL)


            ON CONFLICT (token_hash)

            DO UPDATE SET

                consumed_at = NULL

            WHERE existing.client_id = EXCLUDED.client_id

            AND existing.user_id
                IS NOT DISTINCT FROM EXCLUDED.user_id

            AND existing.grant_id
                IS NOT DISTINCT FROM EXCLUDED.grant_id

            AND existing.scopes = EXCLUDED.scopes

            AND existing.resource
                IS NOT DISTINCT FROM EXCLUDED.resource

            AND existing.expires_at = EXCLUDED.expires_at

            AND existing.consumed_at IS NOT NULL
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
                "Refresh token already exists or metadata mismatch"
            );

        }

    }


    // ============================================
    // Atomically consume refresh token
    // ============================================

    async consumeRefreshToken(

        refreshToken: string,

        clientId: string

    ): Promise<RefreshToken | undefined> {

        const result = await pool.query<TokenRow>(

            `
            UPDATE oauth.refresh_tokens

            SET consumed_at = NOW()

            WHERE token_hash = $1

            AND client_id = $2

            AND consumed_at IS NULL

            AND expires_at > NOW()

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


        return this.toRefreshToken(row, refreshToken);

    }


    // ============================================
    // Retrieve previously consumed refresh token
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


        return this.toRefreshToken(row, refreshToken);

    }


    // ============================================
    // Revoke active refresh token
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


        return this.toRefreshToken(row, refreshToken);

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