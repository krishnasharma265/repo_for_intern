import pg from "pg";

import { settings } from "../config.js";


const { Pool } = pg;


// ============================================
// PostgreSQL connection pool
// ============================================

export const pool = new Pool({

    connectionString: settings.DATABASE_URL,

    max: settings.DB_POOL_MAX,

    idleTimeoutMillis: settings.DB_IDLE_TIMEOUT_MS,

    connectionTimeoutMillis:
        settings.DB_CONNECTION_TIMEOUT_MS,

    application_name: "twiggy-oauth-server"

});


// ============================================
// Handle idle connection errors
// ============================================

pool.on("error", (error) => {

    console.error(
        "[PostgreSQL] Unexpected idle connection error:",
        error.message
    );

});


// ============================================
// Database connection verification
// ============================================

export async function checkDatabaseConnection(): Promise<void> {

    const client = await pool.connect();

    try {

        await client.query("SELECT 1");

        console.log(
            "[PostgreSQL] Database connection successful"
        );

    } finally {

        client.release();

    }

}


// ============================================
// Graceful shutdown
// ============================================

export async function closeDatabasePool(): Promise<void> {

    await pool.end();

    console.log(
        "[PostgreSQL] Connection pool closed"
    );

}