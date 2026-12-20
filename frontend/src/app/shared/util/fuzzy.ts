import uFuzzy from "@leeoniya/ufuzzy";

/** One fuzzy matcher for the whole app; uFuzzy holds no per-search state. */
const matcher = new uFuzzy({ intraMode: 1 });

/** How many needle terms uFuzzy permutes to match out of order (3! = 6 orders). */
const OUT_OF_ORDER_TERMS = 3;

/** Indexes of the haystack entries matching `needle`, best match first; none for a blank or unmatched needle. */
export function fuzzyRank(haystack: string[], needle: string): number[] {
  const text = needle.trim();
  if (text === "") return [];
  const [idxs, , order] = matcher.search(haystack, text, OUT_OF_ORDER_TERMS);
  if (idxs === null) return [];
  return order === null
    ? idxs
    : order.flatMap((i) => {
        const index = idxs[i];
        return index === undefined ? [] : [index];
      });
}
