"use client";

import type { AuthError } from "@supabase/supabase-js";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { CheckCircleIcon } from "@/components/icons";
import { LanguageSwitcher } from "@/components/language-switcher";
import { Alert, Button, buttonClass, Card, Field, Input } from "@/components/ui";
import { mailAppFor } from "@/lib/client/mail-apps";
import { supabaseBrowser } from "@/lib/client/supabase";
import { emailError } from "@/lib/client/validation";
import { useT } from "@/lib/i18n/client";

// Supabase n'accepte qu'un envoi par minute et par adresse.
const RESEND_SECONDS = 60;
// Durée de l'essai gratuit. Provisoire : à remplacer par TRIAL_DAYS de "@/lib/billing/offer"
// (branche essai-15-jours) une fois celle-ci dans main.
const TRIAL_DAYS = 15;

function sendErrorKey(error: AuthError) {
  if (error.status === 429 || error.code === "over_email_send_rate_limit" || error.code === "over_request_rate_limit") return "login.tooMany" as const;
  // Serveur d'envoi par défaut de Supabase : il n'écrit qu'aux membres de l'équipe (docs/LANCEMENT.md §2).
  if (error.code === "email_address_not_authorized") return "login.notAuthorized" as const;
  if (error.code === "email_address_invalid") return "login.emailRejected" as const;
  return "login.sendFailed" as const;
}

function verifyErrorKey(error: AuthError) {
  if (error.status === 429 || error.code === "over_request_rate_limit") return "login.tooManyTries" as const;
  // Supabase répond « otp_expired » au code faux comme au code périmé.
  if (error.code === "otp_expired" || error.status === 403) return "login.codeInvalid" as const;
  return "login.verifyFailed" as const;
}

