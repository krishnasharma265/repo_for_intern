import { readdir, readFile } from "node:fs/promises";

import { resolve } from "node:path";

import {
    pool,
    closeDatabasePool
} from "./pool.js";


const MIGRATIONS_DIR = resolve(
    process.cwd(),
    "src/database/migrations"
);

const MIGRATION_LOCK_ID = 74001;


// ============================================
// Run database migrations
// ============================================

async function migrate(): Promise<void> {

    const client = await pool.connect();

    try {

        await client.query(
            "SELECT pg_advisory_lock($1)",
            [MIGRATION_LOCK_ID]
        );


        await client.query(`
            CREATE SCHEMA IF NOT EXISTS oauth;
        `);


        await client.query(`
            CREATE TABLE IF NOT EXISTS oauth.schema_migrations (

                version TEXT PRIMARY KEY,

                applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()

            );
        `);


        const files = (await readdir(MIGRATIONS_DIR))

            .filter((file) => file.endsWith(".sql"))

            .sort();


        const result = await client.query<{ version: string }>(`
            SELECT version
            FROM oauth.schema_migrations
        `);


        const appliedMigrations = new Set(

            result.rows.map((row) => row.version)

        );


        for (const file of files) {

            if (appliedMigrations.has(file)) {

                console.log(`[Migration] Skipping ${file}`);

                continue;

            }


            const sql = await readFile(

                resolve(MIGRATIONS_DIR, file),

                "utf8"

            );


            if (!sql.trim()) {

                throw new Error(`Empty migration: ${file}`);

            }


            console.log(`[Migration] Applying ${file}`);


            try {

                await client.query("BEGIN");


                await client.query(sql);


                await client.query(

                    `
                    INSERT INTO oauth.schema_migrations (version)
                    VALUES ($1)
                    `,

                    [file]

                );


                await client.query("COMMIT");


                console.log(`[Migration] Applied ${file}`);

            } catch (error) {

                await client.query("ROLLBACK");

                throw error;

            }

        }


        console.log("[Migration] All migrations completed");

    } finally {

        try {

            await client.query(

                "SELECT pg_advisory_unlock($1)",

                [MIGRATION_LOCK_ID]

            );

        } finally {

            client.release();

        }

    }

}


// ============================================
// Entry point
// ============================================

async function main(): Promise<void> {

    try {

        await migrate();

    } catch (error) {

        console.error("[Migration] Failed:", error);

        process.exitCode = 1;

    } finally {

        await closeDatabasePool();

    }

}


void main();