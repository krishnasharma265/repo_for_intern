export interface ConsentSession {

    id: string;

    csrfToken: string;

    browserBinding: string;

    authorizationParams: Record<string, string>;

    createdAt: number;

    expiresAt: number;

}