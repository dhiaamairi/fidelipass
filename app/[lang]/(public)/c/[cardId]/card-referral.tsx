"use client";

import { useState } from "react";
import { CheckIcon, PeopleIcon } from "@/components/icons";
import { Button } from "@/components/ui";
import type { CustomerCard } from "@/lib/client/card";
import { useT } from "@/lib/i18n/client";

// « Parrainez un ami » : le lien d'inscription du commerce avec le code de la carte. Le parrain et
// l'ami reçoivent le bonus au premier passage de l'ami au comptoir.
export function CardReferral({ referral, merchantName, type }: { referral: NonNullable<CustomerCard["referral"]>; merchantName: string; type: "stamps" | "points" }) {
  const t = useT("public");
  const common = useT("common");
  const [copied, setCopied] = useState(false);
  const link = () => `${location.origin}/${referral.slug}?ref=${encodeURIComponent(referral.code)}`;
  const unit = common(type === "stamps" ? "card.units.stamps" : "card.units.points", { count: referral.bonus });

  async function share() {
    const url = link();
    const text = t("card.referral.shareText", { merchant: merchantName });
    try {
      if (navigator.share) {
        await navigator.share({ title: merchantName, text, url });
        return;
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return; // partage fermé
    }
    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      window.prompt(t("card.referral.copyPrompt"), url); // presse-papiers bloqué : lien à copier à la main
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-fill p-4">
      <p className="flex items-start gap-3">
        <PeopleIcon className="mt-0.5 size-6 shrink-0 text-brand" />
        <span>
          <strong className="block">{t("card.referral.title")}</strong>
          {t("card.referral.body", { count: referral.bonus, unit })}
        </span>
      </p>
      <Button variant="secondary" className="rounded-full" onClick={share}>
        {copied ? <CheckIcon className="size-5" /> : null}
        {copied ? t("card.referral.copied") : t("card.referral.share")}
      </Button>
    </div>
  );
}
