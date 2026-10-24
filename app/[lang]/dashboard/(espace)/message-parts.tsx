"use client";

import { useRef, type ReactNode } from "react";
import { BellIcon } from "@/components/icons";
import { useT } from "@/lib/i18n/client";
import { messageTokens, type UnitLabel } from "@/lib/messaging/tokens";

// Aperçu d'une notification sur l'écran verrouillé (campagnes, automatisations).
export function LockScreenPreview({ merchant, header, body, compact = false }: { merchant: string; header: string; body: string; compact?: boolean }) {
  const t = useT("dashboard");
  return (
    <div className={`rounded-[28px] bg-[linear-gradient(160deg,#1f2a44,#6b4c7a)] shadow-[var(--elevation-raised)] ${compact ? "p-3" : "p-4"}`}>
      {!compact && <p className="pt-2 pb-5 text-center text-5xl font-light text-white/90 tabular-nums">9:41</p>}
      <div className="material-bar flex gap-3 rounded-2xl p-3 text-ink">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white/80 text-brand">
          <BellIcon className="size-5" />
        </span>
        <div className="min-w-0 text-sm">
          <p className="flex justify-between gap-2 text-xs text-muted">
            <span className="truncate font-medium">{merchant}</span>
            <span>{t("messages.now")}</span>
          </p>
          <p className="font-semibold break-words">{header || t("messages.headerPlaceholder")}</p>
          <p className="break-words text-ink/80">{body || t("messages.bodyPlaceholder")}</p>
        </div>
      </div>
    </div>
  );
}

// Unités des aperçus (« 3 tampons ») dans la langue du tableau de bord.
export function useUnits(): UnitLabel {
  const common = useT("common");
  return (type, count) => common(type === "stamps" ? "card.units.stamps" : "card.units.points", { count });
}

// Insertion d'une variable ({prenom}, {solde}…) à l'endroit du curseur dans le message.
export function useTokenInsert(value: string, onChange: (next: string) => void, max: number) {
  const ref = useRef<HTMLTextAreaElement>(null);
  function insert(token: string) {
    const field = ref.current;
    const start = field?.selectionStart ?? value.length;
    const end = field?.selectionEnd ?? value.length;
    const next = `${value.slice(0, start)}${token}${value.slice(end)}`;
    if (next.length > max) return;
    onChange(next);
    requestAnimationFrame(() => {
      field?.focus();
      field?.setSelectionRange(start + token.length, start + token.length);
    });
  }
  return { ref, insert };
}

// Variables proposées dans la langue du patron ({prenom}, {firstname}, {vorname}…).
export function TokenButtons({ onInsert, disabled, children }: { onInsert: (token: string) => void; disabled?: boolean; children?: ReactNode }) {
  const t = useT("dashboard");
  return (
    <div className="flex flex-wrap items-center gap-1.5" aria-label={t("messages.insertLabel")}>
      <span className="text-xs text-muted">{t("messages.insert")}</span>
      {messageTokens(t.locale).map(({ variable, token }) => (
        <button
          key={variable}
          type="button"
          disabled={disabled}
          onClick={() => onInsert(token)}
          className="h-7 rounded-full bg-fill px-2.5 text-xs font-medium text-ink transition-colors duration-150 hover:bg-fill-strong disabled:opacity-50"
        >
          {t(`messages.tokens.${variable}`)}
        </button>
      ))}
      {children}
    </div>
  );
}
