// Demandes de tampon par le QR du comptoir ou le présentoir NFC (dossier initial §5, « demande à
// confirmer ») : le client scanne le QR affiché par la tablette ou approche son téléphone du
// présentoir, une demande `pending` apparaît au comptoir, l'employé la valide (le tampon est créé
// comme un scan, mêmes règles) ou la refuse. Expire après 5 minutes.
// Le commerce vient toujours du cookie du client ou du jeton de l'appareil (CLAUDE.md règle 4).
import { and, asc, desc, eq, gt, isNull, sql } from "drizzle-orm";
import { ApiError } from "@/lib/api/errors";
import type { CustomerSession } from "@/lib/auth/customer";
import { touchDevice } from "@/lib/auth/device";
import { isUniqueViolation } from "@/lib/db/errors";
import { cards, checkinRequests, customers, devices, merchants, programs, stores, transactions } from "@/lib/db/schema";
import { withMerchant, type Tx } from "@/lib/db/tenant";
import { cardView, earn, earnWithinTx, type OperationResult, type TransactionActor } from "@/lib/loyalty/transactions";
import { assertCheckinAllowed, customerUrl, verifyNfcStandToken } from "./nfc";
import { counterQr, qrSlot, verifyCounterQr } from "./qr";

const IDEMPOTENCY_CONSTRAINT = "transactions_merchant_id_idempotency_key_key";

export type CheckinStatus = "pending" | "confirmed" | "rejected" | "expired";

// D'où vient la demande : QR du comptoir (jeton de 30 s) ou présentoir NFC (jeton fixe).
export type CheckinSource = { method: "counter_qr"; token: string } | { method: "nfc"; token: string };

// ---------------------------------------------------------------------
// Tablette : QR à afficher
// ---------------------------------------------------------------------
export async function currentCounterQr(merchantId: string, storeId: string) {
  return withMerchant(merchantId, async (tx) => {
    await assertCheckinAllowed(tx);
    const [merchant] = await tx.select({ slug: merchants.slug, name: merchants.name }).from(merchants);
    if (!merchant) throw new ApiError(404, "MERCHANT_NOT_FOUND");
    const qr = counterQr(storeId);
    // Chemin seulement : la tablette y ajoute sa propre adresse (même domaine que l'application).
    const path = `/q/${encodeURIComponent(merchant.slug)}?t=${qr.token}`;
    return { path, url: customerUrl(path), merchantName: merchant.name, expiresAt: qr.expiresAt.toISOString() };
  });
}

// ---------------------------------------------------------------------
// Client : scan du QR, puis suivi de sa demande
// ---------------------------------------------------------------------
function statusOf(row: { status: (typeof checkinRequests.$inferSelect)["status"]; expired: boolean }): CheckinStatus {
  return row.status === "pending" && row.expired ? "expired" : row.status;
}

type VerifiedSource = { method: "counter_qr"; storeId: string; slot: number } | { method: "nfc"; deviceId: string };

// Jeton faux ou trop ancien : refusé avant d'ouvrir une transaction.
function verifySource(source: CheckinSource): VerifiedSource {
  if (source.method === "counter_qr") {
    const qr = verifyCounterQr(source.token);
    if (!qr) throw new ApiError(400, "QR_INVALID");
    return { method: "counter_qr", ...qr };
  }
  const deviceId = verifyNfcStandToken(source.token);
  if (!deviceId) throw new ApiError(400, "NFC_TAG_INVALID");
  return { method: "nfc", deviceId };
}

// Boutique et créneau de la demande. Une boutique ou un présentoir invisible sous la RLS vient d'un
// autre commerce, où ce client n'a pas de carte (son cookie vient d'ailleurs) : la page lui propose
// de s'inscrire. Le présentoir n'a pas de créneau à lui : celui de l'heure du passage (deux contacts
// dans les mêmes 30 s donnent la même demande).
async function storeAndSlot(tx: Tx, source: VerifiedSource): Promise<{ storeId: string; slot: number }> {
  if (source.method === "counter_qr") {
    const [store] = await tx.select({ id: stores.id }).from(stores).where(eq(stores.id, source.storeId));
    if (!store) throw new ApiError(404, "CARD_NOT_FOUND");
    return source;
  }
  const [stand] = await tx
    .select({ storeId: devices.storeId, kind: devices.kind, revokedAt: devices.revokedAt })
    .from(devices)
    .where(eq(devices.id, source.deviceId));
  if (!stand) throw new ApiError(404, "CARD_NOT_FOUND");
  // Présentoir désactivé par le patron (autocollant perdu, lien recopié) : il ne sert plus.
  if (stand.kind !== "nfc_stand" || stand.revokedAt) throw new ApiError(400, "NFC_TAG_INVALID");
  await touchDevice(tx, source.deviceId); // « dernière activité » du présentoir dans le tableau de bord
  return { storeId: stand.storeId, slot: qrSlot() };
}

