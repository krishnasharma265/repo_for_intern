import type {
    OAuthClientInformationFull,
    ClientIdMetadataDocument
} from "mcp-oauth-server";

import { pool } from "../database/pool.js";


interface ClientRow {

    metadata: OAuthClientInformationFull;

}


interface ClientMetadataDocumentRow {

    metadata: OAuthClientInformationFull;

    expires_at: Date;

}


export class ClientRepository {

    // ============================================
    // Register OAuth client
    // ============================================

    async registerClient(

        client: OAuthClientInformationFull

    ): Promise<OAuthClientInformationFull> {

        await pool.query(

            `
            INSERT INTO oauth.clients (

                client_id,
                metadata

            )

            VALUES ($1, $2::jsonb)
            `,

            [
                client.client_id,
                JSON.stringify(client)
            ]

        );

        return client;

    }


    // ============================================
    // Retrieve registered OAuth client
    // ============================================

    async getClient(

        clientId: string

    ): Promise<OAuthClientInformationFull | undefined> {

        const result = await pool.query<ClientRow>(

            `
            SELECT metadata

            FROM oauth.clients

            WHERE client_id = $1
            `,

            [clientId]

        );

        return result.rows[0]?.metadata;

    }


    // ============================================
    // Save Client ID Metadata Document
    // ============================================

    async saveClientIdMetadataDocument(

        document: ClientIdMetadataDocument

    ): Promise<void> {

        if (document.expiresAt <= new Date()) {

            return;

        }


        await pool.query(

            `
            INSERT INTO oauth.client_metadata_documents (

                client_id,
                metadata,
                expires_at

            )

            VALUES ($1, $2::jsonb, $3)

            ON CONFLICT (client_id)

            DO UPDATE SET

                metadata = EXCLUDED.metadata,

                expires_at = EXCLUDED.expires_at,

                updated_at = NOW()
            `,

            [
                document.client.client_id,

                JSON.stringify(document.client),

                document.expiresAt
            ]

        );

    }


    // ============================================
    // Retrieve cached Client Metadata Document
    // ============================================

    async getClientIdMetadataDocument(

        clientId: string

    ): Promise<ClientIdMetadataDocument | undefined> {

        const result =
            await pool.query<ClientMetadataDocumentRow>(

                `
                SELECT

                    metadata,

                    expires_at

                FROM oauth.client_metadata_documents

                WHERE client_id = $1

                AND expires_at > NOW()
                `,

                [clientId]

            );


        const row = result.rows[0];


        if (!row) {

            return undefined;

        }


        return {

            client: row.metadata,

            expiresAt: row.expires_at

        };

    }


    // ============================================
    // Remove expired metadata documents
    // ============================================

    async purgeExpiredMetadataDocuments(): Promise<number> {

        const result = await pool.query(

            `
            DELETE FROM oauth.client_metadata_documents

            WHERE expires_at <= NOW()
            `

        );


        return result.rowCount ?? 0;

    }

}


export const clientRepository = new ClientRepository();