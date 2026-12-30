import type {
  EmployeeReceiptItem,
  OwnerReceiptItem,
  ProductView,
  Receipt,
} from "./types";

/**
 * Normalize text for search: lowercase, trim, and strip accents/diacritics
 * so e.g. "soiree" matches "soirée" and "beaute" matches "Beauté".
 */
export function normalizeText(value: string): string {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/**
 * Bounded Levenshtein edit distance with early exit for fast typo tolerance.
 */
function editDistanceWithin(a: string, b: string, maxDist: number): number {
  if (Math.abs(a.length - b.length) > maxDist) return maxDist + 1;
  if (a === b) return 0;

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);

  for (let j = 0; j <= b.length; j++) prev[j] = j;

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(
        prev[j] + 1, // deletion
        curr[j - 1] + 1, // insertion
        prev[j - 1] + cost // substitution
      );
      if (curr[j] < rowMin) rowMin = curr[j];
    }
    if (rowMin > maxDist) return maxDist + 1;
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }

  return prev[b.length];
}

function scoreTokenAgainstText(token: string, normalizedText: string): number {
  if (!normalizedText) return 0;
  if (normalizedText === token) return 100;
  if (normalizedText.startsWith(token)) return 75;
  if (normalizedText.includes(token)) return 50;

  // Typo tolerance for tokens of 4+ characters
  if (token.length >= 4) {
    const maxDist = token.length >= 7 ? 2 : 1;
    const words = normalizedText.split(/[\s\-_/.,]+/);
    for (const word of words) {
      if (!word) continue;
      if (word.startsWith(token)) return 65;
      const dist = editDistanceWithin(token, word, maxDist);
      if (dist <= maxDist) {
        return 30 - dist * 8;
      }
    }
  }

  return 0;
}

/**
 * Smart multi-token, accent-insensitive, typo-tolerant product search
 * with relevance ranking (exact barcode/name > prefix > substring > fuzzy).
 */
export function searchProducts<T extends ProductView>(
  products: T[],
  query: string
): T[] {
  const normalizedQuery = normalizeText(query);
  if (!normalizedQuery) return products;

  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return products;

  const scored: Array<{ item: T; score: number }> = [];

  for (const p of products) {
    const barcode = normalizeText(p.barcode);
    const name = normalizeText(p.name);
    const size = normalizeText(p.size);
    const category = normalizeText(p.category);
    const description = normalizeText(p.description || "");
    const variantColors = normalizeText(
      (p.variants || []).map((v) => v.color).join(" ")
    );
    const variantSizes = normalizeText(
      (p.variants || []).map((v) => v.size).join(" ")
    );

    // Immediate top boost for exact barcode match
    if (barcode === normalizedQuery) {
      scored.push({ item: p, score: 1000 });
      continue;
    }

    let totalScore = 0;
    let allTokensMatched = true;

    for (const token of tokens) {
      const tokenBest = Math.max(
        scoreTokenAgainstText(token, barcode) * 1.4,
        scoreTokenAgainstText(token, name) * 1.3,
        scoreTokenAgainstText(token, size) * 1.2,
        scoreTokenAgainstText(token, variantSizes) * 1.2,
        scoreTokenAgainstText(token, variantColors) * 1.15,
        scoreTokenAgainstText(token, category) * 1.1,
        scoreTokenAgainstText(token, description) * 0.8
      );

      if (tokenBest <= 0) {
        allTokensMatched = false;
        break;
      }
      totalScore += tokenBest;
    }

    if (allTokensMatched) {
      scored.push({ item: p, score: totalScore });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.map((s) => s.item);
}

/**
 * Smart multi-token, accent-insensitive search for receipts
 * across receipt #, client name/phone, staff, and sold items.
 */
export function searchReceipts<
  T extends Receipt<EmployeeReceiptItem> | Receipt<OwnerReceiptItem>,
>(receipts: T[], query: string): T[] {
  const normalizedQuery = normalizeText(query);
  if (!normalizedQuery) return receipts;

  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return receipts;

  return receipts.filter((r) => {
    const searchable = [
      String(r.receiptNumber),
      `#${r.receiptNumber}`,
      normalizeText(r.clientName),
      normalizeText(r.clientPhone || ""),
      normalizeText(r.employeeName),
      ...r.items.flatMap((i) => [
        normalizeText(i.name),
        normalizeText(i.barcode),
        normalizeText(i.size),
        normalizeText(i.category),
      ]),
    ].join(" ");

    return tokens.every((token) => {
      if (searchable.includes(token)) return true;
      if (token.length >= 4) {
        const maxDist = token.length >= 7 ? 2 : 1;
        return searchable
          .split(/\s+/)
          .some((word) => editDistanceWithin(token, word, maxDist) <= maxDist);
      }
      return false;
    });
  });
}
