import { splitLines } from "./diffEngine";

export interface SetCompareOptions {
  trim?: boolean;
  ignoreEmpty?: boolean;
  ignoreCase?: boolean;
}

export interface SetEntry {
  /** First-seen original text of this item */
  text: string;
  /** Times the item appears in its own list */
  count: number;
}

export interface SetCompareResult {
  onlyA: SetEntry[];
  onlyB: SetEntry[];
  common: SetEntry[];
  /** Items repeated within A (count > 1) */
  dupA: SetEntry[];
  /** Items repeated within B (count > 1) */
  dupB: SetEntry[];
  totalA: number;
  totalB: number;
  uniqueA: number;
  uniqueB: number;
}

function normalize(line: string, opts: SetCompareOptions): string {
  let s = line;
  if (opts.trim) s = s.trim();
  if (opts.ignoreCase) s = s.toLowerCase();
  return s;
}

/** Builds an insertion-ordered map: normalized key -> entry. */
function buildMap(text: string, opts: SetCompareOptions): { map: Map<string, SetEntry>; total: number } {
  const map = new Map<string, SetEntry>();
  let total = 0;
  for (const raw of splitLines(text)) {
    const display = opts.trim ? raw.trim() : raw;
    if (opts.ignoreEmpty && display.trim() === "") continue;
    total++;
    const key = normalize(raw, opts);
    const existing = map.get(key);
    if (existing) existing.count++;
    else map.set(key, { text: display, count: 1 });
  }
  return { map, total };
}

/**
 * Order-independent comparison: treats each line as a set element.
 * Result lists keep the order of first appearance.
 */
export function computeSetCompare(
  textA: string,
  textB: string,
  opts: SetCompareOptions = {},
): SetCompareResult {
  const a = buildMap(textA, opts);
  const b = buildMap(textB, opts);

  const onlyA: SetEntry[] = [];
  const common: SetEntry[] = [];
  const onlyB: SetEntry[] = [];

  for (const [key, entry] of a.map) {
    if (b.map.has(key)) common.push(entry);
    else onlyA.push(entry);
  }
  for (const [key, entry] of b.map) {
    if (!a.map.has(key)) onlyB.push(entry);
  }

  return {
    onlyA,
    onlyB,
    common,
    dupA: [...a.map.values()].filter((e) => e.count > 1),
    dupB: [...b.map.values()].filter((e) => e.count > 1),
    totalA: a.total,
    totalB: b.total,
    uniqueA: a.map.size,
    uniqueB: b.map.size,
  };
}

/** Natural (numeric-aware) line sort, e.g. "id2" < "id10". Empty lines are dropped. */
export function sortLinesText(text: string, direction: "asc" | "desc" = "asc"): string {
  if (!text) return text;
  const nonEmpty = splitLines(text).filter((l) => l.trim() !== "");
  const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
  nonEmpty.sort((x, y) => collator.compare(x, y) || (x < y ? -1 : x > y ? 1 : 0));
  if (direction === "desc") nonEmpty.reverse();
  return nonEmpty.join("\n");
}
