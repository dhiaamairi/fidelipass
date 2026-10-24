// Cartes cadeaux (offre Pro) : vendues au comptoir et payées en caisse, dépensées en plusieurs fois,
// valables `merchants.gift_card_validity_months` mois. Aucune donnée personnelle : le code est le seul
// lien entre la carte et son porteur.
// - Le journal gift_card_operations n'est jamais modifié (droits retirés au rôle applicatif) : une
//   annulation est une nouvelle ligne « void » ; gift_cards.balance_cents est un cache recalculé depuis
//   le journal dans la même transaction (CLAUDE.md règle 2).
// - Toute écriture du comptoir porte une Idempotency-Key (règle 5) et verrouille la carte cadeau
//   (`FOR UPDATE`) avant de toucher au solde (règle 6).
// - Vendre demande l'offre Pro et le réglage du commerçant ; une carte déjà vendue reste TOUJOURS
//   utilisable, même hors Pro ou vente coupée (règle 8).
import { randomInt } from "node:crypto";
import { and, asc, desc, eq, gt, ne, sql } from "drizzle-orm";
import { ApiError, validationKey } from "@/lib/api/errors";
import { merchantPlanWithinTx, planHas } from "@/lib/billing/plans";
import { designAssetUrls } from "@/lib/card-design/banner";
import { parseCardDesign } from "@/lib/card-design/schema";
import { customerUrl } from "@/lib/counter/nfc";
import { findMerchantBySlug } from "@/lib/db/admin";
import { isUniqueViolation } from "@/lib/db/errors";
import { auditLogs, giftCardOperations, giftCards, merchants, programs, staff } from "@/lib/db/schema";
import { withMerchant, type Tx } from "@/lib/db/tenant";
import { GIFT_CODE_ALPHABET, GIFT_CODE_LENGTH, GIFT_MAX_CENTS, GIFT_MIN_CENTS, giftCardPath } from "./gift-code";
import { VOID_WINDOW_MINUTES, type TransactionActor } from "./transactions";

const IDEMPOTENCY_CONSTRAINT = "gift_card_operations_idempotency";
const CODE_ATTEMPTS = 5;

export type GiftCardState = "active" | "empty" | "expired" | "canceled";

export type CounterGiftCard = {
  code: string;
  balanceCents: number;
  initialCents: number;
  expiresAt: Date;
  state: GiftCardState;
  recent: {
    operationId: string;
    kind: "sell" | "redeem";
    amountCents: number;
    createdAt: Date;
    voided: boolean;
    staffId: string | null;
    staffName: string | null;
  }[];
};

// `url` : adresse officielle de la page de la carte (APP_URL), null si elle n'est pas configurée.
export type GiftSaleResult = { giftCard: CounterGiftCard; path: string; url: string | null; replay: boolean };
export type GiftOperationResult = { operationId: string; giftCard: CounterGiftCard; replay: boolean };

// ---------------------------------------------------------------------
// Briques communes
// ---------------------------------------------------------------------
export function generateGiftCode(): string {
  let code = "";
  for (let i = 0; i < GIFT_CODE_LENGTH; i++) code += GIFT_CODE_ALPHABET.charAt(randomInt(GIFT_CODE_ALPHABET.length));
  return code;
}

function assertAmount(amountCents: number): void {
  if (!Number.isInteger(amountCents) || amountCents < GIFT_MIN_CENTS || amountCents > GIFT_MAX_CENTS) {
    throw new ApiError(400, "INVALID_INPUT", { fields: [{ path: "amountCents", message: validationKey("giftAmount") }] });
  }
}

const cardColumns = {
  id: giftCards.id,
  code: giftCards.code,
  balanceCents: giftCards.balanceCents,
  initialCents: giftCards.initialCents,
  status: giftCards.status,
  expiresAt: giftCards.expiresAt,
  expired: sql<boolean>`${giftCards.expiresAt} <= now()`,
};
type CardRow = { status: "active" | "canceled"; balanceCents: number; expired: boolean };

function stateOf(card: CardRow): GiftCardState {
  if (card.status === "canceled") return "canceled";
  if (card.expired) return "expired";
  return card.balanceCents > 0 ? "active" : "empty";
}

