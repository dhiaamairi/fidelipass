import { describe, expect, it, vi } from "vitest";
import { setupTestDatabase } from "../helpers/db";

// connection() n'existe que dans une vraie requête Next.js.
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  connection: vi.fn(async () => {}),
}));

const { GET } = await import("@/app/api/health/route");

setupTestDatabase();

describe("GET /api/health", () => {
  it("interroge la base et renvoie l'heure du serveur", async () => {
    const response = await GET();
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(body.ok).toBe(true);
    expect(Math.abs(new Date(body.time).getTime() - Date.now())).toBeLessThan(60_000);
  });
});
