"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Figtree, Syne } from "next/font/google";
import { Eye, EyeOff } from "lucide-react";

import { assetTypes } from "@/features/builder/assetTypes";
import { useAuth } from "@/features/auth/AuthProvider";

const display = Syne({
  subsets: ["latin"],
  weight: ["700", "800"],
  variable: "--font-login-display",
});

const body = Figtree({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-login-body",
});

const typeChips = assetTypes.filter((item) => !item.beta);

const fieldClass =
  "h-11 w-full rounded-lg border border-app-border bg-app-muted px-3 text-[14px] text-app-fg outline-none placeholder:text-app-subtle focus:border-app-accent";

export default function LoginPage() {
  const router = useRouter();
  const { login, signup } = useAuth();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const isSignup = mode === "signup";

  const submit = async () => {
    setError(null);
    setBusy(true);
    try {
      if (isSignup) {
        await signup({ email, password, name });
      } else {
        await login({ email, password });
      }
      router.replace("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in");
    } finally {
      setBusy(false);
    }
  };

  const switchMode = () => {
    setMode(isSignup ? "signin" : "signup");
    setError(null);
    setShowPassword(false);
  };

  return (
    <div
      className={`${display.variable} ${body.variable} home-page flex min-h-screen bg-[var(--home-stage-deep)] p-3 sm:p-4`}
    >
      <div className="home-stage flex w-full items-center rounded-[28px] px-6 py-12 sm:px-10 lg:px-16">
        <div className="mx-auto grid w-full max-w-6xl items-center gap-12 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16">
          <div>
            <p className="font-[family-name:var(--font-login-body)] text-[12px] font-medium uppercase tracking-[0.18em] text-app-subtle">
              Asset Builder
            </p>
            <h1 className="mt-5 max-w-[12ch] font-[family-name:var(--font-login-display)] text-[clamp(2.6rem,5vw,3.75rem)] font-bold leading-[0.98] tracking-[-0.04em] text-app-fg">
              Create it. <br /> Describe it. <br /> Save it.
            </h1>
            <p className="mt-5 max-w-md font-[family-name:var(--font-login-body)] text-[16px] leading-relaxed text-app-muted-fg">
              Build an asset, then save it with its metadata so it&apos;s easy
              to find and reuse later.
            </p>
            <div className="mt-6 flex max-w-md flex-wrap gap-2">
              {typeChips.map((item) => {
                const Icon = item.icon;
                return (
                  <span
                    key={item.type}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full bg-app-accent px-3 font-[family-name:var(--font-login-body)] text-[13px] font-medium text-app-accent-fg"
                  >
                    <Icon size={14} strokeWidth={1.75} />
                    {item.name}
                  </span>
                );
              })}
            </div>
          </div>

          <form
            className="rounded-[28px] border border-app-border bg-app-surface px-7 py-8 shadow-[var(--home-shadow)] sm:px-8 sm:py-9"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <h2 className="font-[family-name:var(--font-login-display)] text-[28px] font-bold tracking-[-0.03em] text-app-fg">
              {isSignup ? "Create an account" : "Welcome back"}
            </h2>
            <p className="mt-2 font-[family-name:var(--font-login-body)] text-[15px] text-app-muted-fg">
              {isSignup
                ? "Create an account to start building assets."
                : "Sign in to continue."}
            </p>

            <div className="mt-7 space-y-4 font-[family-name:var(--font-login-body)]">
              {isSignup ? (
                <label className="block">
                  <span className="text-[14px] font-medium text-app-fg">
                    Name
                  </span>
                  <input
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    autoComplete="name"
                    className={`mt-2 ${fieldClass}`}
                    placeholder="Your name"
                  />
                </label>
              ) : null}
              <label className="block">
                <span className="text-[14px] font-medium text-app-fg">
                  Email
                </span>
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                  required
                  className={`mt-2 ${fieldClass}`}
                  placeholder="name@company.com"
                />
              </label>
              <label className="block">
                <span className="text-[14px] font-medium text-app-fg">
                  Password
                </span>
                <span className="relative mt-2 block">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    autoComplete={isSignup ? "new-password" : "current-password"}
                    required
                    minLength={6}
                    className={`${fieldClass} pr-10`}
                    placeholder="Enter your password"
                  />
                  <button
                    type="button"
                    title={showPassword ? "Hide password" : "Show password"}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowPassword((value) => !value)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-app-muted-fg hover:text-app-fg"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </span>
              </label>
            </div>

            {error ? (
              <p className="mt-4 font-[family-name:var(--font-login-body)] text-[13px] text-app-danger">
                {error}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={busy}
              className="mt-6 inline-flex h-11 w-full items-center justify-center rounded-lg bg-app-accent font-[family-name:var(--font-login-body)] text-[14px] font-semibold text-app-accent-fg transition hover:bg-app-accent-hover disabled:opacity-60"
            >
              {busy ? "Please wait…" : isSignup ? "Create account" : "Sign in"}
            </button>

            <p className="mt-5 text-center font-[family-name:var(--font-login-body)] text-[14px] text-app-muted-fg">
              {isSignup ? "Already have an account? " : "New here? "}
              <button
                type="button"
                onClick={switchMode}
                className="font-medium text-app-accent-link underline-offset-2 hover:underline"
              >
                {isSignup ? "Sign in" : "Create an account"}
              </button>
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}
