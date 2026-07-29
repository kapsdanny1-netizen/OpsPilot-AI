import { describe, it, expect } from "vitest";
import { cosineSimilarity } from "@/lib/ai/gateway";

describe("AI Gateway - Embeddings cosine similarity", () => {
  it("returns 1 for identical vectors", () => {
    const a = [1, 0, 0];
    const b = [1, 0, 0];
    expect(cosineSimilarity(a, b)).toBeCloseTo(1);
  });

  it("returns 0 for orthogonal", () => {
    const a = [1, 0];
    const b = [0, 1];
    expect(cosineSimilarity(a, b)).toBeCloseTo(0);
  });

  it("handles zero vectors", () => {
    expect(cosineSimilarity([0, 0, 0], [1, 2, 3])).toBe(0);
  });
});

describe("Encryption at rest", () => {
  it("encrypts and decrypts tokens", async () => {
    process.env.ENCRYPTION_KEY = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
    const { encryptToken, decryptToken } = await import("@/lib/encryption");
    const original = "ya29.a0AfH6SMB_example_google_token_with_refresh";
    const enc = encryptToken(original);
    expect(enc).not.toBe(original);
    expect(enc.split(":").length).toBe(3);
    const dec = decryptToken(enc);
    expect(dec).toBe(original);
  });
});
