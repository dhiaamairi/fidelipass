"use client";

import { useT } from "@/lib/i18n/client";
import { Spinner } from "./ui";

export function PageSpinner({ label }: { label?: string }) {
  const t = useT("common");
  return (
    <div className="flex flex-1 items-center justify-center gap-3 p-10 text-muted" role="status">
      <Spinner className="size-5" />
      <span>{label ?? t("loading")}</span>
    </div>
  );
}
