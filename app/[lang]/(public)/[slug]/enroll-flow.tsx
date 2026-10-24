"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ExclamationTriangleIcon, GiftIcon, PeopleIcon, SignpostIcon, SparklesIcon } from "@/components/icons";
import { LanguageSwitcher } from "@/components/language-switcher";
import { LoyaltyCard } from "@/components/loyalty-card";
import { Turnstile, useHumanCheck } from "@/components/turnstile";
import { Alert, Button, buttonClass, Card, EmptyState, Field, Input, Select, Skeleton } from "@/components/ui";
import { api, ApiClientError, errorText } from "@/lib/client/api";
import type { PublicMerchant } from "@/lib/client/card";
import { emailError, firstNameError, phoneError } from "@/lib/client/validation";
import { useT } from "@/lib/i18n/client";
import { INTL_LOCALES, type Locale } from "@/lib/i18n/config";
import type { Translator } from "@/lib/i18n/translator";

type Step = { name: "form" } | { name: "recover" } | { name: "code"; phone: string; known: boolean };

// `onCard` : ce qui suit la carte créée ou retrouvée (par défaut, ouvrir la carte). Le présentoir
// NFC s'en sert pour envoyer la demande de tampon dans la foulée.
export function EnrollFlow({ slug, onCard }: { slug: string; onCard?: (cardId: string) => void }) {
  const t = useT("public");
  const common = useT("common");
  const router = useRouter();
  // Lien de parrainage d'un client (/{slug}?ref=…) : transmis à l'inscription.
  const referralCode = useSearchParams().get("ref")?.slice(0, 16) || undefined;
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

  const openCard = useCallback((cardId: string) => (onCard ? onCard(cardId) : router.push(`/c/${cardId}`)), [router, onCard]);

  if (loadError?.unknown) {
    return (
      <EmptyState
        icon={<SignpostIcon />}
        title={t("enroll.unknownTitle")}
        action={
          <Link href="/" className={`${buttonClass("secondary", "lg")} rounded-full px-7`}>
            {common("notFound.home")}
          </Link>
        }
      >
        {t("enroll.unknownBody")}
      </EmptyState>
    );
  }
  if (loadError) {
    return (
      <EmptyState
        icon={<ExclamationTriangleIcon />}
        tone="danger"
        title={t("enroll.unavailableTitle")}
        action={
          <Button
            size="lg"
            className="rounded-full px-7"
            onClick={() => {
              setLoadError(null);
              setAttempt((n) => n + 1);
            }}
          >
            {common("error.retry")}
          </Button>
        }
      >
        {loadError.message}
      </EmptyState>
    );
  }
  if (!merchant) {
    return (
      <div className="flex flex-col items-center gap-4 pt-2" role="status" aria-label={t("enroll.loading")}>
        <Skeleton className="h-9 w-48" />
        <Skeleton className="h-5 w-64" />
        <Skeleton className="mt-2 h-80 w-full rounded-[28px]" />
      </div>
    );
  }

  const { program } = merchant;
  const unit = common(program.type === "stamps" ? "card.units.stamps" : "card.units.points", { count: program.welcomeStamps });
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col items-center gap-2 pt-2 text-center">
        <h1 className="text-3xl font-bold">{merchant.name}</h1>
        <p className="text-muted">{t("enroll.tagline")}</p>
        {program.welcomeStamps > 0 && (
          <span className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1 text-sm font-semibold text-brand">
            <GiftIcon className="size-4" />
            {t("enroll.welcomeGift", { count: program.welcomeStamps, unit })}
          </span>
        )}
        {referralCode && program.referralBonus > 0 && (
          <span className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1 text-sm font-semibold text-brand">
            <PeopleIcon className="size-4" />
            {t("enroll.invited", {
              count: program.referralBonus,
              unit: common(program.type === "stamps" ? "card.units.stamps" : "card.units.points", { count: program.referralBonus }),
            })}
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
          <EnrollForm slug={slug} referralCode={referralCode} onCreated={openCard} onKnownPhone={(phone) => setStep({ name: "code", phone, known: true })} onRecover={() => setStep({ name: "recover" })} />
        )}
        {step.name === "recover" && <RecoverForm slug={slug} onSent={(phone) => setStep({ name: "code", phone, known: false })} onBack={() => setStep({ name: "form" })} />}
        {step.name === "code" && <CodeForm slug={slug} phone={step.phone} known={step.known} onVerified={openCard} onBack={() => setStep({ name: "form" })} />}
      </div>

      <LanguageSwitcher className="self-center" />
    </div>
  );
}