// Deux envois simultanés de la même clé : le second échoue sur la contrainte unique
// (merchant_id, idempotency_key). On le rejoue alors : il trouve la ligne et répond replay.
async function retryOnIdempotencyConflict<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (isUniqueViolation(error, IDEMPOTENCY_CONSTRAINT)) return run();
    throw error;
  }
}

async function findOperation(tx: Tx, idempotencyKey: string) {
  const [done] = await tx
    .select({ id: giftCardOperations.id, giftCardId: giftCardOperations.giftCardId, voidsOperationId: giftCardOperations.voidsOperationId })
    .from(giftCardOperations)
    .where(eq(giftCardOperations.idempotencyKey, idempotencyKey));
  return done ?? null;
}

async function lockGiftCard(tx: Tx, code: string) {
  const [card] = await tx.select(cardColumns).from(giftCards).where(eq(giftCards.code, code)).for("update");
  if (!card) throw new ApiError(404, "GIFT_CARD_NOT_FOUND");
  return card;
}

// Le solde est recalculé depuis le journal, jamais incrémenté à l'aveugle.
async function refreshBalance(tx: Tx, giftCardId: string): Promise<void> {
  await tx
    .update(giftCards)
    .set({
      balanceCents: sql`(SELECT COALESCE(SUM(o.delta_cents), 0)::int FROM gift_card_operations o WHERE o.gift_card_id = ${giftCardId})`,
      updatedAt: sql`now()`,
    })
    .where(eq(giftCards.id, giftCardId));
}

// Fiche du comptoir : solde, fin de validité, dernières opérations (une annulation barre la ligne
// qu'elle annule au lieu d'apparaître elle-même).
async function counterView(tx: Tx, giftCardId: string): Promise<CounterGiftCard> {
  const [card] = await tx.select(cardColumns).from(giftCards).where(eq(giftCards.id, giftCardId));
  if (!card) throw new ApiError(404, "GIFT_CARD_NOT_FOUND");
  const recent = await tx
    .select({
      operationId: giftCardOperations.id,
      kind: giftCardOperations.kind,
      deltaCents: giftCardOperations.deltaCents,
      createdAt: giftCardOperations.createdAt,
      staffId: giftCardOperations.staffId,
      staffName: staff.name,
      // Noms écrits en clair : une colonne interpolée sortirait sans table et désignerait v.id.
      voided: sql<boolean>`EXISTS (SELECT 1 FROM gift_card_operations v WHERE v.voids_operation_id = gift_card_operations.id)`,
    })
    .from(giftCardOperations)
    .leftJoin(staff, eq(staff.id, giftCardOperations.staffId))
    .where(and(eq(giftCardOperations.giftCardId, giftCardId), ne(giftCardOperations.kind, "void")))
    .orderBy(desc(giftCardOperations.createdAt))
    .limit(10);
  return {
    code: card.code,
    balanceCents: card.balanceCents,
    initialCents: card.initialCents,
    expiresAt: card.expiresAt,
    state: stateOf(card),
    recent: recent.map(({ deltaCents, kind, ...op }) => ({ ...op, kind: kind === "sell" ? "sell" : "redeem", amountCents: Math.abs(deltaCents) })),
  };
}

// ---------------------------------------------------------------------
// Comptoir
// ---------------------------------------------------------------------
export type CounterGiftSettings = { sell: boolean; redeemable: boolean; presets: number[]; validityMonths: number };

// Ce que la tablette propose : la vente (réglage du commerçant + offre Pro) et la saisie d'un code
// tant qu'une carte vendue peut encore servir.
export async function getCounterGiftSettings(merchantId: string): Promise<CounterGiftSettings> {
  return withMerchant(merchantId, async (tx) => {
    const [merchant] = await tx
      .select({ enabled: merchants.giftCardsEnabled, presets: merchants.giftCardPresets, validityMonths: merchants.giftCardValidityMonths })
      .from(merchants)
      .where(eq(merchants.id, merchantId));
    if (!merchant) throw new ApiError(404, "MERCHANT_NOT_FOUND");
    const [usable] = await tx
      .select({ id: giftCards.id })
      .from(giftCards)
      .where(and(eq(giftCards.status, "active"), gt(giftCards.balanceCents, 0), sql`${giftCards.expiresAt} > now()`))
      .limit(1);
    return {
      sell: merchant.enabled && planHas(await merchantPlanWithinTx(tx), "gift_cards"),
      redeemable: usable !== undefined,
      presets: merchant.presets,
      validityMonths: merchant.validityMonths,
    };
  });
}

