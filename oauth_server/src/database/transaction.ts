import type { PoolClient } from "pg";

import { pool } from "./pool.js";


export async function withTransaction<T>(

    operation: (client: PoolClient) => Promise<T>

): Promise<T> {

    const client = await pool.connect();

    let discardConnection = false;

    try {

        await client.query("BEGIN");

        const result = await operation(client);

        await client.query("COMMIT");

        return result;

    } catch (error) {

        try {

            await client.query("ROLLBACK");

        } catch {

            discardConnection = true;

        }

        throw error;

    } finally {

        client.release(discardConnection);

    }

}