function EnrollForm({
  slug,
  referralCode,
  onCreated,
  onKnownPhone,
  onRecover,
}: {
  slug: string;
  referralCode: string | undefined;
  onCreated: (cardId: string) => void;
  onKnownPhone: (phone: string) => void;
  onRecover: () => void;
}) {
  const t = useT("public");
  const common = useT("common");
  const [firstName, setFirstName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState(""); // facultatif
  const [touched, setTouched] = useState({ firstName: false, phone: false, email: false });
  const [consent, setConsent] = useState(false); // jamais coché par défaut (RGPD)
  const [birthday, setBirthday] = useState({ day: "", month: "" }); // facultatif, sans l'année
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [loading, setLoading] = useState(false);
  const needsTurnstile = Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY);

  // Erreurs affichées dès que le champ est quitté, pas seulement à l'envoi.
  const firstNameIssue = error?.fieldMessage("firstName") ?? (touched.firstName ? firstNameError(firstName, common) : null);
  const phoneIssue = error?.fieldMessage("phone") ?? (touched.phone ? phoneError(phone, common) : null);
  const optionalEmailError = (value: string) => (value.trim() ? emailError(value, common) : null);
  const emailIssue = error?.fieldMessage("email") ?? (touched.email ? optionalEmailError(email) : null);
  const birthdayIssue = error?.fieldMessage("birthday.day") ?? birthdayError(birthday, t);
  const ready =
    !firstNameError(firstName, common) &&
    !phoneError(phone, common) &&
    !optionalEmailError(email) &&
    !birthdayError(birthday, t) &&
    (!needsTurnstile || Boolean(turnstileToken));

  async function submit(event: FormEvent) {
    event.preventDefault();
    setTouched({ firstName: true, phone: true, email: true });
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
          ...(email.trim() ? { email: email.trim() } : {}),
          ...(referralCode ? { referralCode } : {}),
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
          <h2 className="text-xl font-semibold">{t("enroll.createTitle")}</h2>
          <Field label={t("enroll.firstName")} error={firstNameIssue}>
            <Input
              value={firstName}
              onChange={(e) => {
                setFirstName(e.target.value);
                setError(null);
              }}
              onBlur={() => setTouched((prev) => ({ ...prev, firstName: true }))}
              invalid={Boolean(firstNameIssue)}
              autoComplete="given-name"
              maxLength={50}
            />
          </Field>
          <Field label={t("enroll.phone")} hint={t("enroll.phoneHint")} error={phoneIssue}>
            <Input
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                setError(null);
              }}
              onBlur={() => setTouched((prev) => ({ ...prev, phone: true }))}
              invalid={Boolean(phoneIssue)}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="06 12 34 56 78"
            />
          </Field>
          <Field label={t("enroll.email")} hint={t("enroll.emailHint")} error={emailIssue}>
            <Input
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setError(null);
              }}
              onBlur={() => setTouched((prev) => ({ ...prev, email: true }))}
              invalid={Boolean(emailIssue)}
              type="email"
              inputMode="email"
              autoComplete="email"
              maxLength={254}
            />
          </Field>
          <Field label={t("enroll.birthday")} hint={t("enroll.birthdayHint")} error={birthdayIssue}>
            <div className="grid grid-cols-[6rem_1fr] gap-2">
              <Select aria-label={t("enroll.day")} value={birthday.day} onChange={(e) => setBirthday((b) => ({ ...b, day: e.target.value }))} autoComplete="bday-day">
                <option value="">{t("enroll.day")}</option>
                {Array.from({ length: 31 }, (_, i) => (
                  <option key={i + 1} value={i + 1}>
                    {i + 1}
                  </option>
                ))}
              </Select>
              <Select aria-label={t("enroll.month")} value={birthday.month} onChange={(e) => setBirthday((b) => ({ ...b, month: e.target.value }))} autoComplete="bday-month">
                <option value="">{t("enroll.month")}</option>
                {monthNames(t.locale).map((name, i) => (
                  <option key={name} value={i + 1}>
                    {name}
                  </option>
                ))}
              </Select>
            </div>
          </Field>
          <label className="flex items-start gap-3 text-sm text-muted">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-brand" />
            <span>{t("enroll.consent")}</span>
          </label>
          <Turnstile onToken={setTurnstileToken} />
          {error && !error.details.fields?.some((f) => f.path === "firstName" || f.path === "phone" || f.path === "email") && <Alert>{errorText(error)}</Alert>}
          <Button type="submit" size="lg" loading={loading} disabled={!ready}>
            {t("enroll.submit")}
          </Button>
          <p className="text-center text-xs text-muted">
            {t("enroll.dataNotice")}{" "}
            <Link href="/confidentialite" className="underline underline-offset-2">
              {t("enroll.privacy")}
            </Link>
          </p>
        </form>
      </Card>
      <Button variant="ghost" onClick={onRecover} className="self-center">
        {t("enroll.haveCard")}
      </Button>
    </div>
  );
}

