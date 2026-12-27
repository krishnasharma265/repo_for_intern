import { ApiError, commerce, type Options } from "./http";
import {
  diets,
  type Audience,
  type AuthError,
  type LoginRequest,
  type Profile,
  type ProfileInput,
  type RegisterRequest,
  type Token,
  type TokenResponse,
  type User,
} from "@/types/auth";

function invalid(): never {
  throw new ApiError("invalid-response");
}
function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function user(value: unknown): User {
  if (
    !record(value) ||
    typeof value.id !== "string" ||
    !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value.id) ||
    typeof value.name !== "string" ||
    typeof value.email !== "string"
  )
    invalid();
  return { id: value.id, name: value.name, email: value.email };
}

function profile(value: unknown, owner: string): Profile {
  if (!record(value)) invalid();
  const {
    user_id,
    updated_at,
    city,
    address,
    diet,
    allergens,
    budget,
    latitude,
    longitude,
  } = value;
  const choice = diets.find((d) => d === diet);
  if (
    user_id !== owner ||
    typeof updated_at !== "string" ||
    !Number.isFinite(Date.parse(updated_at)) ||
    typeof city !== "string" ||
    typeof address !== "string" ||
    !choice ||
    !Array.isArray(allergens) ||
    !allergens.every((a: unknown) => typeof a === "string") ||
    typeof budget !== "string" ||
    !/^\d+(\.\d{1,2})?$/.test(budget) ||
    typeof latitude !== "number" ||
    Math.abs(latitude) > 90 ||
    typeof longitude !== "number" ||
    Math.abs(longitude) > 180
  )
    invalid();
  return {
    user_id,
    updated_at,
    ...(value.delivery_city_supported === false
      ? { delivery_city_supported: false }
      : {}),
    city,
    address,
    diet: choice,
    allergens,
    budget,
    latitude,
    longitude,
  };
}

export async function register(
  { name, email, password }: RegisterRequest,
  signal: AbortSignal,
) {
  return user(
    await commerce.json("/auth/register", {
      method: "POST",
      body: { name, email, password },
      signal,
    }),
  );
}

// The issuing backend validates credentials. Claims here are scheduling and mix-up checks only.
function readToken({ access_token }: TokenResponse, target: Audience): Token {
  const parts = access_token.split(".");
  if (parts.length !== 3 || !parts[1]) invalid();
  let payload: unknown;
  try {
    payload = JSON.parse(
      atob(parts[1].replaceAll("-", "+").replaceAll("_", "/")),
    );
  } catch {
    invalid();
  }
  if (
    !record(payload) ||
    payload.type !== "access" ||
    typeof payload.sub !== "string" ||
    payload.aud !== `twiggy-${target}` ||
    typeof payload.exp !== "number" ||
    !Number.isSafeInteger(payload.exp)
  )
    invalid();
  return {
    value: access_token,
    expiresAt: payload.exp * 1000,
    subject: payload.sub,
  };
}
export async function login(
  target: Audience,
  { email, password }: LoginRequest,
  signal: AbortSignal,
) {
  const result = await commerce.json(`/auth/login?target=${target}`, {
    method: "POST",
    body: { email, password },
    signal,
  });
  if (
    !record(result) ||
    typeof result.access_token !== "string" ||
    result.token_type !== "bearer"
  )
    invalid();
  return readToken(
    { access_token: result.access_token, token_type: result.token_type },
    target,
  );
}

export async function identity(token: Token, signal: AbortSignal) {
  return user(await commerce.json("/auth/me", { token: token.value, signal }));
}

export function checkOwner(token: Token, owner: User) {
  if (token.subject !== owner.id) invalid();
  if (token.expiresAt <= Date.now()) throw new ApiError("http", 401);
}

export async function verifyMcp(
  token: Token,
  owner: User,
  signal: AbortSignal,
) {
  checkOwner(token, owner);
  // A denied MCP credential blocks sign-in. History availability is handled
  // separately by the conversation list, which has its own retry UI.
  try {
    await commerce.json("/genie/sessions?limit=1", {
      token: token.value,
      signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
    });
  } catch (error) {
    if (
      signal.aborted ||
      !(error instanceof ApiError) ||
      error.status === 401 ||
      error.status === 403
    )
      throw error;
  }
  checkOwner(token, owner);
}

export function authError(
  error: unknown,
  context: "login" | "register" | "profile" | "identity",
): AuthError {
  if (error instanceof ApiError) {
    if (error.status === 401)
      return context === "login"
        ? { kind: "credentials", message: "Incorrect email or password." }
        : {
            kind: "unauthorized",
            message:
              "Your session could not be verified. Please sign in again.",
          };
    if (error.status === 403)
      return {
        kind: "forbidden",
        message: "You don’t have permission for this action.",
      };
    if (error.status === 409)
      return {
        kind: "conflict",
        message:
          context === "register"
            ? "Unable to create this account. The email may already be registered."
            : "Profile conflict. Reload your profile and try again.",
      };
    if (context === "profile" && error.detail === "Unsupported delivery city")
      return {
        kind: "validation",
        message: "Select a supported delivery city.",
      };
    if (error.status === 422)
      return {
        kind: "validation",
        message: "Check your entries and try again.",
      };
    if (error.kind === "network" || error.kind === "cancelled")
      return {
        kind: "network",
        message: "Could not reach Twiggy. Check your connection and try again.",
      };
    if (error.kind === "invalid-response")
      return {
        kind: "invalid",
        message: "Could not verify the account or response. Please try again.",
      };
  }
  return {
    kind: "server",
    message: "Twiggy is unavailable right now. Please try again.",
  };
}

type AuthorizedRequest = (
  path: string,
  options?: Omit<Options, "token">,
) => Promise<unknown>;
const profilePath = "/users/me/profile";

export async function getProfile(request: AuthorizedRequest, owner: string) {
  return profile(await request(profilePath), owner);
}

export function profileChanges(
  current: Profile,
  values: ProfileInput,
): Partial<ProfileInput> {
  const { diet, allergens, budget, city, address, latitude, longitude } =
    values;
  const changes: Partial<ProfileInput> = {};
  if (current.diet !== diet) changes.diet = diet;
  if (current.budget !== budget) changes.budget = budget;
  if (
    current.allergens.length !== allergens.length ||
    allergens.some((item, index) => current.allergens[index] !== item)
  )
    changes.allergens = allergens;
  if (
    current.city !== city ||
    current.address !== address ||
    current.latitude !== latitude ||
    current.longitude !== longitude
  )
    Object.assign(changes, { city, address, latitude, longitude });
  return changes;
}

export async function saveProfile(
  request: AuthorizedRequest,
  owner: string,
  current: Profile | null,
  values: ProfileInput,
) {
  const body = current ? profileChanges(current, values) : values;
  if (current && !Object.keys(body).length) return current;
  return profile(
    await request(profilePath, { method: current ? "PATCH" : "POST", body }),
    owner,
  );
}
