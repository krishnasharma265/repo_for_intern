import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
    NODE_ENV: z
        .enum(["development", "production", "test"])
        .default("development"),

    HOST: z.string().default("127.0.0.1"),

    PORT: z.coerce.number()
        .int()
        .min(1)
        .max(65535)
        .default(8003),

    OAUTH_ISSUER: z.string().url(),

    MCP_RESOURCE_URL: z.string().url(),

    COMMERCE_API_URL: z.string().url()
});

const result = envSchema.safeParse(process.env);

if (!result.success) {
    console.error(
        "Invalid environment configuration:",
        result.error.flatten().fieldErrors
    );

    process.exit(1);
}

export const settings = result.data;