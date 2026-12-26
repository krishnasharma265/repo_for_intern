import type {

    OAuthServerModel,

    OAuthClientInformationFull,

    ClientIdMetadataDocument,

    AuthorizationCode,

    AccessToken,

    RefreshToken,

    GrantId

} from "mcp-oauth-server";


import {
    clientRepository
} from "../repositories/client.repository.js";

import {
    authorizationCodeRepository
} from "../repositories/authorization-code.repository.js";

import {
    tokenRepository
} from "../repositories/token.repository.js";

import {
    grantRepository
} from "../repositories/grant.repository.js";


export class PostgresOAuthServerModel implements OAuthServerModel {

    // ============================================
    // Client registration
    // ============================================

    async registerClient(

        client: OAuthClientInformationFull

    ): Promise<OAuthClientInformationFull> {

        return clientRepository.registerClient(client);

    }


    async getClient(

        clientId: string

    ): Promise<OAuthClientInformationFull | undefined> {

        return clientRepository.getClient(clientId);

    }


    // ============================================
    // Client ID Metadata Documents (CIMD)
    // ============================================

    async saveClientIdMetadataDocument(

        document: ClientIdMetadataDocument

    ): Promise<void> {

        await clientRepository.saveClientIdMetadataDocument(

            document

        );

    }


    async getClientIdMetadataDocument(

        clientId: string

    ): Promise<ClientIdMetadataDocument | undefined> {

        return clientRepository.getClientIdMetadataDocument(

            clientId

        );

    }


    // ============================================
    // Authorization codes
    // ============================================

    async saveAuthorizationCode(

        code: AuthorizationCode,

        client: OAuthClientInformationFull

    ): Promise<void> {

        await authorizationCodeRepository.saveAuthorizationCode(

            code,

            client

        );

    }


    async consumeAuthorizationCode(

        authorizationCode: string,

        clientId: string

    ): Promise<AuthorizationCode | undefined> {

        return authorizationCodeRepository.consumeAuthorizationCode(

            authorizationCode,

            clientId

        );

    }


    async revokeAuthorizationCode(

        authorizationCode: string

    ): Promise<void> {

        await authorizationCodeRepository.revokeAuthorizationCode(

            authorizationCode

        );

    }


    // ============================================
    // Access tokens
    // ============================================

    async saveAccessToken(

        token: AccessToken,

        client: OAuthClientInformationFull

    ): Promise<void> {

        await tokenRepository.saveAccessToken(

            token,

            client

        );

    }


    async getAccessToken(

        accessToken: string

    ): Promise<AccessToken | undefined> {

        return tokenRepository.getAccessToken(accessToken);

    }


    async revokeAccessToken(

        accessToken: string,

        clientId: string

    ): Promise<AccessToken | undefined> {

        return tokenRepository.revokeAccessToken(

            accessToken,

            clientId

        );

    }


    // ============================================
    // Refresh tokens
    // ============================================

    async saveRefreshToken(

        token: RefreshToken,

        client: OAuthClientInformationFull

    ): Promise<void> {

        await tokenRepository.saveRefreshToken(

            token,

            client

        );

    }


    async consumeRefreshToken(

        refreshToken: string,

        clientId: string

    ): Promise<RefreshToken | undefined> {

        return tokenRepository.consumeRefreshToken(

            refreshToken,

            clientId

        );

    }


    async getConsumedRefreshToken(

        refreshToken: string,

        clientId: string

    ): Promise<RefreshToken | undefined> {

        return tokenRepository.getConsumedRefreshToken(

            refreshToken,

            clientId

        );

    }


    async revokeRefreshToken(

        refreshToken: string,

        clientId: string

    ): Promise<RefreshToken | undefined> {

        return tokenRepository.revokeRefreshToken(

            refreshToken,

            clientId

        );

    }


    // ============================================
    // Grant revocation
    // ============================================

    async revokeGrant(

        grantId: GrantId

    ): Promise<void> {

        await grantRepository.revokeGrant(grantId);

    }


    // ============================================
    // Database maintenance
    // ============================================

    async purgeExpired(): Promise<{

        authorizationCodes: number;

        tokens: number;

        metadataDocuments: number;

    }> {

        const [

            authorizationCodes,

            tokens,

            metadataDocuments

        ] = await Promise.all([

            authorizationCodeRepository
                .purgeExpiredAuthorizationCodes(),

            tokenRepository
                .purgeExpiredTokens(),

            clientRepository
                .purgeExpiredMetadataDocuments()

        ]);


        return {

            authorizationCodes,

            tokens,

            metadataDocuments

        };

    }

}