const MONTH_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

// Noms des mois dans la langue de la page (« janvier », « January », « Januar »…).
function monthNames(locale: Locale): string[] {
  const format = new Intl.DateTimeFormat(INTL_LOCALES[locale], { month: "long", timeZone: "UTC" });
  return MONTH_DAYS.map((_, i) => format.format(new Date(Date.UTC(2000, i, 1))));
}

// Les deux ou aucun ; un jour qui existe dans le mois (29 février accepté).
function birthdayError(birthday: { day: string; month: string }, t: Translator<"public">): string | null {
  if (!birthday.day && !birthday.month) return null;
  if (!birthday.day || !birthday.month) return t("enroll.birthdayBoth");
  return Number(birthday.day) > (MONTH_DAYS[Number(birthday.month) - 1] ?? 31) ? t("enroll.birthdayInvalid") : null;
}

function RecoverForm({ slug, onSent, onBack }: { slug: string; onSent: (phone: string) => void; onBack: () => void }) {
  const t = useT("public");
  const common = useT("common");
  const [phone, setPhone] = useState("");
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [loading, setLoading] = useState(false);
  const human = useHumanCheck();
  const phoneIssue = error?.fieldMessage("phone") ?? (touched ? phoneError(phone, common) : null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setTouched(true);
    if (phoneError(phone, common)) return;
    setLoading(true);
    setError(null);
    try {
      await api("/api/v1/public/otp/send", { method: "POST", body: { slug, phone, turnstileToken: human.token ?? undefined } });
      onSent(phone);
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught : new ApiClientError(0, "UNKNOWN", errorText(caught)));
      human.renew();
      setLoading(false);
    }
  }

  return (
    <Card>
      <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
        <h2 className="text-xl font-semibold">{t("enroll.recoverTitle")}</h2>
        <Field label={t("enroll.recoverPhone")} error={phoneIssue}>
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
        {human.widget}
        <Button type="submit" size="lg" loading={loading} disabled={Boolean(phoneError(phone, common)) || !human.ready}>
          {t("enroll.sendCode")}
        </Button>
        <Button variant="ghost" onClick={onBack}>
          {t("enroll.back")}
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
  const t = useT("public");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const human = useHumanCheck();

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

  // « sms » : le client n'a pas accès à sa boîte mail (sinon le code part par e-mail s'il en a un).
  async function resend(channel: "auto" | "sms") {
    setError(null);
    setInfo(null);
    try {
      await api("/api/v1/public/otp/send", { method: "POST", body: { slug, phone, channel, turnstileToken: human.token ?? undefined } });
      setInfo(t(channel === "sms" ? "enroll.resentSms" : "enroll.resent"));
    } catch (caught) {
      setError(errorText(caught));
    }
    human.renew(); // un jeton ne sert qu'une fois : nouveau défi pour un prochain envoi
  }

  return (
    <Card>
      <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
        <div>
          <h2 className="text-xl font-semibold">{t("enroll.codeTitle")}</h2>
          <p className="mt-1 text-sm text-muted">
            {known ? t("enroll.codeKnown") : t("enroll.codeMaybe")} {t("enroll.codeValidity")}
          </p>
        </div>
        <Field label={t("enroll.codeLabel")}>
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
          {t("enroll.verify")}
        </Button>
        {human.widget}
        <div className="flex justify-between">
          <Button variant="ghost" onClick={onBack}>
            {t("enroll.back")}
          </Button>
          <Button variant="ghost" onClick={() => void resend("auto")} disabled={!human.ready}>
            {t("enroll.resend")}
          </Button>
        </div>
        <button
          type="button"
          onClick={() => void resend("sms")}
          disabled={!human.ready}
          className="self-center py-1 text-sm text-muted underline underline-offset-2 disabled:opacity-50"
        >
          {t("enroll.resendSms")}
        </button>
      </form>
    </Card>
  );
}
