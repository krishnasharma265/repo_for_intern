import { settings } from "../config.js";

import {
    LoginRequestSchema,
    TokenResponseSchema,
    UserResponseSchema
} from "../types/commerce.types.js";

import type {
    CommerceUser
} from "../types/commerce.types.js";


export class CommerceAuthError extends Error {

    constructor(
        message: string,
        public readonly statusCode: number
    ) {

        super(message);

        this.name = "CommerceAuthError";

    }

}


export class CommerceService {

    private readonly baseUrl: string;

    private readonly timeoutMs = 10000;


    constructor(baseUrl: string) {

        this.baseUrl = baseUrl.replace(/\/+$/, "");

    }


    private async request(
        endpoint: string,
        options: RequestInit
    ): Promise<unknown> {

        let response: Response;

        try {

            response = await fetch(
                `${this.baseUrl}${endpoint}`,
                {
                    ...options,

                    redirect: "error",

                    signal: AbortSignal.timeout(
                        this.timeoutMs
                    )
                }
            );

        } catch {

            throw new CommerceAuthError(
                "Commerce service unavailable",
                503
            );

        }


        if (response.status === 401) {

            throw new CommerceAuthError(
                "Invalid credentials or expired authentication",
                401
            );

        }


        if (response.status === 403) {

            throw new CommerceAuthError(
                "Access denied",
                403
            );

        }


        if (response.status === 422) {

            throw new CommerceAuthError(
                "Invalid authentication request",
                422
            );

        }


        if (response.status === 429) {

            throw new CommerceAuthError(
                "Too many authentication requests",
                429
            );

        }


        if (!response.ok) {

            throw new CommerceAuthError(
                "Commerce authentication failed",
                502
            );

        }


        try {

            return await response.json();

        } catch {

            throw new CommerceAuthError(
                "Invalid Commerce API response",
                502
            );

        }

    }


    async login(
        email: string,
        password: string
    ): Promise<string> {

        const credentials = LoginRequestSchema.safeParse({

            email: email.trim().toLowerCase(),

            password

        });


        if (!credentials.success) {

            throw new CommerceAuthError(
                "Invalid email or password format",
                422
            );

        }


        const response = await this.request(

            "/auth/login?target=commerce",

            {
                method: "POST",

                headers: {
                    "Content-Type": "application/json",
                    "Accept": "application/json"
                },

                body: JSON.stringify(
                    credentials.data
                )
            }

        );


        const result = TokenResponseSchema.safeParse(
            response
        );


        if (!result.success) {

            throw new CommerceAuthError(
                "Invalid Commerce token response",
                502
            );

        }


        return result.data.access_token;

    }


    async getCurrentUser(
        accessToken: string
    ): Promise<CommerceUser> {

        const response = await this.request(

            "/auth/me",

            {
                method: "GET",

                headers: {

                    "Authorization":
                        `Bearer ${accessToken}`,

                    "Accept": "application/json"

                }
            }

        );


        const result = UserResponseSchema.safeParse(
            response
        );


        if (!result.success) {

            throw new CommerceAuthError(
                "Invalid Commerce user response",
                502
            );

        }


        return result.data;

    }


    async authenticate(
        email: string,
        password: string
    ): Promise<CommerceUser> {

        const accessToken = await this.login(
            email,
            password
        );


        const user = await this.getCurrentUser(
            accessToken
        );


        return user;

    }

}


export const commerceService = new CommerceService(
    settings.COMMERCE_API_URL
);