// Carte web installée et notifications web : fonctions pures (adresses autorisées, contenu,
// jeton de reprise après le « # »).
import { describe, expect, it } from "vitest";
import { resumeHash, resumeTokenFromHash, urlBase64ToUint8Array } from "@/lib/client/card-app";
import { isAllowedPushEndpoint, pushPayload, pushTopic } from "@/lib/notify/web-push";

describe("notifications web", () => {
  it("n'envoie qu'aux services de notifications des navigateurs, en https sans port", () => {
    expect(isAllowedPushEndpoint("https://fcm.googleapis.com/fcm/send/abc")).toBe(true);
    expect(isAllowedPushEndpoint("https://web.push.apple.com/QGx")).toBe(true);
    expect(isAllowedPushEndpoint("https://updates.push.services.mozilla.com/wpush/v2/x")).toBe(true);
    expect(isAllowedPushEndpoint("https://wns2-par02p.notify.windows.com/w/?token=x")).toBe(true);
    for (const bad of [
      "http://fcm.googleapis.com/fcm/send/abc",
      "https://fcm.googleapis.com:444/x",
      "https://fcm.googleapis.com.evil.example/x",
      "https://evilpush.services.mozilla.com.example/x",
      "https://localhost/x",
      "https://169.254.169.254/latest",
      "pas une adresse",
    ]) {
      expect(isAllowedPushEndpoint(bad), bad).toBe(false);
    }
  });

  it("regroupement : 32 caractères au plus de l'alphabet base64 URL", () => {
    expect(pushTopic("campaign-0b7f1c2e-1111-4222-8333-944455556666")).toBe("campaign-0b7f1c2e-1111-4222-8333");
    expect(pushTopic("near reward!")).toBe("near-reward-");
  });

  it("contenu : le commerce en titre, le message en texte, la carte à ouvrir", () => {
    expect(JSON.parse(pushPayload("c1", "Barbier", { header: "Presque là !", body: "Plus qu'un tampon", tag: "near_reward" }))).toEqual({
      title: "Barbier",
      body: "Presque là !\nPlus qu'un tampon",
      tag: "near_reward",
      url: "/c/c1",
    });
  });

  it("clé publique VAPID en octets", () => {
    expect([...urlBase64ToUint8Array("AQID_-8")]).toEqual([1, 2, 3, 255, 239]);
  });
});

describe("jeton de reprise après le #", () => {
  it("aller-retour, et rien d'autre n'est accepté", () => {
    expect(resumeTokenFromHash(resumeHash("abc.def-ghi_jkl"))).toBe("abc.def-ghi_jkl");
    expect(resumeTokenFromHash("")).toBeNull();
    expect(resumeTokenFromHash("#autre=1")).toBeNull();
    expect(resumeTokenFromHash(`#k=${"a".repeat(1001)}`)).toBeNull();
  });
});
