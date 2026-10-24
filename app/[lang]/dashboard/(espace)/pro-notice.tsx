"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { LockIcon } from "@/components/icons";
import { buttonClass, Card } from "@/components/ui";
import { useT } from "@/lib/i18n/client";

// Fonction réservée à l'offre Pro : on montre ce qu'elle apporte et où la prendre, sans la cacher.
export function ProNotice({ title, children }: { title: string; children: ReactNode }) {
  const t = useT("dashboard");
  return (
    <Card className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand">
          <LockIcon className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="font-semibold">{title}</p>
          <p className="text-sm text-muted">{children}</p>
        </div>
      </div>
      <Link href="/dashboard/abonnement" className={`${buttonClass("primary")} shrink-0 self-start sm:self-center`}>
        {t("pro.see")}
      </Link>
    </Card>
  );
}

export function ProBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-2 py-0.5 text-xs font-semibold text-brand">
      <LockIcon className="size-3" strokeWidth={2.5} />
      Pro
    </span>
  );
}
