"use client";

import { ArrowUpRightIcon, SparklesIcon } from "@/components/icons";
import { buttonClass, Card } from "@/components/ui";
import type { CustomerCard } from "@/lib/client/card";
import { useLocale, useT } from "@/lib/i18n/client";
import { formatDate } from "@/lib/i18n/format";

// Offres limitées en cours chez le commerce : le client les montre au comptoir.
export function CardOffers({ offers }: { offers: CustomerCard["offers"] }) {
  const t = useT("public");
  const locale = useLocale();
  if (offers.length === 0) return null;
  return (
    <Card className="flex flex-col gap-3">
      <p className="flex items-center gap-2 text-xs font-semibold tracking-wide text-muted uppercase">
        <SparklesIcon className="size-4 text-brand" />
        {t("card.offers.title")}
      </p>
      <ul className="flex flex-col gap-3">
        {offers.map((offer) => (
          <li key={offer.id} className={offer.used ? "opacity-60" : ""}>
            <p className="font-semibold">{offer.title}</p>
            {offer.details && <p className="text-sm text-muted">{offer.details}</p>}
            <p className="text-xs text-muted">
              {offer.used
                ? t("card.offers.used")
                : `${t("card.offers.until", { date: formatDate(locale, offer.endsAt, { day: "numeric", month: "long" }) })}${offer.oncePerCustomer ? ` · ${t("card.offers.once")}` : ""}`}
            </p>
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted">{t("card.offers.show")}</p>
    </Card>
  );
}

// Avis Google (offre Pro) : proposé aux clients revenus plusieurs fois, jamais envoyé en message.
export function CardReview({ review, merchantName }: { review: CustomerCard["review"]; merchantName: string }) {
  const t = useT("public");
  if (!review) return null;
  return (
    <Card className="flex flex-col gap-3">
      <div>
        <p className="font-semibold">{t("card.review.title")}</p>
        <p className="text-sm text-muted">{t("card.review.text", { merchant: merchantName })}</p>
      </div>
      <a href={review.url} target="_blank" rel="noopener noreferrer" className={`${buttonClass("secondary")} self-start rounded-full`}>
        {t("card.review.button")}
        <ArrowUpRightIcon className="size-4" />
      </a>
    </Card>
  );
}
