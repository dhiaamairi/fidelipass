// Composants d'interface communs, dans l'esprit des contrôles d'Apple (skill apple-design) :
// retour visuel dès l'appui, cibles d'au moins 44 px, états lisibles, mouvements doux.
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, Ref, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { CheckCircleIcon, ExclamationCircleIcon, ExclamationTriangleIcon, InfoCircleIcon } from "./icons";

type Variant = "primary" | "secondary" | "ghost" | "danger";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-brand text-on-brand hover:bg-brand-strong",
  secondary: "bg-fill text-ink hover:bg-fill-strong",
  ghost: "text-brand hover:bg-brand-soft",
  danger: "bg-danger text-on-danger hover:brightness-110",
};

// Appui : l'élément s'enfonce dès le toucher (sans attendre le relâchement). Avec « Réduire les
// animations », seule la luminosité change.
export const PRESSABLE =
  "select-none transition-[transform,background-color,color,filter,opacity] duration-150 ease-out active:scale-[0.97] active:brightness-95 motion-reduce:active:scale-100";

// Mêmes styles pour un lien qui a l'allure d'un bouton (<Link className={buttonClass()}>).
export function buttonClass(variant: Variant = "primary", size: "md" | "lg" = "md"): string {
  const sizes = size === "lg" ? "h-14 rounded-2xl px-6 text-lg" : "h-11 rounded-xl px-4 text-base";
  return `inline-flex items-center justify-center gap-2 font-semibold ${PRESSABLE} ${sizes} ${VARIANTS[variant]}`;
}

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  loading = false,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "md" | "lg"; loading?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      aria-busy={loading || undefined}
      disabled={props.disabled || loading}
      className={`${buttonClass(variant, size)} disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100 ${className}`}
    >
      {loading && <Spinner />}
      {children}
    </button>
  );
}

// Bouton rond à icône (fermer, effacer…). La zone sensible déborde le cercle visible.
export function IconButton({ label, className = "", children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...props}
      className={`relative inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-fill text-muted before:absolute before:-inset-1.5 before:content-[''] hover:bg-fill-strong hover:text-ink ${PRESSABLE} ${className}`}
    >
      {children}
    </button>
  );
}

export function Spinner({ className = "" }: { className?: string }) {
  return <span aria-hidden className={`inline-block size-4 animate-spin rounded-full border-2 border-current border-r-transparent ${className}`} />;
}

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string | null; children: ReactNode }) {
  const message = error || hint;
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-medium text-ink">{label}</span>
      {children}
      {message && (
        <span aria-live="polite" className={`text-sm ${error ? "text-danger" : "text-muted"}`}>
          {message}
        </span>
      )}
    </label>
  );
}

const CONTROL =
  "w-full rounded-xl border bg-surface text-base text-ink outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-muted/60 focus:ring-4 disabled:opacity-50";

function controlState(invalid?: boolean): string {
  return invalid ? "border-danger focus:border-danger focus:ring-danger/15" : "border-line focus:border-brand focus:ring-brand/15";
}

export function Input({ className = "", invalid, ...props }: InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }) {
  return <input {...props} aria-invalid={invalid || undefined} className={`h-12 px-4 ${CONTROL} ${controlState(invalid)} ${className}`} />;
}

export function Select({ className = "", children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select {...props} className={`h-12 px-3 ${CONTROL} ${controlState(false)} ${className}`}>
      {children}
    </select>
  );
}

