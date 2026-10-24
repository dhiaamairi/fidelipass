"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { CheckCircleIcon, ExclamationCircleIcon } from "@/components/icons";
import { LoyaltyCard } from "@/components/loyalty-card";
import { Alert, Button, Card, Field, Input, PRESSABLE, Spinner } from "@/components/ui";
import { api, ApiClientError, errorText } from "@/lib/client/api";
import { rangeError } from "@/lib/client/validation";
import { DEFAULT_DESIGN } from "@/lib/card-design/schema";
import { BUSINESS_KINDS, businessKind, kindDesign, type BusinessKind } from "@/lib/dashboard/business-kinds";
import type { SlugCheck } from "@/lib/dashboard/account";
import { useT } from "@/lib/i18n/client";
import { SLUG_PATTERN, slugify } from "@/lib/slug";

// Adresse de la page vérifiée pendant la saisie, après une courte pause (le serveur revérifie à la
// création). Résultat gardé avec l'adresse vérifiée : une réponse ancienne ne s'affiche jamais.
function useSlugCheck(slug: string): { checking: boolean; result: SlugCheck | null } {
  const [checked, setChecked] = useState<{ slug: string; result: SlugCheck | null } | null>(null);
  const valid = SLUG_PATTERN.test(slug);
  useEffect(() => {
    if (!valid) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      api<SlugCheck>(`/api/v1/dashboard/account/slug?value=${encodeURIComponent(slug)}`)
        .then((result) => !cancelled && setChecked({ slug, result }))
        .catch(() => !cancelled && setChecked({ slug, result: null }));
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [slug, valid]);
  return { checking: valid && checked?.slug !== slug, result: checked?.slug === slug ? checked.result : null };
}

// Première connexion : le patron crée son commerce (boutique et programme par défaut créés avec).
// Le type de commerce pré-remplit la récompense et les tampons, et donne son modèle à la carte.
export function CreateAccount({ onCreated }: { onCreated: () => void }) {
  const t = useT("dashboard");
  const common = useT("common");
  const [kind, setKind] = useState<BusinessKind | null>(null);
  const [merchantName, setMerchantName] = useState("");
  const [editSlug, setEditSlug] = useState(false);
  const [slug, setSlug] = useState("");
  const [address, setAddress] = useState("");
  const [rewardLabel, setRewardLabel] = useState("");
  const [rewardEdited, setRewardEdited] = useState(false);
  const [goal, setGoal] = useState("10");
  const [goalEdited, setGoalEdited] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [loading, setLoading] = useState(false);

  // Adresse automatique tirée du nom, tant que le patron ne la change pas lui-même.
  const wantedSlug = editSlug ? slug.trim() : slugify(merchantName);
  const slugCheck = useSlugCheck(wantedSlug);

  // Contrôles pendant la saisie (le serveur reste seul juge).
  const nameIssue = merchantName.trim().length < 2 ? t("create.nameMin") : null;
  const slugIssue = editSlug && slug && !SLUG_PATTERN.test(slug) ? t("create.slugChars") : null;
  const goalIssue = rangeError(Number(goal), 2, 50, common);
  // Adresse choisie à la main et déjà prise : inutile d'envoyer (l'adresse automatique, elle, reçoit un suffixe).
  const slugBlocked = editSlug && slugCheck.result?.available === false;

  function chooseKind(id: BusinessKind) {
    setKind(id);
    if (!rewardEdited) setRewardLabel(t.dynamic(`create.kinds.${id}.reward`) ?? "");
    if (!goalEdited) setGoal(String(businessKind(id).goal));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setTouched(true);
    if (nameIssue || slugIssue || slugBlocked || goalIssue || !acceptTerms) return;
    setLoading(true);
    setError(null);
    try {
      await api("/api/v1/dashboard/account", {
        method: "POST",
        body: {
          merchantName,
          // Adresse automatique : le serveur la recalcule à partir du nom (même suffixe si elle est prise).
          slug: editSlug ? slug.trim() || undefined : undefined,
          address: address.trim() || undefined,
          rewardLabel: rewardLabel.trim() || undefined,
          goal: Number(goal),
          kind: kind ?? undefined,
          acceptTerms,
        },
      });
      onCreated();
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught : new ApiClientError(0, "UNKNOWN", errorText(caught)));
      setLoading(false);
    }
  }

  const fieldPaths = ["merchantName", "slug", "address", "rewardLabel", "goal", "kind", "acceptTerms"];
  // Lien vers un document légal, ouvert dans un nouvel onglet pour ne pas perdre la saisie.
  const legalLink = (href: string) =>
    function LegalLink(text: string) {
      return (
        <Link href={href} target="_blank" className="font-medium text-brand underline underline-offset-2">
          {text}
        </Link>
      );
    };
  const generalError = error && !error.details.fields?.some((f) => fieldPaths.includes(f.path));
  const host = typeof window === "undefined" ? "" : window.location.host;
  const previewGoal = Math.min(50, Math.max(2, Number(goal) || 10));
  const preview = (
    <div className="flex flex-col gap-3">
      <p className="text-sm font-medium text-ink">{t("create.preview")}</p>
      <div className="pointer-events-none select-none" aria-hidden>
        <LoyaltyCard
          merchantName={merchantName.trim() || t("create.merchantNamePlaceholder")}
          design={kindDesign(kind ?? undefined) ?? DEFAULT_DESIGN}
          logoUrl={null}
          bannerUrl={null}
          state={{ type: "stamps", balance: 1, goal: previewGoal }}
          rewardLabel={rewardLabel.trim() || t("defaults.rewardLabel")}
        />
      </div>
      <p className="text-xs text-muted">{t("create.previewNote")}</p>
    </div>
  );

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center gap-6 px-4 py-10">
      <div className="text-center">
        <p className="text-sm font-semibold tracking-wide text-brand uppercase">{t("create.welcome")}</p>
        <p className="mt-3 text-xs font-medium text-muted">{t("signup.step", { current: 2, total: 2 })}</p>
        <h1 className="mt-2 text-3xl font-bold">{t("create.title")}</h1>
        <p className="mt-2 text-muted">{t("create.subtitle")}</p>
      </div>
      <div className="grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_20rem]">
        <Card>
          <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
            <div className="flex flex-col gap-2">
              <p id="kind-label" className="text-sm font-medium text-ink">
                {t("create.kind")}
              </p>
              <div role="radiogroup" aria-labelledby="kind-label" className="flex flex-wrap gap-2">
                {BUSINESS_KINDS.map(({ id }) => {
                  const selected = kind === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => chooseKind(id)}
                      className={`h-10 rounded-full px-4 text-sm font-medium ring-1 ${PRESSABLE} ${
                        selected ? "bg-brand text-on-brand ring-brand" : "bg-surface text-ink ring-line hover:bg-fill"
                      }`}
                    >
                      {t(`create.kinds.${id}.label`)}
                    </button>
                  );
                })}
              </div>
              <p className="text-sm text-muted">{t("create.kindHint")}</p>
            </div>
            <div className="md:hidden">{preview}</div>
            <Field label={t("create.merchantName")} error={error?.fieldMessage("merchantName") ?? (touched ? nameIssue : null)}>
              <Input
                value={merchantName}
                onChange={(e) => setMerchantName(e.target.value)}
                onBlur={() => merchantName && setTouched(true)}
                invalid={touched && Boolean(nameIssue)}
                maxLength={80}
                placeholder={t("create.merchantNamePlaceholder")}
                autoComplete="organization"
              />
            </Field>
            <SlugRow
              host={host}
              editing={editSlug}
              slug={slug}
              wanted={wantedSlug}
              check={slugCheck}
              issue={error?.fieldMessage("slug") ?? slugIssue}
              onEdit={() => {
                setEditSlug(true);
                setSlug(wantedSlug);
              }}
              onChange={(value) => setSlug(value.toLowerCase())}
            />
            <Field label={t("create.address")} hint={t("create.optional")} error={error?.fieldMessage("address")}>
              <Input value={address} onChange={(e) => setAddress(e.target.value)} maxLength={200} autoComplete="street-address" />
            </Field>
            <div className="grid grid-cols-[1fr_7rem] gap-3">
              <Field label={t("create.reward")} error={error?.fieldMessage("rewardLabel")}>
                <Input
                  value={rewardLabel}
                  onChange={(e) => {
                    setRewardLabel(e.target.value);
                    setRewardEdited(true);
                  }}
                  maxLength={60}
                  placeholder={t("create.rewardPlaceholder")}
                />
              </Field>
              <Field label={t("create.stamps")} error={error?.fieldMessage("goal") ?? (goal ? goalIssue : null)}>
                <Input
                  value={goal}
                  onChange={(e) => {
                    setGoal(e.target.value.replace(/\D/g, ""));
                    setGoalEdited(true);
                  }}
                  invalid={Boolean(goal && goalIssue)}
                  inputMode="numeric"
                  maxLength={2}
                  className="tabular-nums"
                />
              </Field>
            </div>
            <label className="flex items-start gap-3 text-sm leading-relaxed text-muted">
              <input
                type="checkbox"
                checked={acceptTerms}
                onChange={(e) => setAcceptTerms(e.target.checked)}
                className="mt-0.5 size-5 shrink-0 accent-brand"
              />
              <span>{t.rich("create.acceptTerms", { terms: legalLink("/conditions"), dpa: legalLink("/sous-traitance") })}</span>
            </label>
            {error?.fieldMessage("acceptTerms") && <Alert>{error.fieldMessage("acceptTerms")}</Alert>}
            {generalError && <Alert>{errorText(error)}</Alert>}
            <Button type="submit" size="lg" loading={loading} disabled={Boolean(nameIssue || slugIssue || slugBlocked || goalIssue || !acceptTerms)}>
              {t("create.submit")}
            </Button>
          </form>
        </Card>
        <aside className="hidden md:sticky md:top-8 md:block">{preview}</aside>
      </div>
    </main>
  );
}

