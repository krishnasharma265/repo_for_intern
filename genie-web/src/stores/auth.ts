import { create } from "zustand";
import * as api from "@/api/auth";
import { ApiError, commerce, genie, type Options } from "@/api/http";
import type {
  Audience,
  AuthError,
  LoginRequest,
  Profile,
  ProfileInput,
  RegisterRequest,
  Token,
  User,
} from "@/types/auth";

type Session = { user: User; commerce: Token; mcp: Token | null };
type State = {
  session: Session | null;
  generation: number;
  busy: boolean;
  error: AuthError | null;
  profile: Profile | null;
  profileState: "idle" | "loading" | "ready" | "saving" | "saved" | "failed";
  profileError: AuthError | null;
};
type Actions = {
  login: (data: LoginRequest) => Promise<boolean>;
  register: (data: RegisterRequest) => Promise<boolean>;
  reauthenticate: (password: string) => Promise<boolean>;
  logout: () => void;
  expire: (target: Audience) => void;
  clearError: () => void;
  loadProfile: () => Promise<void>;
  saveProfile: (data: ProfileInput) => Promise<void>;
};
const initial: State = {
  session: null,
  generation: 0,
  busy: false,
  error: null,
  profile: null,
  profileState: "idle",
  profileError: null,
};
let lifetime = new AbortController();
const resets = new Set<() => void>();
export function onAccountReset(reset: () => void) {
  resets.add(reset);
  return () => {
    resets.delete(reset);
  };
}

export const useAuth = create<State & Actions>((set, get) => {
  function reset(error: AuthError | null = null) {
    const previous = lifetime;
    lifetime = new AbortController();
    set({ ...initial, error, generation: get().generation + 1 });
    previous.abort();
    for (const clear of resets) clear();
  }
  async function authenticate(
    action: "login" | "register" | "renew",
    data: RegisterRequest | LoginRequest,
  ) {
    const { session, generation, busy } = get();
    if (busy || (action === "renew" ? !session || session.mcp : session))
      return false;
    const signal = AbortSignal.any([
      lifetime.signal,
      AbortSignal.timeout(30000),
    ]);
    set({ busy: true, error: null });
    let context: Parameters<typeof api.authError>[1] =
      action === "register" ? "register" : "login";
    try {
      if (action === "register" && "name" in data) {
        await api.register(data, signal);
        if (get().generation !== generation) return false;
        set({ busy: false });
        return true;
      }
      const primary =
        session?.commerce ?? (await api.login("commerce", data, signal));
      signal.throwIfAborted();
      const mcp = await api.login("mcp", data, signal);
      signal.throwIfAborted();
      context = "identity";
      const user = session?.user ?? (await api.identity(primary, signal));
      api.checkOwner(primary, user);
      await api.verifyMcp(mcp, user, signal);
      signal.throwIfAborted();
      if (get().generation !== generation) return false;
      api.checkOwner(primary, user);
      set({ busy: false, session: { user, commerce: primary, mcp } });
      return true;
    } catch (error) {
      if (get().generation === generation)
        set({
          busy: false,
          error: api.authError(
            signal.aborted ? new ApiError("network") : error,
            context,
          ),
        });
      return false;
    }
  }
  async function syncProfile(data?: ProfileInput) {
    const { session, profile, profileState, generation } = get();
    if (!session || profileState === "loading" || profileState === "saving")
      return;
    set({ profileState: data ? "saving" : "loading", profileError: null });
    try {
      const result = data
        ? await api.saveProfile(
            authenticated.commerce,
            session.user.id,
            profile,
            data,
          )
        : await api.getProfile(authenticated.commerce, session.user.id);
      if (get().generation === generation)
        set({
          profile: result,
          profileState: data ? "saved" : "ready",
        });
    } catch (error) {
      if (get().generation !== generation) return;
      if (!data && error instanceof ApiError && error.status === 404)
        set({ profile: null, profileState: "ready" });
      else
        set({
          profileState: data ? "ready" : "failed",
          profileError: api.authError(error, "profile"),
        });
    }
  }
  return {
    ...initial,
    login: (data) => authenticate("login", data),
    register: (data) => authenticate("register", data),
    reauthenticate: (password) =>
      authenticate("renew", {
        email: get().session?.user.email ?? "",
        password,
      }),
    clearError: () => set({ error: null }),
    logout: () => reset(),
    expire: (target) => {
      const { session } = get();
      if (!session) return;
      if (target === "commerce")
        reset({
          kind: "expired",
          message: "Your session expired. Please sign in again.",
        });
      else if (session.mcp)
        set({ session: { ...session, mcp: null }, error: null });
    },
    loadProfile: () => syncProfile(),
    saveProfile: syncProfile,
  };
});

type RequestOptions = Omit<Options, "token">;
async function withToken<T>(
  target: Audience,
  options: RequestOptions,
  send: (options: Options) => Promise<T>,
  stream = false,
) {
  const { session, generation, expire } = useAuth.getState();
  const token = session?.[target];
  if (!session || !token) throw new ApiError("http", 401);
  if (
    session.commerce.expiresAt <= Date.now() ||
    token.expiresAt <= Date.now()
  ) {
    expire(session.commerce.expiresAt <= Date.now() ? "commerce" : target);
    throw new ApiError("http", 401);
  }
  const signals = [lifetime.signal];
  if (options.signal) signals.push(options.signal);
  if (!stream) signals.push(AbortSignal.timeout(20000));
  const current = () =>
    useAuth.getState().generation === generation &&
    useAuth.getState().session?.[target] === token;
  try {
    const result = await send({
      ...options,
      token: token.value,
      signal: AbortSignal.any(signals),
    });
    if (!current()) throw new ApiError("cancelled");
    return result;
  } catch (error) {
    if (current() && error instanceof ApiError && error.status === 401)
      expire(target);
    throw error;
  }
}

// Keep route-to-audience selection out of view components.
export const authenticated = {
  commerce(path: string, options: RequestOptions = {}) {
    if (/^\/auth\/(login|register|token)(\/|\?|$)/.test(path))
      throw new TypeError("Use the public login or registration helper");
    return withToken(
      /^\/genie\/sessions(?:\/|\?|$)/.test(path) ? "mcp" : "commerce",
      options,
      (o) => commerce.json(path, o),
    );
  },
  genie: (path: string, options: RequestOptions = {}) =>
    withToken("mcp", options, (o) => genie.json(path, o)),
  stream: (path: string, options: RequestOptions = {}) =>
    withToken("mcp", options, (o) => genie.stream(path, o), true),
};
