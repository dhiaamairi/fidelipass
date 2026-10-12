"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { LoyaltyCard } from "@/components/loyalty-card";
import { Turnstile } from "@/components/turnstile";
import { Alert, Button, Card, Field, Input, PageSpinner } from "@/components/ui";
import { api, ApiClientError, errorText } from "@/lib/client/api";
import type { PublicMerchant } from "@/lib/client/card";

type Step = { name: "form" } | { name: "recover" } | { name: "code"; phone: string; known: boolean };

export function EnrollFlow({ slug }: { slug: string }) {
  const router = useRouter();
  const [merchant, setMerchant] = useState<PublicMerchant | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [step, setStep] = useState<Step>({ name: "form" });

  useEffect(() => {
    api<PublicMerchant>(`/api/v1/public/merchants/${encodeURIComponent(slug)}`)
      .then(setMerchant)
      .catch((error: unknown) =>
        setLoadError(error instanceof ApiClientError && error.code === "MERCHANT_NOT_FOUND" ? "Ce commerce n'existe pas ou n'a pas encore de carte de fidélité." : errorText(error)),
      );
  }, [slug]);

  const openCard = useCallback((cardId: string) => router.push(`/c/${cardId}`), [router]);

  if (loadError) return <Alert>{loadError}</Alert>;
  if (!merchant) return <PageSpinner />;

  const { program } = merchant;
  return (
    <div className="flex flex-col gap-6">
      <header className="text-center">
        <h1 className="text-2xl font-bold">{merchant.name}</h1>
        <p className="mt-1 text-muted">
          Votre carte de fidélité dans votre téléphone, sans application.
          {program.welcomeStamps > 0 && (
            <>
              {" "}
              <strong className="text-ink">
                {program.welcomeStamps} {program.type === "stamps" ? (program.welcomeStamps > 1 ? "tampons offerts" : "tampon offert") : "points offerts"} à l&apos;inscription.
              </strong>
            </>
          )}
        </p>
      </header>

      <LoyaltyCard
        merchantName={merchant.name}
        logoUrl={merchant.logoUrl}
        type={program.type}
        rewardLabel={program.rewardLabel}
        balance={Math.min(program.welcomeStamps, program.goal)}
        goal={program.goal}
        design={program.design}
      />

      {step.name === "form" && (
        <EnrollForm slug={slug} onCreated={openCard} onKnownPhone={(phone) => setStep({ name: "code", phone, known: true })} onRecover={() => setStep({ name: "recover" })} />
      )}
      {step.name === "recover" && (
        <RecoverForm slug={slug} onSent={(phone) => setStep({ name: "code", phone, known: false })} onBack={() => setStep({ name: "form" })} />
      )}
      {step.name === "code" && (
        <CodeForm slug={slug} phone={step.phone} known={step.known} onVerified={openCard} onBack={() => setStep({ name: "form" })} />
      )}
    </div>
  );
}

