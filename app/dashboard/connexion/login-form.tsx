"use client";

import { useState, type FormEvent } from "react";
import { Alert, Button, Card, Field, Input } from "@/components/ui";
import { supabaseBrowser } from "@/lib/client/supabase";

export function LoginForm({ linkError }: { linkError: boolean }) {
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const supabase = supabaseBrowser();

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!supabase) return;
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
        <p className="text-sm font-semibold uppercase tracking-wide text-brand">FidéliPass</p>
        <h1 className="mt-2 text-2xl font-bold">Espace commerçant</h1>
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
          <div className="flex flex-col gap-3 text-center">
            <p className="text-lg font-semibold">Vérifiez votre boîte mail</p>
            <p className="text-muted">
              Un lien de connexion vient d&apos;être envoyé à <strong className="text-ink">{sentTo}</strong>. Ouvrez-le sur cet appareil,
              dans ce navigateur.
            </p>
            <Button variant="ghost" onClick={() => setSentTo(null)}>
              Utiliser une autre adresse
            </Button>
          </div>
        ) : (
          <form onSubmit={submit} className="flex flex-col gap-4">
            <Field label="Adresse email">
              <Input value={email} onChange={(e) => setEmail(e.target.value)} type="email" autoComplete="email" inputMode="email" required />
            </Field>
            {error && <Alert>{error}</Alert>}
            <Button type="submit" size="lg" loading={loading} disabled={!supabase || !/^\S+@\S+\.\S+$/.test(email.trim())}>
              Recevoir mon lien de connexion
            </Button>
            <p className="text-center text-xs text-muted">Nouveau sur FidéliPass ? Le même lien crée votre compte, 30 jours d&apos;essai offerts.</p>
          </form>
        )}
      </Card>
    </>
  );
}
