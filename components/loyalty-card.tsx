// Carte de fidélité visuelle, aux couleurs du commerce (aperçu à l'inscription, carte web).
import { renderSVG } from "uqr";
import { cardColors, progressPercent, stampSlots, type ProgramDesign } from "@/lib/client/card";

type Props = {
  merchantName: string;
  logoUrl: string | null;
  type: "stamps" | "points";
  rewardLabel: string;
  balance: number;
  goal: number;
  design: ProgramDesign | null;
  firstName?: string;
  qrCode?: string; // « fp:<jeton> » : seulement sur la carte du client
};

export function LoyaltyCard(props: Props) {
  const colors = cardColors(props.design);
  const slots = props.type === "stamps" ? stampSlots(props.balance, props.goal) : null;
  return (
    <div
      className="relative overflow-hidden rounded-3xl p-5 shadow-lg"
      style={{ backgroundColor: colors.bg, color: colors.fg }}
    >
      <div className="flex items-center gap-3">
        {props.logoUrl ? (
          // Logo hébergé par le commerçant (URL HTTPS publique) : pas d'optimisation Next nécessaire.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={props.logoUrl} alt="" className="size-11 rounded-xl bg-white/90 object-contain p-1" />
        ) : (
          <div aria-hidden className="flex size-11 items-center justify-center rounded-xl bg-white/15 text-lg font-bold">
            {props.merchantName.slice(0, 1).toUpperCase()}
          </div>
        )}
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold leading-tight">{props.merchantName}</p>
          {props.firstName && (
            <p className="truncate text-sm" style={{ color: colors.label }}>
              Carte de {props.firstName}
            </p>
          )}
        </div>
      </div>

      <div className="mt-5">
        <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: colors.label }}>
          {props.type === "stamps" ? "Tampons" : "Points"}
        </p>
        <p className="text-3xl font-bold tabular-nums">
          {props.balance} <span className="text-xl font-medium opacity-80">/ {props.goal}</span>
        </p>
        {slots ? (
          <ol className="mt-3 grid grid-cols-5 gap-2" aria-label={`${props.balance} tampons sur ${props.goal}`}>
            {slots.map((slot, i) => (
              <li
                key={i}
                className="aspect-square rounded-full border-2"
                style={{
                  borderColor: colors.fg,
                  backgroundColor: slot.filled ? colors.fg : "transparent",
                  opacity: slot.filled ? 1 : 0.45,
                }}
              />
            ))}
          </ol>
        ) : (
          <div className="mt-3 h-3 overflow-hidden rounded-full bg-white/20" aria-hidden>
            <div className="h-full rounded-full" style={{ width: `${progressPercent(props.balance, props.goal)}%`, backgroundColor: colors.fg }} />
          </div>
        )}
      </div>

      <div className="mt-5">
        <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: colors.label }}>
          Récompense
        </p>
        <p className="text-base font-semibold">{props.rewardLabel}</p>
      </div>

      {props.qrCode && <QrCode value={props.qrCode} />}
    </div>
  );
}

// QR code généré localement (SVG). Par défaut celui de la carte, à présenter au comptoir ;
// `label` le décrit autrement (affiche d'inscription), sans la mention « au comptoir ».
export function QrCode({ value, label }: { value: string; label?: string }) {
  const svg = renderSVG(value, { ecc: "M", border: 2, pixelSize: 8, whiteColor: "#ffffff", blackColor: "#000000" });
  if (label) {
    return (
      <div
        role="img"
        aria-label={label}
        className="w-full rounded-2xl bg-white p-3 [&>svg]:h-auto [&>svg]:w-full"
        dangerouslySetInnerHTML={{ __html: svg }}
      />
    );
  }
  return (
    <div className="mt-5 flex flex-col items-center gap-2">
      <div
        role="img"
        aria-label="QR code de votre carte, à présenter au comptoir"
        className="w-56 max-w-full rounded-2xl bg-white p-3 [&>svg]:h-auto [&>svg]:w-full"
        dangerouslySetInnerHTML={{ __html: svg }}
      />
      <p className="text-xs opacity-80">À présenter au comptoir</p>
    </div>
  );
}