// Adresse de la page : tirée du nom et vérifiée en direct ; « Modifier » pour en choisir une autre.
function SlugRow(props: {
  host: string;
  editing: boolean;
  slug: string;
  wanted: string;
  check: { checking: boolean; result: SlugCheck | null };
  issue: string | null | undefined;
  onEdit: () => void;
  onChange: (value: string) => void;
}) {
  const t = useT("dashboard");
  const { result, checking } = props.check;
  const suggestion = result && !result.available ? result.suggestion : null;
  const status = checking ? (
    <span className="inline-flex items-center gap-1.5 text-muted">
      <Spinner />
      {t("create.slugChecking")}
    </span>
  ) : result?.available ? (
    <span className="inline-flex items-center gap-1.5 text-success">
      <CheckCircleIcon className="size-4" />
      {t("create.slugAvailable")}
    </span>
  ) : null;

  if (!props.editing) {
    const shown = props.wanted || t("create.slugExample");
    return (
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-ink">{t("create.slug")}</span>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-fill px-4 py-3 text-sm">
          <span className="text-muted">{t("create.slugPreview")}</span>
          <span className={`font-medium break-all ${props.wanted ? "text-ink" : "text-muted"}`}>
            {props.host}/{suggestion ?? shown}
          </span>
          {!suggestion && status}
        </div>
        {suggestion && <span className="text-sm text-muted">{t("create.slugTakenAuto", { slug: suggestion })}</span>}
        {props.issue && <span className="text-sm text-danger">{props.issue}</span>}
        <button type="button" onClick={props.onEdit} className="self-start text-sm font-semibold text-brand underline-offset-2 hover:underline">
          {t("create.slugEdit")}
        </button>
      </div>
    );
  }

  const unavailable = result && !result.available && result.reason !== "invalid" ? t(result.reason === "reserved" ? "create.slugReserved" : "create.slugTaken") : null;
  return (
    <div className="flex flex-col gap-1.5">
      <Field label={t("create.slug")} error={props.issue}>
        <Input
          value={props.slug}
          onChange={(e) => props.onChange(e.target.value)}
          invalid={Boolean(props.issue || unavailable)}
          maxLength={48}
          placeholder={t("create.slugPlaceholder")}
          autoCapitalize="none"
          spellCheck={false}
          autoFocus
        />
      </Field>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <span className="break-all text-muted">
          {props.host}/{props.wanted || t("create.slugExample")}
        </span>
        {unavailable ? (
          <span className="inline-flex items-center gap-1.5 text-danger">
            <ExclamationCircleIcon className="size-4" />
            {unavailable}
          </span>
        ) : (
          status
        )}
        {suggestion && (
          <button type="button" onClick={() => props.onChange(suggestion)} className="font-semibold text-brand underline-offset-2 hover:underline">
            {t("create.useSuggestion", { slug: suggestion })}
          </button>
        )}
      </div>
    </div>
  );
}
