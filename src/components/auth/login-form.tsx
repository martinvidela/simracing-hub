"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { SimuHubLogo } from "@/components/brand/simuhub-logo";
import { createClient } from "@/lib/supabase/client";

type AuthMode = "login" | "register";

type LoginFormProps = {
  nextPath?: string;
  initialOAuthError?: string | null;
};

function translateAuthError(message: string): string {
  const normalized = message.toLowerCase();

  if (normalized.includes("invalid login credentials")) {
    return "Email o contraseña incorrectos.";
  }
  if (normalized.includes("user already registered")) {
    return "Ya existe una cuenta registrada con este email.";
  }
  if (normalized.includes("email not confirmed")) {
    return "Tenés que confirmar tu email antes de iniciar sesión.";
  }
  if (normalized.includes("password should be at least")) {
    return "La contraseña debe tener al menos 6 caracteres.";
  }

  return message;
}

function TwitchIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M4.2 2 2 5.7v14.5h5.2V22l2.9-1.8h4.1L22 12.4V2H4.2Zm15.6 9.5-3.4 3.4h-4.4l-2.8 2.8v-2.8H5.6V4.2h14.2v7.3ZM15.5 6.8v4.8h-2V6.8h2Zm-4.9 0v4.8h-2V6.8h2Z" />
    </svg>
  );
}

export function LoginForm({
  nextPath = "/",
  initialOAuthError = null,
}: LoginFormProps) {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(
    initialOAuthError,
  );
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isOAuthLoading, setIsOAuthLoading] = useState(false);

  const isBusy = isSubmitting || isOAuthLoading;

  async function handleTwitchLogin() {
    setErrorMessage(null);
    setInfoMessage(null);
    setIsOAuthLoading(true);

    try {
      const supabase = createClient();
      const callbackUrl = new URL("/auth/callback", window.location.origin);
      if (nextPath && nextPath !== "/") {
        callbackUrl.searchParams.set("next", nextPath);
      }

      const { error } = await supabase.auth.signInWithOAuth({
        provider: "twitch",
        options: {
          redirectTo: callbackUrl.toString(),
        },
      });

      if (error) {
        setErrorMessage("No pudimos iniciar el acceso con Twitch. Intentá de nuevo.");
        setIsOAuthLoading(false);
      }
    } catch {
      setErrorMessage("No pudimos conectar con Twitch OAuth. Intentá de nuevo.");
      setIsOAuthLoading(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || password.length < 6) {
      setErrorMessage(
        "Ingresá un email válido y una contraseña de al menos 6 caracteres.",
      );
      return;
    }

    setIsSubmitting(true);

    try {
      const supabase = createClient();

      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });

        if (error) {
          setErrorMessage(translateAuthError(error.message));
          return;
        }

        router.push(nextPath || "/");
        router.refresh();
        return;
      }

      const { data, error } = await supabase.auth.signUp({
        email: trimmedEmail,
        password,
      });

      if (error) {
        setErrorMessage(translateAuthError(error.message));
        return;
      }

      if (data.session) {
        router.push(nextPath || "/");
        router.refresh();
        return;
      }

      setInfoMessage(
        "Cuenta creada. Revisá tu casilla de email para confirmar el registro y luego iniciá sesión.",
      );
      setMode("login");
      setPassword("");
    } catch {
      setErrorMessage("No pudimos conectar con Supabase Auth. Intentá de nuevo.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-glow backdrop-blur-md sm:p-8">
      <div className="mb-6 flex items-center justify-between border-b border-line pb-4">
        <div className="flex items-center gap-3">
          <SimuHubLogo size={28} className="shrink-0 text-fg" />
          <div>
            <p className="font-mono text-xs tracking-widest text-accent uppercase">
              Paddock Access
            </p>
            <h1 className="text-2xl font-bold tracking-tight text-fg">
              SimuHub
            </h1>
          </div>
        </div>
        <span className="inline-flex items-center gap-2 rounded-full border border-accent/50 bg-surface-2 px-3 py-1 font-mono text-xs text-fg">
          <span className="h-2 w-2 rounded-full bg-accent" />
          AUTH
        </span>
      </div>

      <button
        type="button"
        onClick={handleTwitchLogin}
        disabled={isBusy}
        className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-accent bg-accent-soft px-4 py-3 text-sm font-semibold text-fg transition hover:bg-accent hover:text-on-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:cursor-not-allowed disabled:opacity-60"
      >
        <TwitchIcon />
        {isOAuthLoading ? "Conectando con Twitch..." : "Continuar con Twitch"}
      </button>

      <div className="my-5 flex items-center gap-3">
        <div className="h-px flex-1 bg-line" />
        <span className="font-mono text-[11px] uppercase tracking-wider text-muted">
          o con tu email
        </span>
        <div className="h-px flex-1 bg-line" />
      </div>

      <div className="mb-5 grid grid-cols-2 gap-2 rounded-xl border border-line bg-surface-2 p-1">
        <button
          type="button"
          onClick={() => {
            setMode("login");
            setErrorMessage(null);
            setInfoMessage(null);
          }}
          className={`rounded-lg py-2 text-sm font-semibold transition-colors ${
            mode === "login"
              ? "bg-accent text-on-accent shadow-sm"
              : "text-muted hover:text-fg"
          }`}
        >
          Iniciar sesión
        </button>
        <button
          type="button"
          onClick={() => {
            setMode("register");
            setErrorMessage(null);
            setInfoMessage(null);
          }}
          className={`rounded-lg py-2 text-sm font-semibold transition-colors ${
            mode === "register"
              ? "bg-accent text-on-accent shadow-sm"
              : "text-muted hover:text-fg"
          }`}
        >
          Crear cuenta
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="email"
            className="mb-1.5 block font-mono text-xs uppercase tracking-wider text-fg"
          >
            Email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="piloto@simracing.gg"
            className="w-full rounded-xl border border-line bg-surface-2 px-4 py-2.5 text-sm text-fg placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40"
          />
        </div>

        <div>
          <label
            htmlFor="password"
            className="mb-1.5 block font-mono text-xs uppercase tracking-wider text-fg"
          >
            Contraseña
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete={
              mode === "login" ? "current-password" : "new-password"
            }
            required
            minLength={6}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Mínimo 6 caracteres"
            className="w-full rounded-xl border border-line bg-surface-2 px-4 py-2.5 text-sm text-fg placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40"
          />
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="rounded-xl border border-danger/50 bg-danger/10 px-4 py-3 text-sm text-danger"
          >
            {errorMessage}
          </div>
        )}

        {infoMessage && (
          <div
            role="status"
            className="rounded-xl border border-accent bg-accent-soft px-4 py-3 text-sm text-fg"
          >
            {infoMessage}
          </div>
        )}

        <button
          type="submit"
          disabled={isBusy}
          className="mt-2 w-full rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-on-accent transition hover:bg-accent/85 focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2 focus:ring-offset-bg disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting
            ? "Procesando telemetría..."
            : mode === "login"
              ? "Entrar al Paddock"
              : "Registrar piloto"}
        </button>
      </form>
    </div>
  );
}