export async function createCheckin(session: CustomerSession, source: CheckinSource): Promise<{ requestId: string; status: CheckinStatus }> {
  const verified = verifySource(source);
  return withMerchant(session.merchantId, async (tx) => {
    await assertCheckinAllowed(tx);
    const qr = await storeAndSlot(tx, verified);
    const [card] = await tx
      .select({ id: cards.id })
      .from(cards)
      .innerJoin(customers, eq(customers.id, cards.customerId))
      .where(and(eq(cards.customerId, session.customerId), eq(cards.status, "active"), isNull(customers.deletedAt)))
      .orderBy(desc(cards.createdAt))
      .limit(1);
    if (!card) throw new ApiError(404, "CARD_NOT_FOUND");

    // Une demande en attente suffit : rescanner (ou recharger la page) ne crée pas de doublon.
    const [pending] = await tx
      .select({ id: checkinRequests.id })
      .from(checkinRequests)
      .where(
        and(
          eq(checkinRequests.cardId, card.id),
          eq(checkinRequests.storeId, qr.storeId),
          eq(checkinRequests.status, "pending"),
          gt(checkinRequests.expiresAt, sql`now()`),
        ),
      )
      .limit(1);
    if (pending) return { requestId: pending.id, status: "pending" as const };

    const inserted = await tx
      .insert(checkinRequests)
      .values({ merchantId: session.merchantId, storeId: qr.storeId, cardId: card.id, method: source.method, qrSlot: qr.slot })
      .onConflictDoNothing()
      .returning({ id: checkinRequests.id });
    if (inserted[0]) return { requestId: inserted[0].id, status: "pending" as const };
    // Même QR (ou même créneau au présentoir) déjà utilisé par cette carte. Envoi en double (page
    // rechargée, deux requêtes à la fois) : on renvoie la demande en attente. Déjà traitée : une
    // seule demande par QR (dossier initial §16) ; au présentoir, réessayer au créneau suivant.
    const [same] = await tx
      .select({ id: checkinRequests.id, status: checkinRequests.status, expired: sql<boolean>`${checkinRequests.expiresAt} <= now()` })
      .from(checkinRequests)
      .where(and(eq(checkinRequests.cardId, card.id), eq(checkinRequests.qrSlot, qr.slot)));
    if (same && same.status === "pending" && !same.expired) return { requestId: same.id, status: "pending" as const };
    throw new ApiError(409, source.method === "counter_qr" ? "QR_ALREADY_USED" : "CHECKIN_TOO_SOON");
  });
}

export async function checkinStatus(session: CustomerSession, requestId: string) {
  return withMerchant(session.merchantId, async (tx) => {
    const [row] = await tx
      .select({
        status: checkinRequests.status,
        expired: sql<boolean>`${checkinRequests.expiresAt} <= now()`,
        cardId: cards.id,
        balance: cards.balance,
        goal: cards.goal,
        type: programs.type,
        rewardLabel: programs.rewardLabel,
        merchantName: merchants.name,
        delta: transactions.delta,
      })
      .from(checkinRequests)
      .innerJoin(cards, eq(cards.id, checkinRequests.cardId))
      .innerJoin(programs, eq(programs.id, cards.programId))
      .innerJoin(merchants, eq(merchants.id, cards.merchantId))
      .leftJoin(transactions, eq(transactions.id, checkinRequests.transactionId))
      .where(and(eq(checkinRequests.id, requestId), eq(cards.customerId, session.customerId)));
    if (!row) throw new ApiError(404, "REQUEST_NOT_FOUND");
    return {
      status: statusOf(row),
      cardId: row.cardId,
      merchantName: row.merchantName,
      card: { balance: row.balance, goal: row.goal, type: row.type, rewardLabel: row.rewardLabel, rewardAvailable: row.balance >= row.goal },
      delta: row.delta,
    };
  });
}

// ---------------------------------------------------------------------
// Tablette : demandes en attente, validation, refus
// ---------------------------------------------------------------------
export async function listCheckinRequests(merchantId: string, storeId: string) {
  return withMerchant(merchantId, async (tx) => {
    const rows = await tx
      .select({
        id: checkinRequests.id,
        createdAt: checkinRequests.createdAt,
        expiresAt: checkinRequests.expiresAt,
        firstName: customers.firstName,
        balance: cards.balance,
        goal: cards.goal,
        programType: programs.type,
        rewardLabel: programs.rewardLabel,
      })
      .from(checkinRequests)
      .innerJoin(cards, eq(cards.id, checkinRequests.cardId))
      .innerJoin(customers, eq(customers.id, cards.customerId))
      .innerJoin(programs, eq(programs.id, cards.programId))
      .where(and(eq(checkinRequests.storeId, storeId), eq(checkinRequests.status, "pending"), gt(checkinRequests.expiresAt, sql`now()`)))
      .orderBy(asc(checkinRequests.createdAt))
      .limit(20);
    return { requests: rows.map((r) => ({ ...r, rewardAvailable: r.balance >= r.goal })) };
  });
}

