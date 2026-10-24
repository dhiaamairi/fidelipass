"use client";

import { useState, type FormEvent } from "react";
import { Alert, Button, Card, Field, Input } from "@/components/ui";
import { TRIAL_DAYS } from "@/lib/billing/offer";
import { supabaseBrowser } from "@/lib/client/supabase";
import { LanguageSwitcher } from "@/components/language-switcher";
import { emailError } from "@/lib/client/validation";
import { useT } from "@/lib/i18n/client";

export function LoginForm({ linkError }: { linkError: boolean }) {
  const t = useT("dashboard");
  const common = useT("common");
  const [email, setEmail] = useState("");
  const [touched, setTouched] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const supabase = supabaseBrowser();
  const emailIssue = touched && email ? emailError(email, common) : null;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setTouched(true);
    if (!supabase || emailError(email, common)) return;
    setLoading(true);
    setError(null);
    // Le retour du lien passe par /auth/callback, qui pose la session puis ouvre le tableau de bord.
    const { error: authError } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: `${window.location.origin}/auth/callback`, shouldCreateUser: true },
    });
    setLoading(false);
    if (authError) {
      setError(authError.status === 429 ? t("login.tooMany") : t("login.sendFailed"));
      return;
    }
    setSentTo(email.trim());
  }

  return (
    <>
      <div className="text-center">
        <p className="text-sm font-semibold tracking-wide text-brand uppercase">FidéliPass</p>
        <h1 className="mt-2 text-3xl font-bold">{t("login.title")}</h1>
        <p className="mt-2 text-muted">{t("login.subtitle")}</p>
      </div>
      {linkError && <Alert tone="warning">{t("login.linkExpired")}</Alert>}
      {!supabase && (
        <Alert tone="warning">{t("login.notConfigured", { url: "NEXT_PUBLIC_SUPABASE_URL", key: "NEXT_PUBLIC_SUPABASE_ANON_KEY" })}</Alert>
      )}
      <Card>
        {sentTo ? (
          <div className="flex animate-fade-up flex-col gap-3 text-center">
            <p className="text-xl font-semibold">{t("login.checkInbox")}</p>
            <p className="text-muted">{t.rich("login.sentTo", { b: (text) => <strong className="text-ink">{text}</strong> }, { email: sentTo })}</p>
            <Button variant="ghost" onClick={() => setSentTo(null)}>
              {t("login.otherAddress")}
            </Button>
          </div>
        ) : (
          <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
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
            <Button type="submit" size="lg" loading={loading} disabled={!supabase || Boolean(emailError(email, common))}>
              {t("login.submit")}
            </Button>
            <p className="text-center text-xs text-muted">{t("login.newHere", { days: TRIAL_DAYS })}</p>
          </form>
        )}
      </Card>
      <LanguageSwitcher className="self-center" />
    </>
  );
}
