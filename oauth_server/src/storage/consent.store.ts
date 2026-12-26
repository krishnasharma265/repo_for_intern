import {
    randomBytes,
    timingSafeEqual
} from "node:crypto";

import type {
    ConsentSession
} from "../types/consent.types.js";


const SESSION_TTL_MS = 5 * 60 * 1000;

const MAX_SESSIONS = 10000;


function generateToken(): string {

    return randomBytes(32).toString("hex");

}


function secureEqual(
    first: string,
    second: string
): boolean {

    const a = Buffer.from(first);

    const b = Buffer.from(second);

    return (
        a.length === b.length &&
        timingSafeEqual(a, b)
    );

}


export class ConsentStore {

    private readonly sessions = new Map<
        string,
        ConsentSession
    >();


    constructor() {

        const cleanupTimer = setInterval(
            () => this.cleanup(),
            60000
        );

        cleanupTimer.unref();

    }


    create(
        authorizationParams: Record<string, string>,
        browserBinding: string
    ): ConsentSession {

        this.cleanup();

        if (this.sessions.size >= MAX_SESSIONS) {

            throw new Error(
                "Consent session capacity exceeded"
            );

        }

        const now = Date.now();

        const session: ConsentSession = {

            id: generateToken(),

            csrfToken: generateToken(),

            browserBinding,

            authorizationParams: {
                ...authorizationParams
            },

            createdAt: now,

            expiresAt: now + SESSION_TTL_MS

        };

        this.sessions.set(
            session.id,
            session
        );

        return session;

    }


    get(
        sessionId: string
    ): ConsentSession | null {

        const session = this.sessions.get(
            sessionId
        );

        if (!session) {

            return null;

        }

        if (Date.now() >= session.expiresAt) {

            this.sessions.delete(sessionId);

            return null;

        }

        return session;

    }


    validate(
        sessionId: string,
        csrfToken: string,
        browserBinding: string
    ): ConsentSession | null {

        const session = this.get(sessionId);

        if (!session) {

            console.warn(
                "[Consent] Session not found or expired"
            );

            return null;

        }

        if (
            !secureEqual(
                session.csrfToken,
                csrfToken
            )
        ) {

            console.warn(
                "[Consent] CSRF token mismatch"
            );

            return null;

        }

        if (
            !secureEqual(
                session.browserBinding,
                browserBinding
            )
        ) {

            console.warn(
                "[Consent] Browser binding mismatch"
            );

            return null;

        }

        console.info(
            "[Consent] Session validated successfully"
        );

        return session;

    }

    consume(
        sessionId: string,
        csrfToken: string,
        browserBinding: string
    ): ConsentSession | null {

        const session = this.validate(
            sessionId,
            csrfToken,
            browserBinding
        );

        if (!session) {

            return null;

        }

        this.sessions.delete(sessionId);

        return session;

    }


    delete(sessionId: string): void {

        this.sessions.delete(sessionId);

    }


    private cleanup(): void {

        const now = Date.now();

        for (
            const [id, session]
            of this.sessions
        ) {

            if (now >= session.expiresAt) {

                this.sessions.delete(id);

            }

        }

    }

}


export const consentStore = new ConsentStore();