"use client";

import { useState, type FormEvent } from "react";
import { Alert, Button, Card, Field, Input } from "@/components/ui";
import { supabaseBrowser } from "@/lib/client/supabase";
import { emailError } from "@/lib/client/validation";

export function LoginForm({ linkError }: { linkError: boolean }) {
  const [email, setEmail] = useState("");
  const [touched, setTouched] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const supabase = supabaseBrowser();
  const emailIssue = touched && email ? emailError(email) : null;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setTouched(true);
    if (!supabase || emailError(email)) return;
    setLoading(true);
    setError(null);
    // Le retour du lien passe par /auth/callback, qui pose la session puis ouvre le tableau de bord.
    const { error: authError } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: `${window.location.origin}/auth/callback`, shouldCreateUser: true },
    });
    setLoading(false);
    if (authError) {
      setError(authError.status === 429 ? "Trop de demandes : patientez une minute avant de redemander un lien." : "Envoi impossible. Vérifiez l'adresse et réessayez.");
      return;
    }
    setSentTo(email.trim());
  }

  return (
    <>
      <div className="text-center">
        <p className="text-sm font-semibold tracking-wide text-brand uppercase">FidéliPass</p>
        <h1 className="mt-2 text-3xl font-bold">Espace commerçant</h1>
        <p className="mt-2 text-muted">Pas de mot de passe : recevez un lien de connexion par email.</p>
      </div>
      {linkError && <Alert tone="warning">Ce lien de connexion a expiré ou a déjà servi. Demandez-en un nouveau.</Alert>}
      {!supabase && (
        <Alert tone="warning">
          Connexion indisponible : Supabase n&apos;est pas configuré (<code className="break-all">NEXT_PUBLIC_SUPABASE_URL</code> et{" "}
          <code className="break-all">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>).
        </Alert>
      )}
      <Card>
        {sentTo ? (
          <div className="flex animate-fade-up flex-col gap-3 text-center">
            <p className="text-xl font-semibold">Vérifiez votre boîte mail</p>
            <p className="text-muted">
              Un lien de connexion vient d&apos;être envoyé à <strong className="text-ink">{sentTo}</strong>. Ouvrez-le sur cet appareil, dans ce navigateur.
            </p>
            <Button variant="ghost" onClick={() => setSentTo(null)}>
              Utiliser une autre adresse
            </Button>
          </div>
        ) : (
          <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
            <Field label="Adresse email" error={emailIssue}>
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
            <Button type="submit" size="lg" loading={loading} disabled={!supabase || Boolean(emailError(email))}>
              Recevoir mon lien de connexion
            </Button>
            <p className="text-center text-xs text-muted">Nouveau sur FidéliPass ? Le même lien crée votre compte, 30 jours d&apos;essai offerts.</p>
          </form>
        )}
      </Card>
    </>
  );
}
