"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  checkSignupUsernameAvailability,
  completeEmailSignupProfile,
} from "@/actions/profile";
import { SimuHubLogo } from "@/components/brand/simuhub-logo";
import { createClient } from "@/lib/supabase/client";

type AuthMode = "login" | "register";

type LoginFormProps = {
  initialMode?: AuthMode;
  nextPath?: string;
  initialOAuthError?: string | null;
};

const USERNAME_REGEX = /^[a-zA-Z0-9_-]{3,24}$/;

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
  initialMode = "login",
  nextPath = "/",
  initialOAuthError = null,
}: LoginFormProps) {
  const router = useRouter();
  const mode = initialMode;
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(
    initialOAuthError,
  );
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isOAuthLoading, setIsOAuthLoading] = useState(false);

  const isBusy = isSubmitting || isOAuthLoading;
  const switchBasePath = mode === "login" ? "/register" : "/login";
  const alternateHref =
    nextPath && nextPath !== "/"
      ? `${switchBasePath}?next=${encodeURIComponent(nextPath)}`
      : switchBasePath;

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
        setErrorMessage(
          "No se pudo iniciar el acceso con Twitch. Intentá de nuevo.",
        );
        setIsOAuthLoading(false);
      }
    } catch {
      setErrorMessage("No se pudo conectar con Twitch OAuth. Intentá de nuevo.");
      setIsOAuthLoading(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);

    const trimmedEmail = email.trim();
    const trimmedUsername = username.trim();

    if (!trimmedEmail || password.length < 6) {
      setErrorMessage(
        "Ingresá un email válido y una contraseña de al menos 6 caracteres.",
      );
      return;
    }

    if (mode === "register" && !USERNAME_REGEX.test(trimmedUsername)) {
      setErrorMessage(
        "El username debe tener entre 3 y 24 caracteres (letras, números, - o _).",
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

      const availability =
        await checkSignupUsernameAvailability(trimmedUsername);
      if (!availability.ok) {
        setErrorMessage(
          availability.error ?? "Ese nombre de usuario no está disponible.",
        );
        return;
      }

      const { data, error } = await supabase.auth.signUp({
        email: trimmedEmail,
        password,
        options: {
          data: {
            simuhub_username: trimmedUsername,
          },
        },
      });

      if (error) {
        setErrorMessage(translateAuthError(error.message));
        return;
      }

      if (data.session) {
        const profileResult =
          await completeEmailSignupProfile(trimmedUsername);
        if (!profileResult.ok) {
          setErrorMessage(
            profileResult.error ??
              "Tu cuenta se creó, pero no pudimos guardar tu perfil.",
          );
          return;
        }

        router.push(nextPath || "/");
        router.refresh();
        return;
      }

      setInfoMessage(
        "Cuenta creada. Revisá tu email para confirmar el registro y luego iniciá sesión.",
      );
      setPassword("");
    } catch {
      setErrorMessage(
        "No pudimos conectar con Supabase Auth. Intentá de nuevo.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="animate-enter w-full max-w-sm">
      <div className="mb-6 flex items-center gap-2.5">
        <SimuHubLogo size={28} className="shrink-0 text-fg" />
        <h1 className="text-lg font-bold tracking-tight text-fg sm:text-xl">
          {mode === "login"
            ? "Iniciar sesión en SimuHub"
            : "Crear cuenta en SimuHub"}
        </h1>
      </div>

      <button
        type="button"
        onClick={handleTwitchLogin}
        disabled={isBusy}
        className="flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-on-accent transition-[transform,opacity,background-color] duration-150 hover:bg-accent/90 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:cursor-not-allowed disabled:opacity-60"
      >
        <TwitchIcon />
        {isOAuthLoading ? "Conectando con Twitch..." : "Continuar con Twitch"}
      </button>

      <p className="mt-2 text-center text-xs text-muted">
        Te vincula el canal para aparecer en vivo automáticamente
      </p>

      <div className="my-6 flex items-center gap-3">
        <div className="h-px flex-1 bg-line" />
        <span className="text-xs text-muted">o con tu email</span>
        <div className="h-px flex-1 bg-line" />
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {mode === "register" && (
          <div>
            <label
              htmlFor="username"
              className="mb-1.5 block text-xs font-medium text-fg"
            >
              Username
            </label>
            <input
              id="username"
              name="username"
              type="text"
              autoComplete="username"
              required
              minLength={3}
              maxLength={24}
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder="marto36"
              className="min-h-[44px] w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-base text-fg placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40 sm:text-sm"
            />
          </div>
        )}

        <div>
          <label
            htmlFor="email"
            className="mb-1.5 block text-xs font-medium text-fg"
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
            className="min-h-[44px] w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-base text-fg placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40 sm:text-sm"
          />
        </div>

        <div>
          <label
            htmlFor="password"
            className="mb-1.5 block text-xs font-medium text-fg"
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
            className="min-h-[44px] w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-base text-fg placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40 sm:text-sm"
          />
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="rounded-xl border border-danger/50 bg-danger/10 px-3.5 py-2.5 text-sm text-danger"
          >
            {errorMessage}
          </div>
        )}

        {infoMessage && (
          <div
            role="status"
            className="rounded-xl border border-accent bg-accent-soft px-3.5 py-2.5 text-sm text-fg"
          >
            {infoMessage}
          </div>
        )}

        <button
          type="submit"
          disabled={isBusy}
          className="flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-xl border border-line bg-surface-2 px-4 py-2.5 text-sm font-semibold text-fg transition-[transform,opacity,border-color,background-color] duration-150 hover:border-accent hover:bg-surface active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting
            ? mode === "login"
              ? "Iniciando sesión..."
              : "Creando cuenta..."
            : mode === "login"
              ? "Iniciar sesión"
              : "Crear cuenta"}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-muted">
        {mode === "login" ? (
          <>
            ¿No tenés cuenta?{" "}
            <Link
              href={alternateHref}
              className="inline-flex min-h-[44px] items-center font-semibold text-accent hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0"
            >
              Crear cuenta
            </Link>
          </>
        ) : (
          <>
            ¿Ya tenés cuenta?{" "}
            <Link
              href={alternateHref}
              className="inline-flex min-h-[44px] items-center font-semibold text-accent hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0"
            >
              Iniciar sesión
            </Link>
          </>
        )}
      </p>
    </div>
  );
}