export function TextArea({ className = "", ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & { ref?: Ref<HTMLTextAreaElement> }) {
  return <textarea {...props} className={`px-4 py-3 ${CONTROL} ${controlState(false)} ${className}`} />;
}

// Interrupteur oui/non à la manière d'iOS, libellé à gauche ; toute la ligne est cliquable.
export function Switch({
  label,
  hint,
  checked,
  onChange,
  disabled = false,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className={`flex min-h-11 items-center justify-between gap-4 ${disabled ? "opacity-50" : "cursor-pointer"}`}>
      <span className="min-w-0">
        <span className="block text-sm font-medium text-ink">{label}</span>
        {hint && <span className="block text-sm text-muted">{hint}</span>}
      </span>
      <span className="relative inline-flex shrink-0">
        <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
        <span aria-hidden className="h-[31px] w-[51px] rounded-full bg-fill-strong transition-colors duration-200 peer-checked:bg-success peer-focus-visible:ring-4 peer-focus-visible:ring-brand/30" />
        <span
          aria-hidden
          className="absolute top-0.5 left-0.5 size-[27px] rounded-full bg-white shadow-[var(--elevation-thumb)] transition-transform duration-[420ms] ease-spring peer-checked:translate-x-5 motion-reduce:transition-none"
        />
      </span>
    </label>
  );
}

// Curseur de réglage (voile, zoom…) : valeur affichée à droite du libellé.
export function Slider({
  label,
  valueLabel,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { label: string; valueLabel: string }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-medium text-ink">{label}</span>
        <span className="text-muted tabular-nums">{valueLabel}</span>
      </span>
      <input type="range" {...props} className={`h-11 w-full cursor-pointer accent-brand disabled:cursor-not-allowed disabled:opacity-50 ${props.className ?? ""}`} />
    </label>
  );
}

const TONES = {
  danger: { className: "bg-danger-soft text-danger", Icon: ExclamationCircleIcon },
  success: { className: "bg-success-soft text-success", Icon: CheckCircleIcon },
  warning: { className: "bg-warning-soft text-warning", Icon: ExclamationTriangleIcon },
  info: { className: "bg-brand-soft text-brand", Icon: InfoCircleIcon },
} as const;

// Bandeau d'état : statut, réussite, avertissement ou erreur, toujours près de ce qui l'a causé.
export function Alert({ tone = "danger", children, action }: { tone?: keyof typeof TONES; children: ReactNode; action?: ReactNode }) {
  const { className, Icon } = TONES[tone];
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={`flex animate-fade-up items-start gap-3 rounded-2xl px-4 py-3 text-sm ${className}`}>
      <Icon className="mt-px size-5 shrink-0" />
      <div className="min-w-0 flex-1 self-center">{children}</div>
      {action}
    </div>
  );
}

export function Card({ className = "", children }: { className?: string; children: ReactNode }) {
  return <div className={`rounded-2xl bg-surface p-5 shadow-[var(--elevation-card)] ${className}`}>{children}</div>;
}

export function Badge({ tone = "neutral", children }: { tone?: "neutral" | "success" | "danger"; children: ReactNode }) {
  const tones = { neutral: "bg-fill text-muted", success: "bg-success-soft text-success", danger: "bg-danger-soft text-danger" };
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${tones[tone]}`}>{children}</span>;
}

// Emplacement réservé pendant le chargement : la mise en page ne saute pas à l'arrivée des données.
export function Skeleton({ className = "" }: { className?: string }) {
  return <span aria-hidden className={`block animate-pulse rounded-lg bg-fill motion-reduce:animate-none ${className}`} />;
}

export function PageSpinner({ label = "Chargement…" }: { label?: string }) {
  return (
    <div className="flex flex-1 items-center justify-center gap-3 p-10 text-muted" role="status">
      <Spinner className="size-5" />
      <span>{label}</span>
    </div>
  );
}

// Écran sans contenu (introuvable, supprimé, erreur) : dit où l'on est et propose une sortie.
export function EmptyState({
  icon,
  tone = "neutral",
  title,
  children,
  action,
}: {
  icon: ReactNode;
  tone?: "neutral" | "success" | "danger";
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  const tones = { neutral: "bg-fill text-muted", success: "bg-success-soft text-success", danger: "bg-danger-soft text-danger" };
  return (
    <div className="flex flex-1 animate-fade-up flex-col items-center justify-center gap-4 py-12 text-center">
      <span className={`flex size-16 items-center justify-center rounded-full [&>svg]:size-8 ${tones[tone]}`}>{icon}</span>
      <div className="flex max-w-sm flex-col gap-2">
        <h1 className="text-2xl font-bold">{title}</h1>
        {children && <div className="text-muted">{children}</div>}
      </div>
      {action && <div className="mt-2 flex flex-col items-center gap-3">{action}</div>}
    </div>
  );
}
