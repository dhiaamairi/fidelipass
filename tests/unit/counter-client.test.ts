// Comptoir côté navigateur : lecture du QR, bouton « Annuler », libellés, stockage des jetons.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { canVoid, counterApi, deviceStore, operationLabel, parseCardCode, staffStore, timeLabel, VOID_WINDOW_MS } from "@/lib/client/counter";
import { translator } from "@/lib/i18n/catalog";

const common = translator("fr", "common");

const TOKEN = "AbCdEfGhIjKlMnOpQrStUv";

describe("parseCardCode", () => {
  it("accepte le contenu du QR (« fp:… ») et le jeton seul (douchette)", () => {
    expect(parseCardCode(`fp:${TOKEN}`)).toBe(TOKEN);
    expect(parseCardCode(`  ${TOKEN}\n`)).toBe(TOKEN);
  });

  it("refuse un QR qui n'est pas une carte", () => {
    expect(parseCardCode("https://exemple.fr/promo")).toBeNull();
    expect(parseCardCode("fp:court")).toBeNull();
    expect(parseCardCode("")).toBeNull();
  });
});

describe("canVoid", () => {
  const now = Date.parse("2026-10-12T10:00:00Z");
  const at = (msAgo: number) => new Date(now - msAgo).toISOString();
  const lina = { id: "staff-lina", role: "staff" as const };
  const mine = (msAgo: number, extra: { type?: string; voided?: boolean } = {}) => ({
    type: "earn",
    voided: false,
    createdAt: at(msAgo),
    staffId: lina.id,
    ...extra,
  });

  it("employé : ses propres opérations, dans les 5 minutes", () => {
    expect(canVoid(mine(60_000), lina, now)).toBe(true);
    expect(canVoid(mine(VOID_WINDOW_MS + 1000), lina, now)).toBe(false);
  });

  it("employé : jamais l'opération d'un collègue ni le tampon de bienvenue (sans auteur)", () => {
    expect(canVoid({ ...mine(0), staffId: "staff-sami" }, lina, now)).toBe(false);
    expect(canVoid({ ...mine(0), staffId: null }, lina, now)).toBe(false);
  });

  it("manager et patron : toutes les opérations, sans limite de temps", () => {
    expect(canVoid({ ...mine(86_400_000, { type: "redeem" }), staffId: "staff-sami" }, { id: "m", role: "manager" }, now)).toBe(true);
    expect(canVoid({ ...mine(86_400_000), staffId: null }, { id: "o", role: "owner" }, now)).toBe(true);
  });

  it("jamais une opération déjà annulée ni une correction du patron", () => {
    expect(canVoid(mine(0, { voided: true }), { id: "o", role: "owner" }, now)).toBe(false);
    expect(canVoid(mine(0, { type: "adjust" }), { id: "o", role: "owner" }, now)).toBe(false);
  });
});

describe("operationLabel", () => {
  it("décrit tampons, points, récompense et correction", () => {
    expect(operationLabel({ type: "earn", delta: 1 }, "stamps", common)).toBe("+1 tampon");
    expect(operationLabel({ type: "earn", delta: 12 }, "points", common)).toBe("+12 points");
    expect(operationLabel({ type: "redeem", delta: -10 }, "stamps", common)).toBe("Récompense utilisée");
    expect(operationLabel({ type: "adjust", delta: -2 }, "stamps", common)).toBe("Correction −2 tampons");
    expect(operationLabel({ type: "adjust", delta: -2 }, "stamps", translator("it", "common"))).toBe("Correzione −2 timbri");
  });
});

describe("timeLabel", () => {
  const now = Date.parse("2026-10-12T10:00:00Z");
  it("relatif pendant une heure, puis date et heure de Paris", () => {
    expect(timeLabel(new Date(now - 20_000).toISOString(), common, now)).toBe("à l'instant");
    expect(timeLabel(new Date(now - 7 * 60_000).toISOString(), common, now)).toBe("il y a 7 min");
    expect(timeLabel("2026-10-11T16:05:00Z", common, now)).toBe("11/10/2026 18:05");
    expect(timeLabel(new Date(now - 7 * 60_000).toISOString(), translator("nl", "common"), now)).toBe("7 min geleden");
  });
});

describe("stockage et en-têtes du comptoir", () => {
  const memory = new Map<string, string>();
  beforeEach(() => {
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => void memory.set(key, value),
      removeItem: (key: string) => void memory.delete(key),
    });
  });
  afterEach(() => {
    memory.clear();
    vi.unstubAllGlobals();
  });

  const session = (expiresAt: string) => ({ sessionToken: "s3ss10n", expiresAt, staff: { id: "1", name: "Lina", role: "staff" as const } });

  it("ignore une session employé expirée", () => {
    staffStore.set(session("2026-10-12T09:00:00Z"));
    expect(staffStore.get(Date.parse("2026-10-12T10:00:00Z"))).toBeNull();
    staffStore.set(session("2026-10-12T18:00:00Z"));
    expect(staffStore.get(Date.parse("2026-10-12T10:00:00Z"))?.staff.name).toBe("Lina");
  });

  it("oublier l'appareil efface aussi la session employé", () => {
    deviceStore.set("d3v1c3");
    staffStore.set(session("2999-01-01T00:00:00Z"));
    deviceStore.clear();
    expect(deviceStore.get()).toBeNull();
    expect(staffStore.get()).toBeNull();
  });

  it("envoie jeton d'appareil, session employé et clé d'idempotence", async () => {
    deviceStore.set("d3v1c3");
    staffStore.set(session("2999-01-01T00:00:00Z"));
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await counterApi("/api/v1/counter/transactions", { method: "POST", body: { cardToken: TOKEN }, idempotencyKey: "k-1" });

    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.headers).toMatchObject({ authorization: "Bearer d3v1c3", "x-staff-session": "s3ss10n", "idempotency-key": "k-1" });
  });
});