export async function getCounterGiftCard(merchantId: string, code: string): Promise<CounterGiftCard> {
  return withMerchant(merchantId, async (tx) => {
    const [card] = await tx.select({ id: giftCards.id }).from(giftCards).where(eq(giftCards.code, code));
    if (!card) throw new ApiError(404, "GIFT_CARD_NOT_FOUND");
    return counterView(tx, card.id);
  });
}

// Vente payée en caisse (jamais hors ligne) : la carte et sa ligne « sell » naissent ensemble.
export function sellGiftCard(actor: TransactionActor, input: { amountCents: number }): Promise<GiftSaleResult> {
  assertAmount(input.amountCents);
  return retryOnIdempotencyConflict(() =>
    withMerchant(actor.merchantId, async (tx) => {
      const [merchant] = await tx
        .select({ slug: merchants.slug, enabled: merchants.giftCardsEnabled, validityMonths: merchants.giftCardValidityMonths, timezone: merchants.timezone })
        .from(merchants)
        .where(eq(merchants.id, actor.merchantId));
      if (!merchant) throw new ApiError(404, "MERCHANT_NOT_FOUND");
      const done = await findOperation(tx, actor.idempotencyKey);
      if (done) {
        const giftCard = await counterView(tx, done.giftCardId);
        const path = giftCardPath(merchant.slug, giftCard.code);
        return { giftCard, path, url: customerUrl(path), replay: true };
      }
      if (!planHas(await merchantPlanWithinTx(tx), "gift_cards")) throw new ApiError(403, "PLAN_UPGRADE_REQUIRED");
      if (!merchant.enabled) throw new ApiError(409, "GIFT_CARDS_DISABLED");

      // Valable jusqu'à la fin du jour, N mois plus tard, dans le fuseau du commerce.
      const expiresAt = sql`(date_trunc('day', now() AT TIME ZONE ${merchant.timezone}) + make_interval(months => ${merchant.validityMonths}, days => 1)) AT TIME ZONE ${merchant.timezone}`;
      let card: { id: string; code: string } | undefined;
      for (let attempt = 0; attempt < CODE_ATTEMPTS && !card; attempt++) {
        [card] = await tx
          .insert(giftCards)
          .values({
            merchantId: actor.merchantId,
            storeId: actor.storeId,
            code: generateGiftCode(),
            initialCents: input.amountCents,
            balanceCents: input.amountCents,
            expiresAt,
          })
          .onConflictDoNothing({ target: [giftCards.merchantId, giftCards.code] })
          .returning({ id: giftCards.id, code: giftCards.code });
      }
      if (!card) throw new Error("aucun code de carte cadeau libre");
      await tx.insert(giftCardOperations).values({
        merchantId: actor.merchantId,
        giftCardId: card.id,
        kind: "sell",
        deltaCents: input.amountCents,
        staffId: actor.staff?.id ?? null,
        storeId: actor.storeId,
        deviceId: actor.deviceId,
        idempotencyKey: actor.idempotencyKey,
      });
      const path = giftCardPath(merchant.slug, card.code);
      return { giftCard: await counterView(tx, card.id), path, url: customerUrl(path), replay: false };
    }),
  );
}

