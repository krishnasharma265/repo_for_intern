import { z } from "zod";


export const LoginRequestSchema = z.object({

    email: z.email(),

    password: z.string()
        .min(1)
        .max(128)

});


export const TokenResponseSchema = z.object({

    access_token: z.string().min(1),

    token_type: z.literal("bearer")

});


export const UserResponseSchema = z.object({

    id: z.uuid(),

    name: z.string(),

    email: z.email()

});


export type LoginRequest = z.infer<
    typeof LoginRequestSchema
>;


export type TokenResponse = z.infer<
    typeof TokenResponseSchema
>;


export type CommerceUser = z.infer<
    typeof UserResponseSchema
>;