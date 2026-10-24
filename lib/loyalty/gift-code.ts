// Cartes cadeaux : règles pures partagées par le serveur et le navigateur (code, montants, durée).
// Le code est le seul secret d'une carte cadeau (elle n'est rattachée à aucun client) : 10 caractères
// tirés au hasard parmi 31 (environ 49 bits), lisibles à voix haute (ni 0, O, 1, I ni L).
export const GIFT_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const GIFT_CODE_LENGTH = 10;
const GIFT_CODE = /^[A-HJKMNP-Z2-9]{10}$/;

// Montants en centimes entiers : 1 € à 1 000 € (plafond légal des paiements en espèces en France).
export const GIFT_MIN_CENTS = 100;
export const GIFT_MAX_CENTS = 100_000;
export const GIFT_MAX_PRESETS = 6;
export const GIFT_DEFAULT_PRESETS = [2000, 3000, 5000];
export const GIFT_VALIDITY = { min: 3, max: 36, default: 12 } as const; // mois

// Saisie tolérante : minuscules, espaces et tirets acceptés (« abcde-fghjk »).
export function normalizeGiftCode(raw: string): string {
  return raw.replace(/[\s-]/g, "").toUpperCase();
}

export function isGiftCode(value: string): boolean {
  return GIFT_CODE.test(value);
}

// Affichage en deux groupes de cinq, plus facile à dicter : « ABCDE-FGHJK ».
export function formatGiftCode(code: string): string {
  return code.length === GIFT_CODE_LENGTH ? `${code.slice(0, 5)}-${code.slice(5)}` : code;
}

// Contenu du QR d'une carte cadeau (« fg:<code> », comme « fp:<jeton> » pour une carte de fidélité),
// ou adresse de sa page (/g/{slug}/{code}, QR montré au client à la vente) ; null sinon.
export function parseGiftScan(raw: string): string | null {
  const value = raw.trim();
  if (value.startsWith("fg:")) {
    const code = normalizeGiftCode(value.slice(3));
    return isGiftCode(code) ? code : null;
  }
  const page = /^https?:\/\/[^/\s]+(?:\/[a-z]{2})?\/g\/[a-z0-9-]+\/([A-Za-z0-9-]{10,11})\/?$/.exec(value);
  if (!page?.[1]) return null;
  const code = normalizeGiftCode(page[1]);
  return isGiftCode(code) ? code : null;
}

// Contenu du QR présenté au comptoir.
export function giftScanValue(code: string): string {
  return `fg:${code}`;
}

// Adresse de la page publique d'une carte cadeau.
export function giftCardPath(slug: string, code: string): string {
  return `/g/${slug}/${code}`;
}

// Dernier jour de validité affiché : la carte expire au début du jour qui suit (fuseau du commerce).
export function giftLastValidDay(expiresAt: string | Date): Date {
  return new Date(new Date(expiresAt).getTime() - 1000);
}