// Débit d'un montant au plus égal au solde. Carte expirée ou annulée : refusée.
export function redeemGiftCard(actor: TransactionActor, input: { code: string; amountCents: number }): Promise<GiftOperationResult> {
  assertAmount(input.amountCents);
  return retryOnIdempotencyConflict(() =>
    withMerchant(actor.merchantId, async (tx) => {
      const replay = async () => {
        const done = await findOperation(tx, actor.idempotencyKey);
        return done ? { operationId: done.id, giftCard: await counterView(tx, done.giftCardId), replay: true } : null;
      };
      const first = await replay();
      if (first) return first;
      const card = await lockGiftCard(tx, input.code);
      const again = await replay(); // une requête avec la même clé a pu passer pendant l'attente du verrou
      if (again) return again;

      if (card.status === "canceled") throw new ApiError(409, "GIFT_CARD_CANCELED");
      if (card.expired) throw new ApiError(409, "GIFT_CARD_EXPIRED");
      if (input.amountCents > card.balanceCents) throw new ApiError(409, "GIFT_CARD_BALANCE_TOO_LOW");
      const [operation] = await tx
        .insert(giftCardOperations)
        .values({
          merchantId: actor.merchantId,
          giftCardId: card.id,
          kind: "redeem",
          deltaCents: -input.amountCents,
          staffId: actor.staff?.id ?? null,
          storeId: actor.storeId,
          deviceId: actor.deviceId,
          idempotencyKey: actor.idempotencyKey,
        })
        .returning({ id: giftCardOperations.id });
      if (!operation) throw new Error("débit de carte cadeau non enregistré");
      await refreshBalance(tx, card.id);
      return { operationId: operation.id, giftCard: await counterView(tx, card.id), replay: false };
    }),
  );
}

// Annulation d'une vente ou d'un débit, mêmes règles que pour les tampons : un employé annule les
// siennes dans les 5 minutes, un manager ou le patron toutes. Une vente ne s'annule que si rien n'a
// encore été dépensé ; la carte est alors annulée.
export function voidGiftOperation(actor: TransactionActor, input: { code: string; operationId: string }): Promise<GiftOperationResult> {
  const member = actor.staff;
  if (!member) return Promise.reject(new ApiError(403, "FORBIDDEN"));
  return retryOnIdempotencyConflict(() =>
    withMerchant(actor.merchantId, async (tx) => {
      const replay = async () => {
        const done = await findOperation(tx, actor.idempotencyKey);
        return done ? { operationId: done.voidsOperationId ?? done.id, giftCard: await counterView(tx, done.giftCardId), replay: true } : null;
      };
      const first = await replay();
      if (first) return first;
      const card = await lockGiftCard(tx, input.code);
      const again = await replay();
      if (again) return again;

      const [original] = await tx
        .select({
          id: giftCardOperations.id,
          kind: giftCardOperations.kind,
          deltaCents: giftCardOperations.deltaCents,
          staffId: giftCardOperations.staffId,
          tooOld: sql<boolean>`${giftCardOperations.createdAt} < now() - make_interval(mins => ${VOID_WINDOW_MINUTES})`,
          voided: sql<boolean>`EXISTS (SELECT 1 FROM gift_card_operations v WHERE v.voids_operation_id = gift_card_operations.id)`,
        })
        .from(giftCardOperations)
        .where(and(eq(giftCardOperations.id, input.operationId), eq(giftCardOperations.giftCardId, card.id)));
      if (!original || original.kind === "void") throw new ApiError(404, "TRANSACTION_NOT_FOUND");
      if (original.voided) throw new ApiError(409, "ALREADY_VOIDED");
      if (member.role === "staff") {
        if (original.staffId !== member.id) throw new ApiError(403, "FORBIDDEN");
        if (original.tooOld) throw new ApiError(409, "VOID_WINDOW_EXPIRED");
      }
      if (card.status === "canceled") throw new ApiError(409, "GIFT_CARD_CANCELED");
      if (original.kind === "sell" && card.balanceCents !== original.deltaCents) throw new ApiError(409, "GIFT_CARD_IN_USE");

      await tx.insert(giftCardOperations).values({
        merchantId: actor.merchantId,
        giftCardId: card.id,
        kind: "void",
        deltaCents: -original.deltaCents,
        voidsOperationId: original.id,
        staffId: member.id,
        storeId: actor.storeId,
        deviceId: actor.deviceId,
        idempotencyKey: actor.idempotencyKey,
      });
      await refreshBalance(tx, card.id);
      if (original.kind === "sell") {
        await tx.update(giftCards).set({ status: "canceled", canceledAt: sql`now()`, updatedAt: sql`now()` }).where(eq(giftCards.id, card.id));
      }
      await tx.insert(auditLogs).values({
        merchantId: actor.merchantId,
        actor: `staff:${member.id}`,
        action: "gift_card.void",
        target: `gift_card:${card.id}`,
        metadata: { operationId: original.id, kind: original.kind, amountCents: Math.abs(original.deltaCents) },
      });
      return { operationId: original.id, giftCard: await counterView(tx, card.id), replay: false };
    }),
  );
}

