"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ExclamationTriangleIcon, GiftIcon, SignpostIcon, SparklesIcon } from "@/components/icons";
import { LoyaltyCard } from "@/components/loyalty-card";
import { Turnstile } from "@/components/turnstile";
import { Alert, Button, buttonClass, Card, EmptyState, Field, Input, Select, Skeleton } from "@/components/ui";
import { api, ApiClientError, errorText } from "@/lib/client/api";
import type { PublicMerchant } from "@/lib/client/card";
import { firstNameError, phoneError } from "@/lib/client/validation";

type Step = { name: "form" } | { name: "recover" } | { name: "code"; phone: string; known: boolean };

export function EnrollFlow({ slug }: { slug: string }) {
  const router = useRouter();
  const [merchant, setMerchant] = useState<PublicMerchant | null>(null);
  const [loadError, setLoadError] = useState<{ unknown: boolean; message: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [step, setStep] = useState<Step>({ name: "form" });

  useEffect(() => {
    api<PublicMerchant>(`/api/v1/public/merchants/${encodeURIComponent(slug)}`)
      .then(setMerchant)
      // 404 : slug inconnu ; 400 : adresse mal formée (lien tronqué, faute de frappe).
      .catch((error: unknown) => setLoadError({ unknown: error instanceof ApiClientError && (error.status === 404 || error.status === 400), message: errorText(error) }));
  }, [slug, attempt]);

  const openCard = useCallback((cardId: string) => router.push(`/c/${cardId}`), [router]);

  if (loadError?.unknown) {
    return (
      <EmptyState
        icon={<SignpostIcon />}
        title="Commerce introuvable"
        action={
          <Link href="/" className={`${buttonClass("secondary", "lg")} rounded-full px-7`}>
            Accueil FidéliPass
          </Link>
        }
      >
        Ce commerce n&apos;existe pas ou n&apos;a pas encore de carte de fidélité. Vérifiez l&apos;adresse, ou scannez à nouveau le QR code au comptoir.
      </EmptyState>
    );
  }
  if (loadError) {
    return (
      <EmptyState
        icon={<ExclamationTriangleIcon />}
        tone="danger"
        title="Page indisponible"
        action={
          <Button
            size="lg"
            className="rounded-full px-7"
            onClick={() => {
              setLoadError(null);
              setAttempt((n) => n + 1);
            }}
          >
            Réessayer
          </Button>
        }
      >
        {loadError.message}
      </EmptyState>
    );
  }
  if (!merchant) {
    return (
      <div className="flex flex-col items-center gap-4 pt-2" role="status" aria-label="Chargement">
        <Skeleton className="h-9 w-48" />
        <Skeleton className="h-5 w-64" />
        <Skeleton className="mt-2 h-80 w-full rounded-[28px]" />
      </div>
    );
  }

  const { program } = merchant;
  const unit = program.type === "stamps" ? "tampon" : "point";
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col items-center gap-2 pt-2 text-center">
        <h1 className="text-3xl font-bold">{merchant.name}</h1>
        <p className="text-muted">Votre carte de fidélité dans votre téléphone, sans application.</p>
        {program.welcomeStamps > 0 && (
          <span className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1 text-sm font-semibold text-brand">
            <GiftIcon className="size-4" />
            {program.welcomeStamps} {unit}
            {program.welcomeStamps > 1 ? "s offerts" : " offert"} à l&apos;inscription
          </span>
        )}
        {program.bonuses.map((bonus) => (
          <span key={bonus} className="inline-flex items-center gap-1.5 rounded-full bg-fill px-3 py-1 text-sm font-medium">
            <SparklesIcon className="size-4 text-brand" />
            {bonus}
          </span>
        ))}
      </header>

      <LoyaltyCard
        merchantName={merchant.name}
        logoUrl={merchant.logoUrl}
        bannerUrl={program.bannerUrl}
        backdropUrl={program.backdropUrl}
        design={program.design}
        state={{ type: program.type, balance: Math.min(program.welcomeStamps, program.goal), goal: program.goal }}
        rewardLabel={program.rewardLabel}
      />

      {/* Chaque étape apparaît en douceur, au même endroit (pas de saut de page). */}
      <div key={step.name} className="animate-fade-up">
        {step.name === "form" && (
          <EnrollForm slug={slug} onCreated={openCard} onKnownPhone={(phone) => setStep({ name: "code", phone, known: true })} onRecover={() => setStep({ name: "recover" })} />
        )}
        {step.name === "recover" && <RecoverForm slug={slug} onSent={(phone) => setStep({ name: "code", phone, known: false })} onBack={() => setStep({ name: "form" })} />}
        {step.name === "code" && <CodeForm slug={slug} phone={step.phone} known={step.known} onVerified={openCard} onBack={() => setStep({ name: "form" })} />}
      </div>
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
  const [touched, setTouched] = useState({ firstName: false, phone: false });
  const [consent, setConsent] = useState(false); // jamais coché par défaut (RGPD)
  const [birthday, setBirthday] = useState({ day: "", month: "" }); // facultatif, sans l'année
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [loading, setLoading] = useState(false);
  const needsTurnstile = Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY);

  // Erreurs affichées dès que le champ est quitté, pas seulement à l'envoi.
  const firstNameIssue = error?.fieldMessage("firstName") ?? (touched.firstName ? firstNameError(firstName) : null);
  const phoneIssue = error?.fieldMessage("phone") ?? (touched.phone ? phoneError(phone) : null);
  const birthdayIssue = birthdayError(birthday);
  const ready = !firstNameError(firstName) && !phoneError(phone) && !birthdayIssue && (!needsTurnstile || Boolean(turnstileToken));

  async function submit(event: FormEvent) {
    event.preventDefault();
    setTouched({ firstName: true, phone: true });
    if (!ready) return;
    setLoading(true);
    setError(null);
    try {
      const result = await api<{ status: "created"; cardId: string } | { status: "otp_required" }>("/api/v1/public/enroll", {
        method: "POST",
        body: {
          slug,
          firstName,
          phone,
          consentMarketing: consent,
          ...(birthday.day && birthday.month ? { birthday: { day: Number(birthday.day), month: Number(birthday.month) } } : {}),
          turnstileToken: turnstileToken ?? undefined,
        },
      });
      if (result.status === "created") onCreated(result.cardId);
      else onKnownPhone(phone);
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught : new ApiClientError(0, "UNKNOWN", errorText(caught)));
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <Card>
        <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
          <h2 className="text-xl font-semibold">Créer ma carte</h2>
          <Field label="Prénom" error={firstNameIssue}>
            <Input
              value={firstName}
              onChange={(e) => {
                setFirstName(e.target.value);
                setError(null);
              }}
              onBlur={() => setTouched((t) => ({ ...t, firstName: true }))}
              invalid={Boolean(firstNameIssue)}
              autoComplete="given-name"
              maxLength={50}
            />
          </Field>
          <Field label="Téléphone" hint="Pour retrouver votre carte si vous changez de téléphone." error={phoneIssue}>
            <Input
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                setError(null);
              }}
              onBlur={() => setTouched((t) => ({ ...t, phone: true }))}
              invalid={Boolean(phoneIssue)}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="06 12 34 56 78"
            />
          </Field>
          <Field label="Anniversaire (facultatif)" hint="Pour une attention le jour J. L'année n'est pas demandée." error={birthdayIssue}>
            <div className="grid grid-cols-[6rem_1fr] gap-2">
              <Select aria-label="Jour" value={birthday.day} onChange={(e) => setBirthday((b) => ({ ...b, day: e.target.value }))} autoComplete="bday-day">
                <option value="">Jour</option>
                {Array.from({ length: 31 }, (_, i) => (
                  <option key={i + 1} value={i + 1}>
                    {i + 1}
                  </option>
                ))}
              </Select>
              <Select aria-label="Mois" value={birthday.month} onChange={(e) => setBirthday((b) => ({ ...b, month: e.target.value }))} autoComplete="bday-month">
                <option value="">Mois</option>
                {MONTHS.map((name, i) => (
                  <option key={name} value={i + 1}>
                    {name}
                  </option>
                ))}
              </Select>
            </div>
          </Field>
          <label className="flex items-start gap-3 text-sm text-muted">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-brand" />
            <span>J&apos;accepte de recevoir les offres de ce commerce sur ma carte (facultatif, désactivable à tout moment).</span>
          </label>
          <Turnstile onToken={setTurnstileToken} />
          {error && !error.details.fields?.some((f) => f.path === "firstName" || f.path === "phone") && <Alert>{errorText(error)}</Alert>}
          <Button type="submit" size="lg" loading={loading} disabled={!ready}>
            Obtenir ma carte
          </Button>
          <p className="text-center text-xs text-muted">
            Données utilisées uniquement par ce commerce pour votre carte.{" "}
            <Link href="/confidentialite" className="underline underline-offset-2">
              Confidentialité
            </Link>
          </p>
        </form>
      </Card>
      <Button variant="ghost" onClick={onRecover} className="self-center">
        J&apos;ai déjà une carte
      </Button>
    </div>
  );
}

