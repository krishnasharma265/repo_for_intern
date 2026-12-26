export interface InactiveTokenResponse {

    active: false;

}


export interface ActiveTokenResponse {

    active: true;

    sub: string;

    client_id: string;

    scope: string;

    aud: string;

    iss: string;

    exp: number;

    grant_id: string;

    token_type: "Bearer";

}


export type TokenVerificationResponse =

    | ActiveTokenResponse

    | InactiveTokenResponse;