function EnrollForm({
  slug,
  onCreated,
  onKnownPhone,
  onRecover,
}: {
  slug: string;
  onCreated: (cardId: string) => void;
  onKnownPhone: (phone: string) => void;
  onRecover: () => void;
}) {
  const [firstName, setFirstName] = useState("");
  const [phone, setPhone] = useState("");
  const [consent, setConsent] = useState(false); // jamais coché par défaut (RGPD)
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [loading, setLoading] = useState(false);
  const needsTurnstile = Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const result = await api<{ status: "created"; cardId: string } | { status: "otp_required" }>("/api/v1/public/enroll", {
        method: "POST",
        body: { slug, firstName, phone, consentMarketing: consent, turnstileToken: turnstileToken ?? undefined },
      });
      if (result.status === "created") onCreated(result.cardId);
      else onKnownPhone(phone);
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught : null);
      setLoading(false);
    }
  }

  return (
    <Card>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <h2 className="text-lg font-semibold">Créer ma carte</h2>
        <Field label="Prénom" error={error?.fieldMessage("firstName")}>
          <Input value={firstName} onChange={(e) => setFirstName(e.target.value)} autoComplete="given-name" required maxLength={50} />
        </Field>
        <Field label="Téléphone" hint="Pour retrouver votre carte si vous changez de téléphone." error={error?.fieldMessage("phone")}>
          <Input value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" inputMode="tel" autoComplete="tel" placeholder="06 12 34 56 78" required />
        </Field>
        <label className="flex items-start gap-3 text-sm text-muted">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 size-5 accent-brand" />
          <span>J&apos;accepte de recevoir les offres de ce commerce sur ma carte (facultatif, désactivable à tout moment).</span>
        </label>
        <Turnstile onToken={setTurnstileToken} />
        {error && !error.details.fields?.some((f) => f.path === "firstName" || f.path === "phone") && <Alert>{errorText(error)}</Alert>}
        <Button type="submit" size="lg" loading={loading} disabled={!firstName.trim() || !phone.trim() || (needsTurnstile && !turnstileToken)}>
          Obtenir ma carte
        </Button>
        <p className="text-center text-xs text-muted">
          Données utilisées uniquement par ce commerce pour votre carte.{" "}
          <Link href="/confidentialite" className="underline">
            Confidentialité
          </Link>
        </p>
      </form>
      <div className="mt-4 border-t border-line pt-4 text-center">
        <Button variant="ghost" onClick={onRecover}>
          J&apos;ai déjà une carte
        </Button>
      </div>
    </Card>
  );
}

function RecoverForm({ slug, onSent, onBack }: { slug: string; onSent: (phone: string) => void; onBack: () => void }) {
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<ApiClientError | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await api("/api/v1/public/otp/send", { method: "POST", body: { slug, phone } });
      onSent(phone);
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught : null);
      setLoading(false);
    }
  }

  return (
    <Card>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <h2 className="text-lg font-semibold">Retrouver ma carte</h2>
        <Field label="Téléphone utilisé à l'inscription" error={error?.fieldMessage("phone")}>
          <Input value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" inputMode="tel" autoComplete="tel" placeholder="06 12 34 56 78" />
        </Field>
        {error && !error.fieldMessage("phone") && <Alert>{errorText(error)}</Alert>}
        <Button type="submit" size="lg" loading={loading} disabled={!phone.trim()}>
          Recevoir un code par SMS
        </Button>
        <Button type="button" variant="ghost" onClick={onBack}>
          Retour
        </Button>
      </form>
    </Card>
  );
}

function CodeForm({
  slug,
  phone,
  known,
  onVerified,
  onBack,
}: {
  slug: string;
  phone: string;
  known: boolean;
  onVerified: (cardId: string) => void;
  onBack: () => void;
}) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const result = await api<{ cardId: string }>("/api/v1/public/otp/verify", { method: "POST", body: { slug, phone, code } });
      onVerified(result.cardId);
    } catch (caught) {
      setError(errorText(caught));
      setLoading(false);
    }
  }

  async function resend() {
    setError(null);
    try {
      await api("/api/v1/public/otp/send", { method: "POST", body: { slug, phone } });
      setInfo("Un nouveau code vient d'être envoyé.");
    } catch (caught) {
      setError(errorText(caught));
    }
  }

  return (
    <Card>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <h2 className="text-lg font-semibold">Code reçu par SMS</h2>
        <p className="text-sm text-muted">
          {known ? "Ce numéro a déjà une carte chez ce commerce. " : ""}
          Si ce numéro est enregistré, un code à 6 chiffres vient de lui être envoyé. Il est valable 10 minutes.
        </p>
        <Field label="Code à 6 chiffres">
          <Input
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            inputMode="numeric"
            autoComplete="one-time-code"
            className="text-center text-2xl tracking-[0.5em]"
            maxLength={6}
          />
        </Field>
        {error && <Alert>{error}</Alert>}
        {info && <Alert tone="success">{info}</Alert>}
        <Button type="submit" size="lg" loading={loading} disabled={code.length !== 6}>
          Valider
        </Button>
        <div className="flex justify-between">
          <Button type="button" variant="ghost" onClick={onBack}>
            Retour
          </Button>
          <Button type="button" variant="ghost" onClick={resend}>
            Renvoyer le code
          </Button>
        </div>
      </form>
    </Card>
  );
}