type StaffActor = TransactionActor & { staff: { id: string; role: "owner" | "manager" | "staff" } };

async function lockRequest(tx: Tx, requestId: string, storeId: string | null) {
  const [request] = await tx
    .select({
      id: checkinRequests.id,
      cardId: checkinRequests.cardId,
      method: checkinRequests.method,
      status: checkinRequests.status,
      storeId: checkinRequests.storeId,
      expired: sql<boolean>`${checkinRequests.expiresAt} <= now()`,
    })
    .from(checkinRequests)
    .where(eq(checkinRequests.id, requestId))
    .for("update");
  // Une tablette ne traite que les demandes de sa boutique.
  if (!request || (storeId !== null && request.storeId !== storeId)) throw new ApiError(404, "REQUEST_NOT_FOUND");
  return request;
}

// Validation = tampon (ou points) comme un scan de la carte, dans la même transaction que la demande.
// Rejouer la même clé d'idempotence renvoie la même réponse ; une autre clé sur une demande déjà
// traitée est refusée (REQUEST_NOT_PENDING).
export async function confirmCheckin(actor: StaffActor, requestId: string, amount?: number): Promise<OperationResult> {
  const run = () =>
    withMerchant(actor.merchantId, async (tx) => {
      const request = await lockRequest(tx, requestId, actor.storeId);
      if (request.status !== "pending") {
        const [replay] = await tx
          .select({ id: transactions.id, cardId: transactions.cardId })
          .from(transactions)
          .where(eq(transactions.idempotencyKey, actor.idempotencyKey));
        if (request.status === "confirmed" && replay) return { transactionId: replay.id, card: await cardView(tx, replay.cardId), replay: true };
        throw new ApiError(409, "REQUEST_NOT_PENDING");
      }
      if (request.expired) throw new ApiError(409, "REQUEST_EXPIRED");
      const [card] = await tx.select({ qrToken: cards.qrToken }).from(cards).where(eq(cards.id, request.cardId));
      if (!card) throw new ApiError(404, "CARD_NOT_FOUND");
      // Le tampon garde l'origine de la demande (QR du comptoir ou présentoir NFC) pour l'historique.
      const result = await earnWithinTx(tx, actor, { cardToken: card.qrToken, amount, method: request.method });
      await tx
        .update(checkinRequests)
        .set({ status: "confirmed", resolvedBy: actor.staff.id, resolvedAt: sql`now()`, transactionId: result.transactionId })
        .where(eq(checkinRequests.id, requestId));
      return result;
    });
  try {
    return await run();
  } catch (error) {
    // Deux validations simultanées avec la même clé : la seconde rejoue la première.
    if (isUniqueViolation(error, IDEMPOTENCY_CONSTRAINT)) return run();
    throw error;
  }
}

export async function rejectCheckin(actor: { merchantId: string; storeId: string; staffId: string }, requestId: string): Promise<{ status: "rejected" }> {
  return withMerchant(actor.merchantId, async (tx) => {
    const request = await lockRequest(tx, requestId, actor.storeId);
    if (request.status === "rejected") return { status: "rejected" as const };
    if (request.status !== "pending") throw new ApiError(409, "REQUEST_NOT_PENDING");
    await tx
      .update(checkinRequests)
      .set({ status: "rejected", resolvedBy: actor.staffId, resolvedAt: sql`now()` })
      .where(eq(checkinRequests.id, requestId));
    return { status: "rejected" as const };
  });
}

// ---------------------------------------------------------------------
// Hors ligne (dossier initial §20) : tampons gardés par la tablette pendant une coupure, envoyés au
// retour du réseau. Chaque opération garde sa clé d'idempotence : jamais comptée deux fois, même si
// la première tentative avait atteint le serveur. Le serveur revérifie tout (délai, plafond).
// ---------------------------------------------------------------------
export type OfflineOperation = { idempotencyKey: string; cardToken: string; amount?: number; method: "scan" | "phone" | "scanner_usb" | "nfc" };
export type SyncResult =
  | { idempotencyKey: string; status: "accepted" | "duplicate"; card: OperationResult["card"] }
  | { idempotencyKey: string; status: "rejected"; code: string };

export async function syncOfflineOperations(actor: Omit<TransactionActor, "idempotencyKey">, operations: OfflineOperation[]): Promise<{ results: SyncResult[] }> {
  const results: SyncResult[] = [];
  for (const op of operations) {
    try {
      const result = await earn({ ...actor, idempotencyKey: op.idempotencyKey }, { cardToken: op.cardToken, amount: op.amount, method: op.method });
      results.push({ idempotencyKey: op.idempotencyKey, status: result.replay ? "duplicate" : "accepted", card: result.card });
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      results.push({ idempotencyKey: op.idempotencyKey, status: "rejected", code: error.code });
    }
  }
  return { results };
}