// ---------------------------------------------------------------------
// Page publique /g/{slug}/{code} : rien de personnel, le commerce vient du slug.
// ---------------------------------------------------------------------
export type PublicGiftCard = {
  merchant: { name: string; slug: string; logoUrl: string | null; colors: { background: string; text: string; label: string } };
  code: string;
  balanceCents: number;
  initialCents: number;
  expiresAt: Date;
  state: GiftCardState;
};

export async function getPublicGiftCard(slug: string, code: string): Promise<PublicGiftCard> {
  const found = await findMerchantBySlug(slug);
  if (!found) throw new ApiError(404, "GIFT_CARD_NOT_FOUND");
  return withMerchant(found.merchantId, async (tx) => {
    const [card] = await tx
      .select({ ...cardColumns, name: merchants.name, slug: merchants.slug, logoUrl: merchants.logoUrl })
      .from(giftCards)
      .innerJoin(merchants, eq(merchants.id, giftCards.merchantId))
      .where(eq(giftCards.code, code));
    if (!card) throw new ApiError(404, "GIFT_CARD_NOT_FOUND");
    // Couleurs et logo de la carte de fidélité du commerce : la carte cadeau lui ressemble.
    const [program] = await tx.select({ design: programs.design }).from(programs).where(eq(programs.active, true)).orderBy(asc(programs.createdAt)).limit(1);
    const design = parseCardDesign(program?.design);
    return {
      merchant: { name: card.name, slug: card.slug, logoUrl: designAssetUrls(design, card.slug).logoUrl ?? card.logoUrl, colors: design.colors },
      code: card.code,
      balanceCents: card.balanceCents,
      initialCents: card.initialCents,
      expiresAt: card.expiresAt,
      state: stateOf(card),
    };
  });
}

// ---------------------------------------------------------------------
// Tableau de bord : réglages, totaux, liste, annulation d'une carte.
// ---------------------------------------------------------------------
export type GiftCardSettings = { enabled: boolean; validityMonths: number; presets: number[] };
export type GiftCardTotals = { count: number; soldCents: number; redeemedCents: number; outstandingCents: number; expiredCents: number };
export type DashboardGiftCard = {
  id: string;
  code: string;
  initialCents: number;
  balanceCents: number;
  state: GiftCardState;
  createdAt: Date;
  expiresAt: Date;
  canceledAt: Date | null;
  lastUsedAt: Date | null;
};

