import { describe, it, expect } from "vitest";
import { computeSetCompare, sortLinesText } from "../setCompare";

describe("computeSetCompare", () => {
  it("ignores order and finds missing/extra items", () => {
    const r = computeSetCompare("1001\n1002\n1003\n1004\n1005", "1005\n1001\n1007\n1003");
    expect(r.onlyA.map((e) => e.text)).toEqual(["1002", "1004"]);
    expect(r.onlyB.map((e) => e.text)).toEqual(["1007"]);
    expect(r.common.map((e) => e.text)).toEqual(["1001", "1003", "1005"]);
  });

  it("reports duplicates within a list", () => {
    const r = computeSetCompare("a\nb\na", "a\nb\nb\nb");
    expect(r.dupA).toEqual([{ text: "a", count: 2 }]);
    expect(r.dupB).toEqual([{ text: "b", count: 3 }]);
    expect(r.uniqueA).toBe(2);
    expect(r.totalB).toBe(4);
  });

  it("applies trim / ignoreCase / ignoreEmpty", () => {
    const opts = { trim: true, ignoreCase: true, ignoreEmpty: true };
    const r = computeSetCompare("A.txt \n\nb.txt", "a.TXT\nc.txt", opts);
    expect(r.common.map((e) => e.text)).toEqual(["A.txt"]);
    expect(r.onlyA.map((e) => e.text)).toEqual(["b.txt"]);
    expect(r.onlyB.map((e) => e.text)).toEqual(["c.txt"]);
    expect(r.totalA).toBe(2);
  });

  it("without options whitespace/case matter", () => {
    const r = computeSetCompare("a ", "a");
    expect(r.common).toHaveLength(0);
  });
});

describe("sortLinesText", () => {
  it("sorts naturally and drops empty lines", () => {
    expect(sortLinesText("id10\nid2\n\nid1")).toBe("id1\nid2\nid10");
  });
  it("supports desc", () => {
    expect(sortLinesText("b\na\nc", "desc")).toBe("c\nb\na");
  });
  it("returns empty text unchanged", () => {
    expect(sortLinesText("")).toBe("");
  });
});
