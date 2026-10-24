// Service de transaction (SPEC §5). Chaque opération tient dans UNE transaction SQL withMerchant,
// dans cet ordre : idempotence → verrou de la carte (FOR UPDATE) → règles et anti-fraude →
// INSERT transactions → solde (cache) → last_visit_at → outbox. Aucun appel externe ici.
import { and, eq, isNull, sql } from "drizzle-orm";
import { ApiError, validationKey } from "@/lib/api/errors";
import { merchantPlanWithinTx, planHas } from "@/lib/billing/plans";
import type { StaffCounterCtx } from "@/lib/api/handlers";
import type { StaffRole } from "@/lib/auth/staff";
import { isUniqueViolation } from "@/lib/db/errors";
import { auditLogs, cards, customers, merchants, programs, transactions } from "@/lib/db/schema";
import { withMerchant, type Tx } from "@/lib/db/tenant";
import { enqueueOutbox } from "@/lib/outbox/enqueue";
import { parseBonusRules } from "./bonus";
import { computeDelta, nearRewardJustReached, rewardAvailable, rewardJustUnlocked } from "./engine";

const IDEMPOTENCY_CONSTRAINT = "transactions_merchant_id_idempotency_key_key";
export const VOID_WINDOW_MINUTES = 5;
export const HIGH_AMOUNT_ALERT = 1000; // euros : alerte dans l'audit, ne bloque pas

export type TxMethod = (typeof transactions.$inferInsert)["method"];

// Qui agit. Au comptoir : appareil + employé. Inscription en ligne (étape 5) : ni l'un ni l'autre.
export type TransactionActor = {
  merchantId: string;
  storeId: string | null;
  deviceId: string | null;
  staff: { id: string; role: StaffRole } | null;
  idempotencyKey: string;
};

export type CardView = {
  firstName: string;
  balance: number;
  goal: number;
  rewardAvailable: boolean;
  rewardLabel: string;
};
// `referralBonus` : premier passage d'un filleul, bonus ajouté à sa carte (et à celle du parrain).
export type OperationResult = { transactionId: string; card: CardView; replay: boolean; referralBonus?: number };
export type VoidResult = OperationResult & { voided: true };

export function counterActor(ctx: StaffCounterCtx): TransactionActor {
  if (!ctx.idempotencyKey) throw new Error("counterActor : clé d'idempotence absente");
  return {
    merchantId: ctx.merchantId,
    storeId: ctx.storeId,
    deviceId: ctx.device.id,
    staff: { id: ctx.staff.id, role: ctx.staff.role },
    idempotencyKey: ctx.idempotencyKey,
  };
}

function actorLabel(actor: TransactionActor): string {
  return actor.staff ? `staff:${actor.staff.id}` : "system";
}

// ---------------------------------------------------------------------
// Briques communes
// ---------------------------------------------------------------------
type LockedCard = typeof cards.$inferSelect;

export async function cardView(tx: Tx, cardId: string): Promise<CardView> {
  const [row] = await tx
    .select({
      firstName: customers.firstName,
      balance: cards.balance,
      goal: cards.goal,
      rewardLabel: programs.rewardLabel,
    })
    .from(cards)
    .innerJoin(customers, eq(customers.id, cards.customerId))
    .innerJoin(programs, eq(programs.id, cards.programId))
    .where(eq(cards.id, cardId));
  if (!row) throw new Error("carte introuvable");
  return { ...row, rewardAvailable: rewardAvailable(row) };
}

// Rejouer une clé déjà utilisée renvoie la réponse calculée depuis la ligne existante, sans écrire.
async function findReplay(tx: Tx, idempotencyKey: string): Promise<OperationResult | null> {
  const [existing] = await tx
    .select({ id: transactions.id, cardId: transactions.cardId })
    .from(transactions)
    .where(eq(transactions.idempotencyKey, idempotencyKey))
    .limit(1);
  if (!existing) return null;
  return { transactionId: existing.id, card: await cardView(tx, existing.cardId), replay: true };
}

