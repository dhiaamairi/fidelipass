import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";

// CLAUDE.md règle 10 : aucun secret ni certificat ne doit pouvoir entrer dans Git.
function isIgnored(path: string): boolean {
  try {
    execFileSync("git", ["check-ignore", "--quiet", "--no-index", path], { stdio: "ignore" });
    return true;
  } catch (error) {
    // Code 1 = fichier non ignoré ; tout autre échec (git absent, pas de dépôt) doit faire échouer le test.
    if ((error as { status?: number }).status === 1) return false;
    throw error;
  }
}

describe(".gitignore", () => {
  it.each([".env", ".env.local", ".env.production", "apple-pass.pem", "pass.p12", "certs/wwdr.cer"])(
    "ignore %s",
    (path) => {
      expect(isIgnored(path)).toBe(true);
    },
  );

  it("garde .env.example dans Git", () => {
    expect(isIgnored(".env.example")).toBe(false);
  });
});
