import {
  ArrowRight,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  UserRound,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { useAuth } from "@/stores/auth";

type Mode = "login" | "signup" | "renew";
export function AccountForm({
  mode,
  from = "/",
  registered = false,
}: {
  mode: Mode;
  from?: string;
  registered?: boolean;
}) {
  const signup = mode === "signup";
  const renew = mode === "renew";
  const [visible, show] = useState(false);
  const [invalid, setInvalid] = useState<Record<string, string>>({});
  const { busy, error, clearError, register, login, reauthenticate, session } =
    useAuth();
  const navigate = useNavigate();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (useAuth.getState().busy) return;
    const form = event.currentTarget;
    const input = (key: string) =>
      form.elements.namedItem(key) as HTMLInputElement;
    const email = input("email").value.trim();
    const name = signup ? input("name").value.trim() : "";
    const password = input("password");
    const issues: Record<string, string> = {};
    if (signup && ([...name].length < 2 || [...name].length > 100))
      issues.name = "Enter a name between 2 and 100 characters.";
    if (!email || input("email").validity.typeMismatch)
      issues.email = "Enter a valid email address.";
    if (
      [...password.value].length < (signup ? 8 : 1) ||
      [...password.value].length > 128
    )
      issues.password = signup
        ? "Use 8–128 characters."
        : "Enter your password (up to 128 characters).";
    clearError();
    setInvalid(issues);
    const first = Object.keys(issues)[0];
    if (first) {
      input(first).focus();
      return;
    }
    const pending = renew
      ? reauthenticate(password.value)
      : signup
        ? register({ name, email, password: password.value })
        : login({ email, password: password.value });
    password.value = "";
    show(false);
    if ((await pending) && signup)
      navigate("/login", { replace: true, state: { registered: true, from } });
  }
  const action = renew
    ? "Reconnect Genie"
    : signup
      ? "Create account"
      : "Sign in";
  return (
    <section
      className={renew ? "renew-panel" : "account-card"}
      aria-labelledby="account-heading"
    >
      <div className="text-center">
        <img src="/genie.svg" className="mx-auto mb-3 w-28" alt="Genie" />
        <h1 id="account-heading" className="text-3xl font-bold tracking-tight">
          {renew
            ? "Reconnect Genie"
            : signup
              ? "Create your account"
              : "Welcome back"}
        </h1>
        <p className="mt-2 text-sm text-secondary">
          {renew
            ? "Your Genie session expired. Your Twiggy account is still signed in."
            : signup
              ? "Join Twiggy to start ordering with Genie."
              : "Sign in to Twiggy to continue with Genie."}
        </p>
      </div>
      <form
        noValidate
        onSubmit={submit}
        aria-busy={busy}
        className="mt-6 grid grid-cols-1 gap-4"
        onInput={() => {
          if (error) clearError();
        }}
      >
        {registered && !error && (
          <p role="status" className="text-sm text-green-800">
            Account created. Sign in to continue.
          </p>
        )}
        {signup && (
          <div>
            <label htmlFor="name">Name</label>
            <div className="field">
              <UserRound aria-hidden />
              <input
                id="name"
                name="name"
                autoComplete="name"
                placeholder="Your name"
                required
                readOnly={busy}
                aria-invalid={!!invalid.name}
                aria-describedby={invalid.name ? "name-error" : undefined}
              />
            </div>
            {invalid.name && (
              <p id="name-error" className="field-error">
                {invalid.name}
              </p>
            )}
          </div>
        )}
        <div>
          <label htmlFor="email">Email address</label>
          <div className="field">
            <Mail aria-hidden />
            <input
              name="email"
              id="email"
              type="email"
              autoComplete="username"
              placeholder="you@example.com"
              required
              defaultValue={renew ? session?.user.email : undefined}
              readOnly={renew || busy}
              aria-invalid={!!invalid.email}
              aria-describedby={invalid.email ? "email-error" : undefined}
            />
          </div>
          {invalid.email && (
            <p id="email-error" className="field-error">
              {invalid.email}
            </p>
          )}
        </div>
        <div>
          <label htmlFor="password">Password</label>
          <div className="field">
            <LockKeyhole aria-hidden />
            <input
              name="password"
              id="password"
              type={visible ? "text" : "password"}
              placeholder={signup ? "8–128 characters" : "Enter your password"}
              required
              readOnly={busy}
              autoComplete={signup ? "new-password" : "current-password"}
              aria-invalid={!!invalid.password}
              aria-describedby={invalid.password ? "password-error" : undefined}
            />
            <button
              type="button"
              aria-label={visible ? "Hide password" : "Show password"}
              className="grid size-11 shrink-0 place-items-center rounded-control text-secondary hover:text-ink"
              onClick={() => show(!visible)}
            >
              {visible ? <EyeOff size={19} /> : <Eye size={19} />}
            </button>
          </div>
          {invalid.password && (
            <p id="password-error" className="field-error">
              {invalid.password}
            </p>
          )}
        </div>
        {error && (
          <p role="alert" className="text-sm text-error">
            {error.message}
          </p>
        )}
        <button
          type="submit"
          disabled={busy}
          className="primary-action mt-1 min-h-12"
        >
          {busy ? "Please wait…" : action}
          {!busy && <ArrowRight size={18} aria-hidden />}
        </button>
      </form>
      {!renew && (
        <p className="mt-5 text-center text-sm text-secondary">
          {signup ? "Already have an account?" : "New to Twiggy?"}{" "}
          <Link
            className="font-semibold text-primary-edge hover:underline"
            to={signup ? "/login" : "/signup"}
            state={{ from }}
            onClick={clearError}
          >
            {signup ? "Sign in" : "Create account"}
          </Link>
        </p>
      )}
    </section>
  );
}
