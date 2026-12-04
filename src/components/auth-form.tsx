"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

type AuthMode = "login" | "register";

function getErrorMessage(body: unknown) {
  if (
    typeof body === "object" &&
    body !== null &&
    "error" in body &&
    typeof body.error === "string"
  ) {
    return body.error;
  }
  return "CampusNav could not complete that request. Please try again.";
}

export default function AuthForm({ mode }: { mode: AuthMode }) {
  const router = useRouter();
  const isRegister = mode === "register";
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (isRegister && password !== confirmPassword) {
      setError("Those passwords do not match.");
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          isRegister
            ? { displayName, email, password }
            : { email, password },
        ),
      });
      const body: unknown = await response.json();
      if (!response.ok) throw new Error(getErrorMessage(body));
      router.replace("/explore");
    } catch (requestError: unknown) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "CampusNav could not complete that request. Please try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="auth-page">
      <aside className="auth-aside">
        <Link className="landing-brand auth-brand" href="/" aria-label="CampusNav home">
          <span className="landing-brand-mark" aria-hidden="true">C</span>
          <span>Campus<span>Nav</span></span>
        </Link>
        <div className="auth-aside-copy">
          <span className="auth-aside-kicker">YOUR ESUT COMPANION</span>
          <h1>{isRegister ? "Make campus feel like yours." : "Good to have you back."}</h1>
          <p>
            {isRegister
              ? "Save the places you care about and pick up where you left off."
              : "Your favourite campus places are right where you left them."}
          </p>
          <div className="auth-aside-points">
            <span><i>✓</i> Save your favourite places</span>
            <span><i>✓</i> Find campus destinations</span>
            <span><i>✓</i> Keep exploring as a visitor</span>
          </div>
        </div>
        <div className="auth-aside-bottom">
          <span className="auth-mini-map" aria-hidden="true">
            <i /><i /><i /><b />
          </span>
          <span>Enugu State University of Science and Technology</span>
        </div>
      </aside>

      <section className="auth-main">
        <div className="auth-top-link">
          <span>{isRegister ? "Already have an account?" : "New to CampusNav?"}</span>
          <Link href={isRegister ? "/login" : "/register"}>
            {isRegister ? "Log in" : "Create account"}
          </Link>
        </div>
        <div className="auth-card">
          <div className="auth-card-heading">
            <span className="auth-card-kicker">{isRegister ? "GET STARTED" : "WELCOME BACK"}</span>
            <h2>{isRegister ? "Create your account" : "Log in to CampusNav"}</h2>
            <p>
              {isRegister
                ? "A few details and you’re ready to explore."
                : "Enter your details to continue to your campus."}
            </p>
          </div>

          <form className="auth-form" onSubmit={submitForm}>
            {isRegister && (
              <label>
                <span>Your name</span>
                <input
                  autoComplete="name"
                  maxLength={100}
                  name="name"
                  onChange={(event) => setDisplayName(event.target.value)}
                  placeholder="e.g. Daniel Okafor"
                  required
                  value={displayName}
                />
              </label>
            )}
            <label>
              <span>Email address</span>
              <input
                autoComplete="email"
                maxLength={254}
                name="email"
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                required
                type="email"
                value={email}
              />
            </label>
            <label>
              <span>Password</span>
              <input
                autoComplete={isRegister ? "new-password" : "current-password"}
                maxLength={128}
                minLength={isRegister ? 12 : undefined}
                name="password"
                onChange={(event) => setPassword(event.target.value)}
                placeholder={isRegister ? "At least 12 characters" : "Enter your password"}
                required
                type="password"
                value={password}
              />
            </label>
            {isRegister && (
              <label>
                <span>Confirm password</span>
                <input
                  autoComplete="new-password"
                  maxLength={128}
                  minLength={12}
                  name="confirm-password"
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  placeholder="Type your password again"
                  required
                  type="password"
                  value={confirmPassword}
                />
              </label>
            )}
            {error && <p className="auth-error" role="alert">{error}</p>}
            <button className="auth-submit" disabled={isSubmitting} type="submit">
              {isSubmitting
                ? isRegister
                  ? "Creating your account…"
                  : "Logging in…"
                : isRegister
                  ? "Create account"
                  : "Log in"}
              {!isSubmitting && <span aria-hidden="true">→</span>}
            </button>
          </form>

          <div className="auth-divider"><span>OR</span></div>
          <Link className="auth-visitor-link" href="/explore">
            Continue as a visitor <span aria-hidden="true">→</span>
          </Link>
          <p className="auth-terms">
            By continuing, you agree to use CampusNav responsibly on campus.
          </p>
        </div>
        <Link className="auth-back-home" href="/">← Back to CampusNav</Link>
      </section>
    </main>
  );
}
