import "dotenv/config";

import { z } from "zod";


// ============================================
// Environment configuration schema
// ============================================

const EnvSchema = z.object({

    // ----------------------------------------
    // Application
    // ----------------------------------------

    NODE_ENV: z.enum([
        "development",
        "production",
        "test"
    ]).default("development"),

    HOST: z.string().default("127.0.0.1"),

    PORT: z.coerce
        .number()
        .int()
        .min(1)
        .max(65535)
        .default(8003),


    // ----------------------------------------
    // OAuth configuration
    // ----------------------------------------

    OAUTH_ISSUER: z.string().url(),

    MCP_RESOURCE_URL: z.string().url(),

    COMMERCE_API_URL: z.string().url(),


    // ----------------------------------------
    // PostgreSQL configuration
    // ----------------------------------------

    DATABASE_URL: z.string().url().refine(

        (value) => {

            const protocol = new URL(value).protocol;

            return [
                "postgresql:",
                "postgres:"
            ].includes(protocol);

        },

        {
            message: "Invalid PostgreSQL connection URL"
        }

    ),


    // ----------------------------------------
    // Database connection pool
    // ----------------------------------------

    DB_POOL_MAX: z.coerce
        .number()
        .int()
        .positive()
        .default(10),

    DB_IDLE_TIMEOUT_MS: z.coerce
        .number()
        .int()
        .positive()
        .default(30000),

    DB_CONNECTION_TIMEOUT_MS: z.coerce
        .number()
        .int()
        .positive()
        .default(5000),
        
    INTERNAL_SERVICE_KEY: z.string().regex(
        /^[a-fA-F0-9]{64}$/,
        "Internal service key must be a 32-byte hexadecimal secret"
    ),
});


// ============================================
// Validate environment variables
// ============================================

const result = EnvSchema.safeParse(process.env);


if (!result.success) {

    console.error(
        "[Configuration] Invalid environment variables:"
    );

    for (const issue of result.error.issues) {

        console.error(
            `  ${issue.path.join(".")}: ${issue.message}`
        );

    }

    process.exit(1);

}


// ============================================
// Export validated configuration
// ============================================

export const settings = Object.freeze(result.data);

export type Settings = z.infer<typeof EnvSchema>;