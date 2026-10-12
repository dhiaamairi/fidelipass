"use client";

import { useState, type FormEvent } from "react";
import { Alert, Button, Card, Field, Input } from "@/components/ui";
import { api, ApiClientError, errorText } from "@/lib/client/api";
import { rangeError } from "@/lib/client/validation";

// Première connexion : le patron crée son commerce (boutique et programme par défaut créés avec).
export function CreateAccount({ onCreated }: { onCreated: () => void }) {
  const [merchantName, setMerchantName] = useState("");
  const [slug, setSlug] = useState("");
  const [address, setAddress] = useState("");
  const [rewardLabel, setRewardLabel] = useState("");
  const [goal, setGoal] = useState("10");
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [loading, setLoading] = useState(false);

  // Contrôles pendant la saisie (le serveur reste seul juge).
  const nameIssue = merchantName.trim().length < 2 ? "2 caractères minimum" : null;
  const slugIssue = slug && !/^[a-z0-9-]{2,48}$/.test(slug) ? "Lettres minuscules, chiffres et tirets" : null;
  const goalIssue = rangeError(Number(goal), 2, 50);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setTouched(true);
    if (nameIssue || slugIssue || goalIssue) return;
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
        },
      });
      onCreated();
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught : new ApiClientError(0, "UNKNOWN", errorText(caught)));
      setLoading(false);
    }
  }

  const fieldPaths = ["merchantName", "slug", "address", "rewardLabel", "goal"];
  const generalError = error && !error.details.fields?.some((f) => fieldPaths.includes(f.path));
  const host = typeof window === "undefined" ? "" : window.location.host;
  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center gap-6 px-4 py-10">
      <div className="text-center">
        <p className="text-sm font-semibold tracking-wide text-brand uppercase">Bienvenue sur FidéliPass</p>
        <h1 className="mt-2 text-3xl font-bold">Créez votre carte de fidélité</h1>
        <p className="mt-2 text-muted">Deux minutes suffisent. Tout reste modifiable ensuite.</p>
      </div>
      <Card>
        <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
          <Field label="Nom du commerce" error={error?.fieldMessage("merchantName") ?? (touched ? nameIssue : null)}>
            <Input
              value={merchantName}
              onChange={(e) => setMerchantName(e.target.value)}
              onBlur={() => merchantName && setTouched(true)}
              invalid={touched && Boolean(nameIssue)}
              maxLength={80}
              placeholder="Barbier du Centre"
              autoFocus
            />
          </Field>
          <Field
            label="Adresse de votre page"
            hint={`Vos clients s'inscrivent sur ${host}/${slug.trim() || "nom-du-commerce"}. Laissez vide pour la créer à partir du nom.`}
            error={error?.fieldMessage("slug") ?? slugIssue}
          >
            <Input
              value={slug}
              onChange={(e) => setSlug(e.target.value.toLowerCase())}
              invalid={Boolean(slugIssue)}
              maxLength={48}
              placeholder="barbier-du-centre"
              autoCapitalize="none"
              spellCheck={false}
            />
          </Field>
          <Field label="Adresse de la boutique" hint="Facultatif." error={error?.fieldMessage("address")}>
            <Input value={address} onChange={(e) => setAddress(e.target.value)} maxLength={200} autoComplete="street-address" />
          </Field>
          <div className="grid grid-cols-[1fr_7rem] gap-3">
            <Field label="Récompense" error={error?.fieldMessage("rewardLabel")}>
              <Input value={rewardLabel} onChange={(e) => setRewardLabel(e.target.value)} maxLength={60} placeholder="Une coupe offerte" />
            </Field>
            <Field label="Tampons" error={error?.fieldMessage("goal") ?? (goal ? goalIssue : null)}>
              <Input value={goal} onChange={(e) => setGoal(e.target.value.replace(/\D/g, ""))} invalid={Boolean(goal && goalIssue)} inputMode="numeric" maxLength={2} className="tabular-nums" />
            </Field>
          </div>
          {generalError && <Alert>{errorText(error)}</Alert>}
          <Button type="submit" size="lg" loading={loading} disabled={Boolean(nameIssue || slugIssue || goalIssue)}>
            Créer mon commerce
          </Button>
        </form>
      </Card>
    </main>
  );
}