// Connexion et inscription du patron, sans mot de passe : un email avec un code à taper et un lien.
// Le code marche partout (autre téléphone, application Gmail…) ; le lien, vérifié par le serveur
// (/auth/confirm), aussi. Un nouvel email crée le compte : « inscription » ne change que les textes.
export function EmailSignIn({ mode, linkError = false }: { mode: "login" | "signup"; linkError?: boolean }) {
  const t = useT("dashboard");
  const common = useT("common");
  const router = useRouter();
  const supabase = supabaseBrowser();
  const [email, setEmail] = useState("");
  const [touched, setTouched] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<"send" | "verify" | null>(null);
  const [resendIn, setResendIn] = useState(0);
  const emailIssue = touched && email ? emailError(email, common) : null;
  const codeReady = /^\d{6,10}$/.test(code);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  async function requestCode(target: string): Promise<boolean> {
    if (!supabase) return false;
    setBusy("send");
    setError(null);
    setNotice(null);
    // emailRedirectTo ne sert qu'à l'ancien modèle d'email (lien PKCE, /auth/callback).
    const { error: authError } = await supabase.auth.signInWithOtp({
      email: target,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback`, shouldCreateUser: true },
    });
    setBusy(null);
    if (authError) {
      setError(t(sendErrorKey(authError)));
      return false;
    }
    setResendIn(RESEND_SECONDS);
    return true;
  }

  async function submitEmail(event: FormEvent) {
    event.preventDefault();
    setTouched(true);
    if (emailError(email, common)) return;
    const target = email.trim();
    if (await requestCode(target)) {
      setSentTo(target);
      setCode("");
    }
  }

  async function verify(token: string) {
    if (!supabase || !sentTo || busy) return;
    setBusy("verify");
    setError(null);
    setNotice(null);
    const { error: authError } = await supabase.auth.verifyOtp({ email: sentTo, token, type: "email" });
    if (authError) {
      setBusy(null);
      setError(t(verifyErrorKey(authError)));
      return;
    }
    // Session posée dans les cookies par la bibliothèque : le tableau de bord la lit (busy reste
    // actif pendant la navigation).
    router.replace("/dashboard");
  }

  async function resend() {
    if (!sentTo) return;
    setCode("");
    if (await requestCode(sentTo)) setNotice(t("login.resent"));
  }

  function changeCode(value: string) {
    const digits = value.replace(/\D/g, "").slice(0, 10);
    // Code collé ou proposé par le clavier du téléphone : connexion sans appuyer sur le bouton.
    const filledAtOnce = digits.length >= 6 && digits.length - code.length > 1;
    setCode(digits);
    if (filledAtOnce) void verify(digits);
  }

  const mailApp = sentTo ? mailAppFor(sentTo) : null;
  const signup = mode === "signup";
  return (
    <>
      <div className="text-center">
        <Link href="/" className="text-sm font-semibold tracking-wide text-brand uppercase">
          FidéliPass
        </Link>
        {signup && <p className="mt-3 text-xs font-medium text-muted">{t("signup.step", { current: 1, total: 2 })}</p>}
        <h1 className="mt-2 text-3xl font-bold">{t(signup ? "signup.title" : "login.title")}</h1>
        <p className="mt-2 text-muted">{signup ? t("signup.subtitle", { days: TRIAL_DAYS }) : t("login.subtitle")}</p>
      </div>
      {linkError && !sentTo && <Alert tone="warning">{t("login.linkExpired")}</Alert>}
      {!supabase && (
        <Alert tone="warning">{t("login.notConfigured", { url: "NEXT_PUBLIC_SUPABASE_URL", key: "NEXT_PUBLIC_SUPABASE_ANON_KEY" })}</Alert>
      )}
      <Card>
        {sentTo ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (codeReady) void verify(code);
            }}
            className="flex animate-fade-up flex-col gap-5"
            noValidate
          >
            <div className="text-center">
              <p className="text-xl font-semibold">{t("login.checkInbox")}</p>
              <p className="mt-1 text-muted">{t.rich("login.sentTo", { b: (text) => <strong className="break-all text-ink">{text}</strong> }, { email: sentTo })}</p>
            </div>
            <Field label={t("login.code")} hint={t("login.codeHint")}>
              <Input
                value={code}
                onChange={(e) => changeCode(e.target.value)}
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                className="text-center text-2xl font-semibold tracking-[0.35em] tabular-nums"
              />
            </Field>
            {error && <Alert>{error}</Alert>}
            {notice && <Alert tone="success">{notice}</Alert>}
            <Button type="submit" size="lg" loading={busy === "verify"} disabled={!codeReady || busy !== null}>
              {t("login.verify")}
            </Button>
            {mailApp && (
              <a href={mailApp.url} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary")}>
                {t("login.openMail", { app: mailApp.name })}
              </a>
            )}
            <div className="flex flex-wrap justify-center gap-x-2 gap-y-1">
              <Button variant="ghost" onClick={resend} loading={busy === "send"} disabled={resendIn > 0 || busy !== null}>
                {resendIn > 0 ? t("login.resendIn", { seconds: resendIn }) : t("login.resend")}
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  setSentTo(null);
                  setError(null);
                  setNotice(null);
                }}
                disabled={busy !== null}
              >
                {t("login.otherAddress")}
              </Button>
            </div>
            <p className="text-center text-xs text-muted">{t("login.spamHint")}</p>
          </form>
        ) : (
          <form onSubmit={submitEmail} className="flex flex-col gap-5" noValidate>
            <Field label={t("login.email")} error={emailIssue}>
              <Input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onBlur={() => setTouched(true)}
                invalid={Boolean(emailIssue)}
                type="email"
                autoComplete="email"
                inputMode="email"
                autoFocus
              />
            </Field>
            {error && <Alert>{error}</Alert>}
            <Button type="submit" size="lg" loading={busy === "send"} disabled={!supabase || Boolean(emailError(email, common))}>
              {t(signup ? "signup.submit" : "login.submit")}
            </Button>
          </form>
        )}
      </Card>
      {signup && !sentTo && (
        <ul className="flex flex-col gap-3 px-1">
          {(["signup.perk1", "signup.perk2", "signup.perk3"] as const).map((key) => (
            <li key={key} className="flex items-start gap-3 text-[0.9375rem] text-muted">
              <CheckCircleIcon className="mt-0.5 size-5 shrink-0 text-brand" />
              {t(key)}
            </li>
          ))}
        </ul>
      )}
      <p className="text-center text-sm text-muted">
        {t(signup ? "signup.haveAccount" : "login.noAccount")}{" "}
        <Link href={signup ? "/dashboard/connexion" : "/dashboard/inscription"} className="font-semibold text-brand underline-offset-2 hover:underline">
          {signup ? t("signup.loginLink") : t("login.signupLink", { days: TRIAL_DAYS })}
        </Link>
      </p>
      <LanguageSwitcher className="self-center" />
    </>
  );
}
