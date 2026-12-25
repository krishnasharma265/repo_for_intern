import {
    OAuthServer,
    MemoryOAuthServerModel,
    mcpAuthRouter
} from "mcp-oauth-server";

import { settings } from "./config.js";

import {
    authorizationStore
} from "./storage/authorization.store.js";



export const OAUTH_SCOPES = ["mcp:tools"];


export const issuerUrl = new URL(
    settings.OAUTH_ISSUER
);


export const resourceServerUrl = new URL(
    settings.MCP_RESOURCE_URL
);


export const oauthModel = new MemoryOAuthServerModel();


export const oauthProvider = new OAuthServer({

    model: oauthModel,

    issuerUrl: issuerUrl,

    authorizationUrl: new URL(
        "/consent",
        issuerUrl
    ),

    resourceServerUrl: resourceServerUrl,

    scopesSupported: OAUTH_SCOPES,

    clientIdMetadataDocuments: true,

    modifyAuthorizationRedirectUrl: (

        url: URL,

        client: {
            client_id: string;
            client_name?: string;
        }

    ) => {

        const authorizationParams = Object.fromEntries(
            url.searchParams.entries()
        );

        const transaction = authorizationStore.create(

            authorizationParams,

            client.client_name || client.client_id

        );

        // Remove all OAuth parameters from browser redirect.

        url.search = "";

        // Only expose the temporary transaction ID.

        url.searchParams.set(
            "transaction_id",
            transaction.id
        );

    },

});


export const oauthRouter = mcpAuthRouter({

    provider: oauthProvider,

    resourceServerUrl: resourceServerUrl,

    scopesSupported: OAUTH_SCOPES

});