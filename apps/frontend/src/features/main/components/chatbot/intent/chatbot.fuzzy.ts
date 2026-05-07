import { normalizeForFuzzy } from "@/features/main/components/chatbot/intent/chatbot.text-normalizer";

export type FuzzyCandidate<T> = {
  label: string;
  value: T;
  aliases?: string[];
};

export type FuzzyMatch<T> = {
  candidate: FuzzyCandidate<T>;
  matchedText: string;
  score: number;
};

export function levenshtein(a: string, b: string) {
  const dp = Array.from({ length: a.length + 1 }, () =>
    Array.from({ length: b.length + 1 }, () => 0),
  );

  for (let i = 0; i <= a.length; i += 1) dp[i][0] = i;
  for (let j = 0; j <= b.length; j += 1) dp[0][j] = j;

  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost,
      );
    }
  }

  return dp[a.length][b.length];
}

export function levenshteinSimilarity(a: string, b: string) {
  if (!a && !b) return 1;
  if (!a || !b) return 0;

  return 1 - levenshtein(a, b) / Math.max(a.length, b.length);
}

function makeNgrams(input: string, n: number) {
  const result = new Set<string>();

  if (input.length < n) {
    if (input) result.add(input);
    return result;
  }

  for (let i = 0; i <= input.length - n; i += 1) {
    result.add(input.slice(i, i + n));
  }

  return result;
}

function jaccardSimilarity(left: Set<string>, right: Set<string>) {
  if (left.size === 0 && right.size === 0) return 1;
  if (left.size === 0 || right.size === 0) return 0;

  let intersection = 0;
  for (const item of left) {
    if (right.has(item)) intersection += 1;
  }

  return intersection / (left.size + right.size - intersection);
}

function ngramSimilarity(a: string, b: string, n: number) {
  return jaccardSimilarity(makeNgrams(a, n), makeNgrams(b, n));
}

export function fuzzyScore(input: string, target: string) {
  const source = normalizeForFuzzy(input);
  const dest = normalizeForFuzzy(target);

  if (!source || !dest) return 0;
  if (source === dest) return 1;
  if (source.includes(dest) || dest.includes(source)) return 0.92;

  const lev = levenshteinSimilarity(source, dest);
  if (source.length <= 6 || dest.length <= 6) {
    return lev;
  }

  const bigram = ngramSimilarity(source, dest, 2);
  const trigram = ngramSimilarity(source, dest, 3);
  return lev * 0.45 + bigram * 0.35 + trigram * 0.2;
}

export function fuzzyBestMatch<T>(
  input: string,
  candidates: FuzzyCandidate<T>[],
  threshold: number,
): FuzzyMatch<T> | null {
  let best: FuzzyMatch<T> | null = null;

  for (const candidate of candidates) {
    const texts = [candidate.label, ...(candidate.aliases ?? [])];
    for (const text of texts) {
      const score = fuzzyScore(input, text);

      if (!best || score > best.score) {
        best = {
          candidate,
          matchedText: text,
          score,
        };
      }
    }
  }

  if (!best || best.score < threshold) {
    return null;
  }

  return best;
}