export async function getGiftCardsOverview(
  merchantId: string,
): Promise<{ settings: GiftCardSettings; allowed: boolean; totals: GiftCardTotals; cards: DashboardGiftCard[] }> {
  return withMerchant(merchantId, async (tx) => {
    const [merchant] = await tx
      .select({ enabled: merchants.giftCardsEnabled, validityMonths: merchants.giftCardValidityMonths, presets: merchants.giftCardPresets })
      .from(merchants)
      .where(eq(merchants.id, merchantId));
    if (!merchant) throw new ApiError(404, "MERCHANT_NOT_FOUND");
    // Ventes et débits non annulés ; restant = solde des cartes encore valables, expiré = solde perdu.
    const [operations] = await tx.execute<{ count: number; sold: number; redeemed: number }>(sql`
      SELECT
        count(*) FILTER (WHERE o.kind = 'sell')::int AS count,
        COALESCE(SUM(o.delta_cents) FILTER (WHERE o.kind = 'sell'), 0)::int AS sold,
        COALESCE(-SUM(o.delta_cents) FILTER (WHERE o.kind = 'redeem'), 0)::int AS redeemed
      FROM gift_card_operations o
      WHERE o.kind <> 'void'
        AND NOT EXISTS (SELECT 1 FROM gift_card_operations v WHERE v.voids_operation_id = o.id)`);
    const [balances] = await tx.execute<{ outstanding: number; expired: number }>(sql`
      SELECT
        COALESCE(SUM(balance_cents) FILTER (WHERE expires_at > now()), 0)::int AS outstanding,
        COALESCE(SUM(balance_cents) FILTER (WHERE expires_at <= now()), 0)::int AS expired
      FROM gift_cards
      WHERE status = 'active'`);
    const rows = await tx
      .select({
        ...cardColumns,
        createdAt: giftCards.createdAt,
        canceledAt: giftCards.canceledAt,
        lastUsedAt: sql<Date | null>`(SELECT max(o.created_at) FROM gift_card_operations o WHERE o.gift_card_id = gift_cards.id AND o.kind = 'redeem')`.mapWith(
          (value: string | Date | null) => (value === null ? null : new Date(value)),
        ),
      })
      .from(giftCards)
      .orderBy(desc(giftCards.createdAt))
      .limit(50);
    return {
      settings: merchant,
      allowed: planHas(await merchantPlanWithinTx(tx), "gift_cards"),
      totals: {
        count: operations?.count ?? 0,
        soldCents: operations?.sold ?? 0,
        redeemedCents: operations?.redeemed ?? 0,
        outstandingCents: balances?.outstanding ?? 0,
        expiredCents: balances?.expired ?? 0,
      },
      cards: rows.map(({ status, expired, ...card }) => ({ ...card, state: stateOf({ status, expired, balanceCents: card.balanceCents }) })),
    };
  });
}

// Activer la vente demande l'offre Pro ; la couper reste toujours possible.
export async function updateGiftCardSettings(merchantId: string, userId: string, input: GiftCardSettings): Promise<GiftCardSettings> {
  const presets = [...new Set(input.presets)].sort((a, b) => a - b);
  return withMerchant(merchantId, async (tx) => {
    if (input.enabled && !planHas(await merchantPlanWithinTx(tx), "gift_cards")) throw new ApiError(403, "PLAN_UPGRADE_REQUIRED");
    const [saved] = await tx
      .update(merchants)
      .set({ giftCardsEnabled: input.enabled, giftCardValidityMonths: input.validityMonths, giftCardPresets: presets })
      .where(eq(merchants.id, merchantId))
      .returning({ enabled: merchants.giftCardsEnabled, validityMonths: merchants.giftCardValidityMonths, presets: merchants.giftCardPresets });
    if (!saved) throw new ApiError(404, "MERCHANT_NOT_FOUND");
    await tx.insert(auditLogs).values({ merchantId, actor: `owner:${userId}`, action: "gift_cards.settings", metadata: saved });
    return saved;
  });
}

// Carte perdue, volée ou remboursée par le commerce : elle ne sert plus (le journal reste tel quel).
export async function cancelGiftCard(merchantId: string, userId: string, giftCardId: string): Promise<{ canceled: true }> {
  return withMerchant(merchantId, async (tx) => {
    const [card] = await tx
      .select({ id: giftCards.id, status: giftCards.status, balanceCents: giftCards.balanceCents })
      .from(giftCards)
      .where(eq(giftCards.id, giftCardId))
      .for("update");
    if (!card) throw new ApiError(404, "GIFT_CARD_NOT_FOUND");
    if (card.status === "canceled") return { canceled: true };
    await tx.update(giftCards).set({ status: "canceled", canceledAt: sql`now()`, updatedAt: sql`now()` }).where(eq(giftCards.id, card.id));
    await tx.insert(auditLogs).values({
      merchantId,
      actor: `owner:${userId}`,
      action: "gift_card.cancel",
      target: `gift_card:${card.id}`,
      metadata: { balanceCents: card.balanceCents },
    });
    return { canceled: true };
  });
}
