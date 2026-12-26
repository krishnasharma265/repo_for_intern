import { settings } from "../config.js";

import {
    tokenRepository
} from "../repositories/token.repository.js";

import type {
    TokenVerificationResponse
} from "../types/token-verification.types.js";


export class TokenVerificationService {

    private readonly issuer = new URL(

        settings.OAUTH_ISSUER

    ).href;


    private readonly resource = new URL(

        settings.MCP_RESOURCE_URL

    ).href;


    async verify(

        accessToken: string

    ): Promise<TokenVerificationResponse> {

        // ========================================
        // Retrieve access token
        // ========================================

        const token = await tokenRepository.getAccessToken(

            accessToken

        );


        if (!token) {

            return { active: false };

        }


        // ========================================
        // Validate expiration
        // ========================================

        if (token.expiresAt.getTime() <= Date.now()) {

            return { active: false };

        }


        // ========================================
        // Require authenticated user identity
        // ========================================

        if (!token.userId || !token.userId.trim()) {

            return { active: false };

        }


        // ========================================
        // Require authorization grant
        // ========================================

        if (!token.grantId || !token.grantId.trim()) {

            return { active: false };

        }


        // ========================================
        // Validate resource binding
        // ========================================

        if (token.resource !== this.resource) {

            return { active: false };

        }


        // ========================================
        // Validate MCP permission
        // ========================================

        if (!token.scopes.includes("mcp:tools")) {

            return { active: false };

        }


        // ========================================
        // Return verified token information
        // ========================================

        return {

            active: true,

            sub: token.userId,

            client_id: token.clientId,

            scope: token.scopes.join(" "),

            aud: this.resource,

            iss: this.issuer,

            exp: Math.floor(

                token.expiresAt.getTime() / 1000

            ),

            grant_id: token.grantId,

            token_type: "Bearer"

        };

    }

}


export const tokenVerificationService =

    new TokenVerificationService();