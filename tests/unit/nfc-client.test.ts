// Web NFC côté navigateur : décodage des étiquettes, lien du présentoir, contenu écrit, erreurs.
import { describe, expect, it } from "vitest";
import { parseCardCode } from "@/lib/client/counter";
import { cardTagRecords, nfcErrorKind, nfcSupported, recordText, standPathFromTag, standTagRecords, writeNfcTag } from "@/lib/client/nfc";

const TOKEN = "AbCdEfGhIjKlMnOpQrStUv";
const STAND = "AAAAAAAAAAAAAAAAAAAAAA.BBBBBBBBBBBBBBBBBBBBBB";
const view = (text: string) => new DataView(new TextEncoder().encode(text).buffer);

describe("recordText", () => {
  it("lien, texte et texte MIME ; le reste est ignoré", () => {
    expect(recordText({ recordType: "url", data: view("https://fidelipass.app/q/barbier?n=x") })).toBe("https://fidelipass.app/q/barbier?n=x");
    expect(recordText({ recordType: "text", encoding: "utf-8", data: view(`fp:${TOKEN}`) })).toBe(`fp:${TOKEN}`);
    expect(recordText({ recordType: "mime", mediaType: "text/plain", data: view("bonjour") })).toBe("bonjour");
    expect(recordText({ recordType: "mime", mediaType: "image/png", data: view("png") })).toBeNull();
    expect(recordText({ recordType: "smart-poster", data: view("x") })).toBeNull();
    expect(recordText({ recordType: "empty" })).toBeNull();
    expect(recordText({ recordType: "text", encoding: "inconnu", data: view("x") })).toBeNull();
  });
});

describe("contenu écrit", () => {
  it("carte du client : le même contenu que son QR, relu par le comptoir", () => {
    const [record] = cardTagRecords(TOKEN);
    expect(record).toEqual({ recordType: "text", data: `fp:${TOKEN}` });
    expect(parseCardCode(record?.data ?? "")).toBe(TOKEN);
  });

  it("présentoir : le lien complet", () => {
    expect(standTagRecords("https://fidelipass.app/q/barbier?n=x")).toEqual([{ recordType: "url", data: "https://fidelipass.app/q/barbier?n=x" }]);
  });
});

describe("standPathFromTag", () => {
  it("garde le chemin du présentoir, quel que soit le domaine écrit sur l'étiquette", () => {
    expect(standPathFromTag([`https://fidelipass.app/q/barbier-demo?n=${STAND}`])).toBe(`/q/barbier-demo?n=${STAND}`);
    expect(standPathFromTag(["texte quelconque", `https://autre.exemple/en/q/snack?n=${STAND}`])).toBe(`/en/q/snack?n=${STAND}`);
  });

  it("refuse ce qui n'est pas un présentoir FidéliPass", () => {
    expect(standPathFromTag([])).toBeNull();
    expect(standPathFromTag([`fp:${TOKEN}`])).toBeNull(); // carte d'un client
    expect(standPathFromTag(["https://fidelipass.app/q/barbier?t=abc.1.sig"])).toBeNull(); // QR du comptoir, périmé sur une étiquette
    expect(standPathFromTag([`https://fidelipass.app/c/123?n=${STAND}`])).toBeNull();
    expect(standPathFromTag(["https://fidelipass.app/q/barbier?n=%3Cscript%3E"])).toBeNull();
    expect(standPathFromTag(["javascript:alert(1)"])).toBeNull();
  });
});

describe("erreurs Web NFC", () => {
  it("par nom d'erreur du navigateur", () => {
    expect(nfcErrorKind(new DOMException("", "NotAllowedError"))).toBe("denied");
    expect(nfcErrorKind(new DOMException("", "NotReadableError"))).toBe("disabled");
    expect(nfcErrorKind(new DOMException("", "NotSupportedError"))).toBe("unsupported");
    expect(nfcErrorKind(new DOMException("", "AbortError"))).toBe("aborted");
    expect(nfcErrorKind(new DOMException("", "NetworkError"))).toBe("io");
    expect(nfcErrorKind(new Error("autre"))).toBe("failed");
    expect(nfcErrorKind("texte")).toBe("failed");
  });

  it("sans Web NFC (iPhone, ordinateur, serveur) : rien n'est proposé, l'écriture refuse", async () => {
    expect(nfcSupported()).toBe(false);
    await expect(writeNfcTag(cardTagRecords(TOKEN))).rejects.toMatchObject({ name: "NotSupportedError" });
  });
});
