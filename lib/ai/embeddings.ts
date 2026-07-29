import { embed, cosineSimilarity } from "./gateway";

export async function findSimilarTasks(params: {
  candidateTitle: string;
  existingTasks: { id: string; title: string; description?: string | null }[];
  orgId: string;
  threshold?: number;
}): Promise<{ similar: { id: string; score: number }[]; isDuplicate: boolean }> {
  const { candidateTitle, existingTasks, orgId, threshold = 0.85 } = params;

  if (existingTasks.length === 0) return { similar: [], isDuplicate: false };

  // Simple string similarity fallback if embeddings produce zero vectors
  function jaccard(a: string, b: string): number {
    const setA = new Set(a.toLowerCase().split(/\W+/));
    const setB = new Set(b.toLowerCase().split(/\W+/));
    const intersection = [...setA].filter((x) => setB.has(x)).length;
    const union = new Set([...setA, ...setB]).size;
    return union === 0 ? 0 : intersection / union;
  }

  try {
    const texts = [candidateTitle, ...existingTasks.map((t) => `${t.title} ${t.description || ""}`.slice(0, 1000))];
    const embeddings = await embed({ input: texts, orgId });
    const candidateEmb = embeddings[0];
    const hasRealEmbeddings = candidateEmb.some((v) => v !== 0);

    if (!hasRealEmbeddings) {
      // fallback to jaccard
      const similar = existingTasks
        .map((t) => ({
          id: t.id,
          score: jaccard(candidateTitle, t.title),
        }))
        .filter((s) => s.score >= threshold);
      return { similar, isDuplicate: similar.length > 0 };
    }

    const similar = existingTasks
      .map((t, idx) => ({
        id: t.id,
        score: cosineSimilarity(candidateEmb, embeddings[idx + 1]),
      }))
      .filter((s) => s.score >= threshold)
      .sort((a, b) => b.score - a.score);

    return { similar, isDuplicate: similar.length > 0 };
  } catch (e) {
    console.warn("Embedding similarity failed, using jaccard fallback", e);
    const similar = existingTasks
      .map((t) => ({
        id: t.id,
        score: jaccard(candidateTitle, t.title),
      }))
      .filter((s) => s.score >= threshold);
    return { similar, isDuplicate: similar.length > 0 };
  }
}
