"use client";

import { useState, type FormEvent } from "react";
import { Alert, Button, Card, Field, Input } from "@/components/ui";
import { api, ApiClientError, errorText } from "@/lib/client/api";

// Première connexion : le patron crée son commerce (boutique et programme par défaut créés avec).
export function CreateAccount({ onCreated }: { onCreated: () => void }) {
  const [merchantName, setMerchantName] = useState("");
  const [slug, setSlug] = useState("");
  const [address, setAddress] = useState("");
  const [rewardLabel, setRewardLabel] = useState("");
  const [goal, setGoal] = useState("10");
  const [error, setError] = useState<ApiClientError | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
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
  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center gap-6 px-4 py-10">
      <div className="text-center">
        <p className="text-sm font-semibold uppercase tracking-wide text-brand">Bienvenue sur FidéliPass</p>
        <h1 className="mt-2 text-2xl font-bold">Créez votre carte de fidélité</h1>
        <p className="mt-2 text-muted">Deux minutes suffisent. Tout reste modifiable ensuite.</p>
      </div>
      <Card>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <Field label="Nom du commerce" error={error?.fieldMessage("merchantName")}>
            <Input value={merchantName} onChange={(e) => setMerchantName(e.target.value)} maxLength={80} placeholder="Barbier du Centre" required />
          </Field>
          <Field
            label="Adresse de votre page"
            hint={`Vos clients s'inscrivent sur ${typeof window === "undefined" ? "" : window.location.host}/${slug.trim() || "nom-du-commerce"}. Laissez vide pour la créer à partir du nom.`}
            error={error?.fieldMessage("slug")}
          >
            <Input value={slug} onChange={(e) => setSlug(e.target.value.toLowerCase())} maxLength={48} placeholder="barbier-du-centre" autoCapitalize="none" spellCheck={false} />
          </Field>
          <Field label="Adresse de la boutique" hint="Facultatif." error={error?.fieldMessage("address")}>
            <Input value={address} onChange={(e) => setAddress(e.target.value)} maxLength={200} autoComplete="street-address" />
          </Field>
          <div className="grid grid-cols-[1fr_7rem] gap-3">
            <Field label="Récompense" error={error?.fieldMessage("rewardLabel")}>
              <Input value={rewardLabel} onChange={(e) => setRewardLabel(e.target.value)} maxLength={60} placeholder="Une coupe offerte" />
            </Field>
            <Field label="Tampons" error={error?.fieldMessage("goal")}>
              <Input value={goal} onChange={(e) => setGoal(e.target.value.replace(/\D/g, ""))} inputMode="numeric" maxLength={2} />
            </Field>
          </div>
          {generalError && <Alert>{errorText(error)}</Alert>}
          <Button type="submit" size="lg" loading={loading} disabled={merchantName.trim().length < 2 || !(Number(goal) >= 2 && Number(goal) <= 50)}>
            Créer mon commerce
          </Button>
        </form>
      </Card>
    </main>
  );
}