// La RLS garantit que la carte appartient au commerce : celle d'un autre commerçant est
// introuvable, exactement comme une carte inexistante (CARD_NOT_FOUND, rien n'est révélé).
async function lockActiveCard(tx: Tx, where: { qrToken: string } | { id: string }): Promise<LockedCard> {
  const condition = "qrToken" in where ? eq(cards.qrToken, where.qrToken) : eq(cards.id, where.id);
  const [card] = await tx.select().from(cards).where(condition).for("update");
  if (!card || card.status !== "active") throw new ApiError(404, "CARD_NOT_FOUND");
  return card;
}

// Verrou de la carte, PUIS nouvelle vérification de la clé d'idempotence : une requête identique
// a pu être validée pendant l'attente du verrou. Sans cette relecture, la copie appliquerait les
// règles (délai, solde) à l'écriture de l'original et répondrait COOLDOWN_ACTIVE ou
// REWARD_NOT_AVAILABLE au lieu de rejouer la même réponse.
async function lockCardOrReplay(
  tx: Tx,
  where: { qrToken: string } | { id: string },
  idempotencyKey: string,
): Promise<{ card: LockedCard; replay: null } | { card: null; replay: OperationResult }> {
  const card = await lockActiveCard(tx, where);
  const replay = await findReplay(tx, idempotencyKey);
  return replay ? { card: null, replay } : { card, replay: null };
}

async function applyDelta(tx: Tx, cardId: string, delta: number): Promise<number> {
  const [updated] = await tx
    .update(cards)
    .set({ balance: sql`${cards.balance} + ${delta}`, updatedAt: sql`now()` })
    .where(eq(cards.id, cardId))
    .returning({ balance: cards.balance });
  if (!updated) throw new Error("solde non mis à jour");
  return updated.balance;
}