const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const MONTH_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

// Les deux ou aucun ; un jour qui existe dans le mois (29 février accepté).
function birthdayError(birthday: { day: string; month: string }): string | null {
  if (!birthday.day && !birthday.month) return null;
  if (!birthday.day || !birthday.month) return "Choisissez le jour et le mois, ou laissez vide";
  return Number(birthday.day) > (MONTH_DAYS[Number(birthday.month) - 1] ?? 31) ? "Ce jour n'existe pas dans ce mois" : null;
}

function RecoverForm({ slug, onSent, onBack }: { slug: string; onSent: (phone: string) => void; onBack: () => void }) {
  const [phone, setPhone] = useState("");
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [loading, setLoading] = useState(false);
  const phoneIssue = error?.fieldMessage("phone") ?? (touched ? phoneError(phone) : null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setTouched(true);
    if (phoneError(phone)) return;
    setLoading(true);
    setError(null);
    try {
      await api("/api/v1/public/otp/send", { method: "POST", body: { slug, phone } });
      onSent(phone);
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught : new ApiClientError(0, "UNKNOWN", errorText(caught)));
      setLoading(false);
    }
  }

  return (
    <Card>
      <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
        <h2 className="text-xl font-semibold">Retrouver ma carte</h2>
        <Field label="Téléphone utilisé à l'inscription" error={phoneIssue}>
          <Input
            value={phone}
            onChange={(e) => {
              setPhone(e.target.value);
              setError(null);
            }}
            onBlur={() => setTouched(true)}
            invalid={Boolean(phoneIssue)}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="06 12 34 56 78"
            autoFocus
          />
        </Field>
        {error && !error.fieldMessage("phone") && <Alert>{errorText(error)}</Alert>}
        <Button type="submit" size="lg" loading={loading} disabled={Boolean(phoneError(phone))}>
          Recevoir un code par SMS
        </Button>
        <Button variant="ghost" onClick={onBack}>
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
    setInfo(null);
    try {
      await api("/api/v1/public/otp/send", { method: "POST", body: { slug, phone } });
      setInfo("Un nouveau code vient d'être envoyé.");
    } catch (caught) {
      setError(errorText(caught));
    }
  }

  return (
    <Card>
      <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
        <div>
          <h2 className="text-xl font-semibold">Code reçu par SMS</h2>
          <p className="mt-1 text-sm text-muted">
            {known
              ? "Ce numéro a déjà une carte chez ce commerce : un code à 6 chiffres vient de lui être envoyé."
              : "Si ce numéro est enregistré, un code à 6 chiffres vient de lui être envoyé."}{" "}
            Il est valable 10 minutes.
          </p>
        </div>
        <Field label="Code à 6 chiffres">
          <Input
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            inputMode="numeric"
            autoComplete="one-time-code"
            className="h-14 text-center font-mono text-2xl tracking-[0.5em]"
            maxLength={6}
            autoFocus
          />
        </Field>
        {error && <Alert>{error}</Alert>}
        {info && <Alert tone="success">{info}</Alert>}
        <Button type="submit" size="lg" loading={loading} disabled={code.length !== 6}>
          Valider
        </Button>
        <div className="flex justify-between">
          <Button variant="ghost" onClick={onBack}>
            Retour
          </Button>
          <Button variant="ghost" onClick={resend}>
            Renvoyer le code
          </Button>
        </div>
      </form>
    </Card>
  );
}
