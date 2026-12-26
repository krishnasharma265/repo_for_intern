export type LoginRequest = { email: string; password: string };
export type RegisterRequest = LoginRequest & { name: string };
export type User = { id: string; name: string; email: string };
export type TokenResponse = { access_token: string; token_type: "bearer" };
export type Audience = "commerce" | "mcp";
export type Token = { value: string; expiresAt: number; subject: string };
export const diets = ["veg", "eggetarian", "jain", "nonveg"] as const;
export type ProfileInput = {
  diet: (typeof diets)[number];
  allergens: string[];
  budget: string;
  city: string;
  address: string;
  latitude: number;
  longitude: number;
};
export type Profile = ProfileInput & {
  delivery_city_supported?: boolean;
  user_id: string;
  updated_at: string;
};
export type AuthError = {
  kind:
    | "credentials"
    | "expired"
    | "unauthorized"
    | "forbidden"
    | "network"
    | "validation"
    | "conflict"
    | "invalid"
    | "server";
  message: string;
};