async function touchCustomer(tx: Tx, customerId: string): Promise<void> {
  await tx.update(customers).set({ lastVisitAt: sql`now()` }).where(eq(customers.id, customerId));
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

// Délai minimum et plafond du jour (minuit dans le fuseau du commerce), sur les `earn` non
// annulés, hors tampon de bienvenue (décision 2A, SPEC §5.1) et hors bonus de parrainage.
async function assertEarnAllowed(
  tx: Tx,
  cardId: string,
  rules: { cooldownMinutes: number; maxPerDay: number },
): Promise<void> {
  const [stats] = await tx.execute<{ retry_after: number | null; today: number }>(sql`
    SELECT
      ceil(extract(epoch FROM
        max(t.created_at) FILTER (WHERE t.created_at > now() - make_interval(mins => ${rules.cooldownMinutes}))
        + make_interval(mins => ${rules.cooldownMinutes}) - now()))::int AS retry_after,
      count(*) FILTER (
        WHERE t.created_at >= (date_trunc('day', now() AT TIME ZONE m.timezone) AT TIME ZONE m.timezone)
      )::int AS today
    FROM transactions t
    JOIN merchants m ON m.id = t.merchant_id
    WHERE t.card_id = ${cardId} AND t.type = 'earn' AND t.voided_at IS NULL AND t.method NOT IN ('enroll', 'referral')`);
  if (rules.cooldownMinutes > 0 && stats?.retry_after && stats.retry_after > 0) {
    throw new ApiError(409, "COOLDOWN_ACTIVE", { retryAfter: stats.retry_after });
  }
  if ((stats?.today ?? 0) >= rules.maxPerDay) throw new ApiError(409, "DAILY_LIMIT_REACHED");
}

// ---------------------------------------------------------------------
// 5.1 earn
// ---------------------------------------------------------------------
export type EarnInput = { cardToken: string; amount?: number; method: TxMethod };

// Version utilisable dans une transaction déjà ouverte (inscription, étape 5).
export async function earnWithinTx(tx: Tx, actor: TransactionActor, input: EarnInput): Promise<OperationResult> {
  const replay = await findReplay(tx, actor.idempotencyKey);
  if (replay) return replay;

  const locked = await lockCardOrReplay(tx, { qrToken: input.cardToken }, actor.idempotencyKey);
  if (locked.replay) return locked.replay;
  const card = locked.card;
  const [program] = await tx
    .select({
      type: programs.type,
      pointsPerUnit: programs.pointsPerUnit,
      cooldownMinutes: programs.cooldownMinutes,
      maxPerDay: programs.maxPerDay,
      bonusRules: programs.bonusRules,
      timezone: merchants.timezone,
    })
    .from(programs)
    .innerJoin(merchants, eq(merchants.id, programs.merchantId))
    .where(eq(programs.id, card.programId));
  if (!program) throw new Error("programme de la carte introuvable");

  const delta = computeDelta(
    { ...program, bonusRules: parseBonusRules(program.bonusRules) },
    { amount: input.amount, at: new Date(), timezone: program.timezone },
  );
  // Points arrondis à l'entier inférieur : un petit achat (0,50 € à 1 point/€) ne donnerait rien
  // mais consommerait le délai entre deux passages et la limite du jour.
  if (delta <= 0) throw new ApiError(400, "AMOUNT_TOO_LOW");
  if (input.method !== "enroll") await assertEarnAllowed(tx, card.id, program);
  if (input.amount !== undefined && input.amount > HIGH_AMOUNT_ALERT) {
    await tx.insert(auditLogs).values({
      merchantId: actor.merchantId,
      actor: actorLabel(actor),
      action: "fraud.high_amount",
      target: `card:${card.id}`,
      metadata: { amount: input.amount },
    });
  }

  const [row] = await tx
    .insert(transactions)
    .values({
      merchantId: actor.merchantId,
      storeId: actor.storeId,
      cardId: card.id,
      type: "earn",
      delta,
      amount: input.amount === undefined ? null : input.amount.toFixed(2),
      method: input.method,
      staffId: actor.staff?.id ?? null,
      deviceId: actor.deviceId,
      idempotencyKey: actor.idempotencyKey,
    })
    .returning({ id: transactions.id });
  if (!row) throw new Error("transaction non créée");

  let balance = await applyDelta(tx, card.id, delta);
  // Premier passage d'un filleul : son bonus de parrainage s'ajoute dans la même transaction.
  const referral = input.method === "enroll" ? null : await grantReferralWithinTx(tx, actor, card, row.id);
  if (referral) balance = referral.balance;
  await touchCustomer(tx, card.customerId);
  // Récompense débloquée ou « presque là » : la carte affiche aussi le message automatique.
  const reason = rewardJustUnlocked(card.balance, balance, card.goal)
    ? "reward"
    : nearRewardJustReached(program.type, card.balance, balance, card.goal)
      ? "near_reward"
      : "earn";
  await enqueueOutbox(tx, "wallet.update", { cardId: card.id, reason });
  return { transactionId: row.id, card: await cardView(tx, card.id), replay: false, ...(referral ? { referralBonus: referral.bonus } : {}) };
}

// Tampons de bienvenue à l'inscription (SPEC §5.5) : un `earn` méthode `enroll`, clé
// `enroll:<cardId>`, dans la transaction qui crée la carte. Ni délai ni plafond (décision 2A),
// pas d'outbox : la création de la carte Google et le message de bienvenue envoient l'état complet.
export async function grantWelcomeStampsWithinTx(
  tx: Tx,
  actor: Omit<TransactionActor, "idempotencyKey">,
  card: { id: string; customerId: string },
  stamps: number,
): Promise<void> {
  await tx.insert(transactions).values({
    merchantId: actor.merchantId,
    storeId: actor.storeId,
    cardId: card.id,
    type: "earn",
    delta: stamps,
    method: "enroll",
    staffId: actor.staff?.id ?? null,
    deviceId: actor.deviceId,
    idempotencyKey: `enroll:${card.id}`,
  });
  await applyDelta(tx, card.id, stamps);
  await touchCustomer(tx, card.customerId);
}

// ---------------------------------------------------------------------
// Parrainage — au PREMIER passage du filleul (premier earn hors bienvenue), le filleul et son
// parrain reçoivent chacun programs.referral_bonus (0 = coupé), une seule fois
// (customers.referral_rewarded_at, client verrouillé). Lignes `earn` méthode `referral`, sans
// employé ; `reason = referral:<transaction du passage>` : annuler ce passage les annule aussi.
// Verrous : carte du filleul (déjà prise), puis carte du parrain, inscrit avant lui (pas de cycle).
// ---------------------------------------------------------------------
async function grantReferralWithinTx(
  tx: Tx,
  actor: TransactionActor,
  friendCard: LockedCard,
  triggerId: string,
): Promise<{ balance: number; bonus: number } | null> {
  const [friend] = await tx
    .select({ referredByCardId: customers.referredByCardId, rewardedAt: customers.referralRewardedAt })
    .from(customers)
    .where(eq(customers.id, friendCard.customerId))
    .for("update");
  if (!friend?.referredByCardId || friend.rewardedAt) return null;
  const [program] = await tx
    .select({ enabled: programs.referralEnabled, bonus: programs.referralBonus })
    .from(programs)
    .where(eq(programs.id, friendCard.programId));
  // Option coupée par le commerçant, ou parrainage hors de son offre (Pro) : rien. Le passage
  // lui-même n'est jamais bloqué (règle 8), seul le bonus n'est pas donné.
  const bonus = program?.enabled && planHas(await merchantPlanWithinTx(tx), "referral") ? program.bonus : 0;
  if (bonus <= 0) return null;

  const grant = (cardId: string, who: "friend" | "sponsor") =>
    tx.insert(transactions).values({
      merchantId: actor.merchantId,
      storeId: actor.storeId,
      cardId,
      type: "earn",
      delta: bonus,
      method: "referral",
      reason: `referral:${triggerId}`,
      idempotencyKey: `referral:${triggerId}:${who}`, // une fois par passage déclencheur (verrou + referral_rewarded_at)
    });
  await grant(friendCard.id, "friend");
  const friendBalance = await applyDelta(tx, friendCard.id, bonus);

  const [sponsor] = await tx.select().from(cards).where(eq(cards.id, friend.referredByCardId)).for("update");
  if (sponsor && sponsor.status === "active") {
    await grant(sponsor.id, "sponsor");
    const sponsorBalance = await applyDelta(tx, sponsor.id, bonus);
    const reason = rewardJustUnlocked(sponsor.balance, sponsorBalance, sponsor.goal) ? "reward" : "referral";
    await enqueueOutbox(tx, "wallet.update", { cardId: sponsor.id, reason });
  }
  await tx.update(customers).set({ referralRewardedAt: sql`now()` }).where(eq(customers.id, friendCard.customerId));
  await tx.insert(auditLogs).values({
    merchantId: actor.merchantId,
    actor: actorLabel(actor),
    action: "referral.reward",
    target: `customer:${friendCard.customerId}`,
    metadata: { bonus, sponsorCard: sponsor?.status === "active" ? sponsor.id : null },
  });
  return { balance: friendBalance, bonus };
}

// Passage annulé : ses bonus de parrainage le sont aussi, et le filleul pourra les recevoir à son
// prochain vrai passage.
async function voidReferralBonusesWithinTx(tx: Tx, triggerId: string, staffId: string, friendCardId: string): Promise<void> {
  const bonuses = await tx
    .select({ id: transactions.id, cardId: transactions.cardId, delta: transactions.delta })
    .from(transactions)
    .where(and(eq(transactions.reason, `referral:${triggerId}`), eq(transactions.method, "referral"), isNull(transactions.voidedAt)));
  if (bonuses.length === 0) return;
  for (const bonus of bonuses) {
    if (bonus.cardId !== friendCardId) await tx.select({ id: cards.id }).from(cards).where(eq(cards.id, bonus.cardId)).for("update");
    await tx.update(transactions).set({ voidedAt: sql`now()`, voidedBy: staffId }).where(eq(transactions.id, bonus.id));
    await applyDelta(tx, bonus.cardId, -bonus.delta);
    if (bonus.cardId !== friendCardId) await enqueueOutbox(tx, "wallet.update", { cardId: bonus.cardId, reason: "void" });
  }
  await tx
    .update(customers)
    .set({ referralRewardedAt: null })
    .where(sql`${customers.id} = (SELECT customer_id FROM cards WHERE id = ${friendCardId})`);
}

export function earn(actor: TransactionActor, input: EarnInput): Promise<OperationResult> {
  return retryOnIdempotencyConflict(() => withMerchant(actor.merchantId, (tx) => earnWithinTx(tx, actor, input)));
}

// ---------------------------------------------------------------------
// 5.2 redeem — une récompense par programme, au coût cards.goal (décision MVP). Jamais hors ligne.
// ---------------------------------------------------------------------
export type RedeemInput = { cardToken: string; method: TxMethod };

export async function redeemWithinTx(tx: Tx, actor: TransactionActor, input: RedeemInput): Promise<OperationResult> {
  const replay = await findReplay(tx, actor.idempotencyKey);
  if (replay) return replay;

  const locked = await lockCardOrReplay(tx, { qrToken: input.cardToken }, actor.idempotencyKey);
  if (locked.replay) return locked.replay;
  const card = locked.card;
  if (!rewardAvailable(card)) throw new ApiError(409, "REWARD_NOT_AVAILABLE");

  const [row] = await tx
    .insert(transactions)
    .values({
      merchantId: actor.merchantId,
      storeId: actor.storeId,
      cardId: card.id,
      type: "redeem",
      delta: -card.goal,
      method: input.method,
      staffId: actor.staff?.id ?? null,
      deviceId: actor.deviceId,
      idempotencyKey: actor.idempotencyKey,
    })
    .returning({ id: transactions.id });
  if (!row) throw new Error("transaction non créée");

  await applyDelta(tx, card.id, -card.goal); // le surplus au-delà de l'objectif est conservé
  await touchCustomer(tx, card.customerId);
  await enqueueOutbox(tx, "wallet.update", { cardId: card.id, reason: "redeem" });
  return { transactionId: row.id, card: await cardView(tx, card.id), replay: false };
}

export function redeem(actor: TransactionActor, input: RedeemInput): Promise<OperationResult> {
  return retryOnIdempotencyConflict(() => withMerchant(actor.merchantId, (tx) => redeemWithinTx(tx, actor, input)));
}

// ---------------------------------------------------------------------
// 5.3 void — la ligne reste (journal immuable), seuls voided_at/voided_by sont renseignés.
// Le solde peut devenir négatif (décision 1A).
// ---------------------------------------------------------------------
export async function voidTransaction(actor: TransactionActor, input: { transactionId: string }): Promise<VoidResult> {
  const staff = actor.staff;
  if (!staff) throw new ApiError(403, "FORBIDDEN");

  return withMerchant(actor.merchantId, async (tx) => {
    const [target] = await tx
      .select({ cardId: transactions.cardId })
      .from(transactions)
      .where(eq(transactions.id, input.transactionId));
    if (!target) throw new ApiError(404, "TRANSACTION_NOT_FOUND");

    // Verrou de la carte d'abord (même ordre que earn/redeem), puis relecture de la transaction.
    const card = await lockActiveCard(tx, { id: target.cardId });

    const [previous] = await tx
      .select({ id: auditLogs.id })
      .from(auditLogs)
      .where(
        and(
          eq(auditLogs.action, "transaction.void"),
          eq(auditLogs.target, `transaction:${input.transactionId}`),
          sql`${auditLogs.metadata}->>'idempotencyKey' = ${actor.idempotencyKey}`,
        ),
      )
      .limit(1);
    if (previous) {
      return { transactionId: input.transactionId, voided: true, card: await cardView(tx, card.id), replay: true };
    }

    const [original] = await tx
      .select({
        type: transactions.type,
        delta: transactions.delta,
        staffId: transactions.staffId,
        voidedAt: transactions.voidedAt,
        tooOld: sql<boolean>`${transactions.createdAt} < now() - make_interval(mins => ${VOID_WINDOW_MINUTES})`,
      })
      .from(transactions)
      .where(eq(transactions.id, input.transactionId));
    if (!original) throw new ApiError(404, "TRANSACTION_NOT_FOUND");
    if (original.voidedAt) throw new ApiError(409, "ALREADY_VOIDED");
    if (staff.role === "staff") {
      if (original.staffId !== staff.id) throw new ApiError(403, "FORBIDDEN");
      if (original.tooOld) throw new ApiError(409, "VOID_WINDOW_EXPIRED");
    }

    await tx
      .update(transactions)
      .set({ voidedAt: sql`now()`, voidedBy: staff.id })
      .where(eq(transactions.id, input.transactionId));
    await applyDelta(tx, card.id, -original.delta);
    if (original.type === "earn") await voidReferralBonusesWithinTx(tx, input.transactionId, staff.id, card.id);
    await tx.insert(auditLogs).values({
      merchantId: actor.merchantId,
      actor: actorLabel(actor),
      action: "transaction.void",
      target: `transaction:${input.transactionId}`,
      metadata: { idempotencyKey: actor.idempotencyKey, type: original.type, delta: original.delta },
    });
    await enqueueOutbox(tx, "wallet.update", { cardId: card.id, reason: "void" });
    return { transactionId: input.transactionId, voided: true, card: await cardView(tx, card.id), replay: false };
  });
}

// ---------------------------------------------------------------------
// 5.4 adjust — correction manuelle (tableau de bord, owner/manager), raison obligatoire.
// ---------------------------------------------------------------------
export type AdjustActor = {
  merchantId: string;
  auditActor: string; // owner:<uuid> | staff:<uuid>
  staffId: string | null;
  idempotencyKey: string;
};

export async function adjust(
  actor: AdjustActor,
  input: { cardId: string; delta: number; reason: string },
): Promise<OperationResult> {
  const reason = input.reason.trim();
  if (reason.length < 5) {
    throw new ApiError(400, "INVALID_INPUT", { fields: [{ path: "reason", message: validationKey("reasonMin") }] });
  }
  if (!Number.isInteger(input.delta) || input.delta === 0) {
    throw new ApiError(400, "INVALID_INPUT", { fields: [{ path: "delta", message: validationKey("nonZeroInteger") }] });
  }

  return retryOnIdempotencyConflict(() =>
    withMerchant(actor.merchantId, async (tx) => {
      const replay = await findReplay(tx, actor.idempotencyKey);
      if (replay) return replay;

      const locked = await lockCardOrReplay(tx, { id: input.cardId }, actor.idempotencyKey);
      if (locked.replay) return locked.replay;
      const card = locked.card;
      const [row] = await tx
        .insert(transactions)
        .values({
          merchantId: actor.merchantId,
          cardId: card.id,
          type: "adjust",
          delta: input.delta,
          method: "dashboard",
          staffId: actor.staffId,
          idempotencyKey: actor.idempotencyKey,
          reason,
        })
        .returning({ id: transactions.id });
      if (!row) throw new Error("transaction non créée");

      await applyDelta(tx, card.id, input.delta);
      await tx.insert(auditLogs).values({
        merchantId: actor.merchantId,
        actor: actor.auditActor,
        action: "balance.adjust",
        target: `card:${card.id}`,
        metadata: { transactionId: row.id, delta: input.delta, reason },
      });
      await enqueueOutbox(tx, "wallet.update", { cardId: card.id, reason: "adjust" });
      return { transactionId: row.id, card: await cardView(tx, card.id), replay: false };
    }),
  );
}
