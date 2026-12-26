import type {
    AuthorizationCode,
    OAuthClientInformationFull
} from "mcp-oauth-server";

import { pool } from "../database/pool.js";

import { hashToken } from "../utils/token-hash.js";


interface AuthorizationCodeRow {

    code_hash: string;

    client_id: string;

    user_id: string;

    grant_id: string | null;

    code_challenge: string;

    redirect_uri: string;

    scopes: string[] | null;

    state: string | null;

    resource: string | null;

    expires_at: Date;

}


export class AuthorizationCodeRepository {

    // ============================================
    // Convert database row into library object
    // ============================================

    private toAuthorizationCode(

        row: AuthorizationCodeRow,

        authorizationCode: string

    ): AuthorizationCode {

        return {

            authorizationCode,

            clientId: row.client_id,

            userId: row.user_id,

            grantId: row.grant_id ?? undefined,

            codeChallenge: row.code_challenge,

            redirectUri: row.redirect_uri,

            scopes: row.scopes ?? undefined,

            state: row.state ?? undefined,

            resource: row.resource ?? undefined,

            expiresAt: row.expires_at

        };

    }


    // ============================================
    // Save authorization code
    // ============================================

    async saveAuthorizationCode(

        code: AuthorizationCode,

        client: OAuthClientInformationFull

    ): Promise<void> {

        if (code.clientId !== client.client_id) {

            throw new Error(
                "Authorization code client mismatch"
            );

        }


        await pool.query(

            `
            INSERT INTO oauth.authorization_codes (

                code_hash,

                client_id,

                user_id,

                grant_id,

                code_challenge,

                redirect_uri,

                scopes,

                state,

                resource,

                expires_at

            )

            VALUES (
                $1, $2, $3, $4, $5,
                $6, $7, $8, $9, $10
            )
            `,

            [

                hashToken(code.authorizationCode),

                code.clientId,

                code.userId,

                code.grantId ?? null,

                code.codeChallenge,

                code.redirectUri,

                code.scopes ?? null,

                code.state ?? null,

                code.resource ?? null,

                code.expiresAt

            ]

        );

    }


    // ============================================
    // Atomically consume authorization code
    // ============================================

    async consumeAuthorizationCode(

        authorizationCode: string,

        clientId: string

    ): Promise<AuthorizationCode | undefined> {

        const result =
            await pool.query<AuthorizationCodeRow>(

                `
                DELETE FROM oauth.authorization_codes

                WHERE code_hash = $1

                AND client_id = $2

                AND expires_at > NOW()

                RETURNING *
                `,

                [

                    hashToken(authorizationCode),

                    clientId

                ]

            );


        const row = result.rows[0];


        if (!row) {

            return undefined;

        }


        return this.toAuthorizationCode(

            row,

            authorizationCode

        );

    }


    // ============================================
    // Revoke authorization code
    // ============================================

    async revokeAuthorizationCode(

        authorizationCode: string

    ): Promise<void> {

        await pool.query(

            `
            DELETE FROM oauth.authorization_codes

            WHERE code_hash = $1
            `,

            [hashToken(authorizationCode)]

        );

    }


    // ============================================
    // Remove expired authorization codes
    // ============================================

    async purgeExpiredAuthorizationCodes(): Promise<number> {

        const result = await pool.query(

            `
            DELETE FROM oauth.authorization_codes

            WHERE expires_at <= NOW()
            `

        );


        return result.rowCount ?? 0;

    }

}


export const authorizationCodeRepository =
    new AuthorizationCodeRepository();