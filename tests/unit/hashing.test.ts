import { describe, expect, it } from "vitest";
import { hashPin, sha256Hex, verifyPin } from "@/lib/auth/hashing";

describe("sha256Hex", () => {
  it("correspond au vecteur de test officiel", () => {
    expect(sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
});

describe("PIN (argon2id)", () => {
  it("hache en argon2id, sans le PIN en clair, avec un sel différent à chaque fois", async () => {
    const first = await hashPin("1234");
    const second = await hashPin("1234");
    expect(first.startsWith("$argon2id$")).toBe(true);
    expect(first).not.toContain("1234");
    expect(first).not.toBe(second);
  });

  it("vérifie le bon PIN et refuse un mauvais", async () => {
    const pinHash = await hashPin("5678");
    expect(await verifyPin(pinHash, "5678")).toBe(true);
    expect(await verifyPin(pinHash, "5679")).toBe(false);
  });
});
