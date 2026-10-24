"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Alert, Button, Card, Field, Input } from "@/components/ui";
import { api, ApiClientError, errorText } from "@/lib/client/api";
import { rangeError } from "@/lib/client/validation";
import { useT } from "@/lib/i18n/client";

// Première connexion : le patron crée son commerce (boutique et programme par défaut créés avec).
export function CreateAccount({ onCreated }: { onCreated: () => void }) {
  const t = useT("dashboard");
  const common = useT("common");
  const [merchantName, setMerchantName] = useState("");
  const [slug, setSlug] = useState("");
  const [address, setAddress] = useState("");
  const [rewardLabel, setRewardLabel] = useState("");
  const [goal, setGoal] = useState("10");
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [loading, setLoading] = useState(false);

  // Contrôles pendant la saisie (le serveur reste seul juge).
  const nameIssue = merchantName.trim().length < 2 ? t("create.nameMin") : null;
  const slugIssue = slug && !/^[a-z0-9-]{2,48}$/.test(slug) ? t("create.slugChars") : null;
  const goalIssue = rangeError(Number(goal), 2, 50, common);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setTouched(true);
    if (nameIssue || slugIssue || goalIssue || !acceptTerms) return;
    setLoading(true);
    setError(null);
    try {
      await api("/api/v1/dashboard/account", {
        method: "POST",
        body: {
          merchantName,
          slug: slug.trim() || undefined,
          address: address.trim() || undefined,
          rewardLabel: rewardLabel.trim() || undefined,
          goal: Number(goal),
          acceptTerms,
        },
      });
      onCreated();
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught : new ApiClientError(0, "UNKNOWN", errorText(caught)));
      setLoading(false);
    }
  }

  const fieldPaths = ["merchantName", "slug", "address", "rewardLabel", "goal", "acceptTerms"];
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
  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center gap-6 px-4 py-10">
      <div className="text-center">
        <p className="text-sm font-semibold tracking-wide text-brand uppercase">{t("create.welcome")}</p>
        <h1 className="mt-2 text-3xl font-bold">{t("create.title")}</h1>
        <p className="mt-2 text-muted">{t("create.subtitle")}</p>
      </div>
      <Card>
        <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
          <Field label={t("create.merchantName")} error={error?.fieldMessage("merchantName") ?? (touched ? nameIssue : null)}>
            <Input
              value={merchantName}
              onChange={(e) => setMerchantName(e.target.value)}
              onBlur={() => merchantName && setTouched(true)}
              invalid={touched && Boolean(nameIssue)}
              maxLength={80}
              placeholder={t("create.merchantNamePlaceholder")}
              autoFocus
            />
          </Field>
          <Field
            label={t("create.slug")}
            hint={t("create.slugHint", { url: `${host}/${slug.trim() || t("create.slugExample")}` })}
            error={error?.fieldMessage("slug") ?? slugIssue}
          >
            <Input
              value={slug}
              onChange={(e) => setSlug(e.target.value.toLowerCase())}
              invalid={Boolean(slugIssue)}
              maxLength={48}
              placeholder={t("create.slugPlaceholder")}
              autoCapitalize="none"
              spellCheck={false}
            />
          </Field>
          <Field label={t("create.address")} hint={t("create.optional")} error={error?.fieldMessage("address")}>
            <Input value={address} onChange={(e) => setAddress(e.target.value)} maxLength={200} autoComplete="street-address" />
          </Field>
          <div className="grid grid-cols-[1fr_7rem] gap-3">
            <Field label={t("create.reward")} error={error?.fieldMessage("rewardLabel")}>
              <Input value={rewardLabel} onChange={(e) => setRewardLabel(e.target.value)} maxLength={60} placeholder={t("create.rewardPlaceholder")} />
            </Field>
            <Field label={t("create.stamps")} error={error?.fieldMessage("goal") ?? (goal ? goalIssue : null)}>
              <Input value={goal} onChange={(e) => setGoal(e.target.value.replace(/\D/g, ""))} invalid={Boolean(goal && goalIssue)} inputMode="numeric" maxLength={2} className="tabular-nums" />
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
          <Button type="submit" size="lg" loading={loading} disabled={Boolean(nameIssue || slugIssue || goalIssue || !acceptTerms)}>
            {t("create.submit")}
          </Button>
        </form>
      </Card>
    </main>
  );
}
