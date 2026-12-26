import {

    OAuthServer,

    mcpAuthRouter

} from "mcp-oauth-server";


import type {

    OAuthClientInformationFull

} from "mcp-oauth-server";


import { settings } from "./config.js";


import {

    PostgresOAuthServerModel

} from "./models/postgres-oauth.model.js";


import {

    authorizationStore

} from "./storage/authorization.store.js";


// ============================================
// OAuth scopes
// ============================================

export const OAUTH_SCOPES = [
    "mcp:tools",
    "mcp:ordering",
            "mcp:cancellation"
];


// ============================================
// OAuth URLs
// ============================================

export const issuerUrl = new URL(

    settings.OAUTH_ISSUER

);


export const resourceServerUrl = new URL(

    settings.MCP_RESOURCE_URL

);


// ============================================
// PostgreSQL OAuth model
// ============================================

export const oauthModel = new PostgresOAuthServerModel();


// ============================================
// OAuth provider
// ============================================

export const oauthProvider = new OAuthServer({

    model: oauthModel,

    issuerUrl,

    resourceServerUrl,

    authorizationUrl: new URL(

        "/consent",

        issuerUrl

    ),

    scopesSupported: OAUTH_SCOPES,


    // ========================================
    // Supported OAuth grants
    // ========================================

    grantTypes: [

        "authorization_code",

        "refresh_token"

    ],


    // ========================================
    // Token lifetimes (seconds)
    // ========================================

    authorizationCodeLifetime: 5 * 60,

    accessTokenLifetime: 60 * 60,

    refreshTokenLifetime: 14 * 24 * 60 * 60,


    // ========================================
    // Client registration
    // ========================================

    dynamicClientRegistration: true,

    clientIdMetadataDocuments: true,


    // ========================================
    // Security configuration
    // ========================================

    strictResource: true,

    allowInsecureRedirectUris: false,

    revokeGrantOnRefreshTokenReuse: true,


    // ========================================
    // Authorization transaction
    // ========================================

    modifyAuthorizationRedirectUrl: (

        url: URL,

        client: OAuthClientInformationFull

    ): void => {

        const params = Object.fromEntries(

            url.searchParams.entries()

        );


        const transaction = authorizationStore.create(

            params,

            client.client_name ?? client.client_id

        );


        url.search = "";


        url.searchParams.set(

            "transaction_id",

            transaction.id

        );

    }

});


// ============================================
// OAuth protocol routes
// ============================================

export const oauthRouter = mcpAuthRouter({

    provider: oauthProvider

});