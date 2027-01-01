import { describe, expect, spyOn, test } from "bun:test";
import { between, drawnAt, Heights, indexOfKey, movedInView, rowsToDraw, steady, survivingOption, topAt } from "./rows";

describe("Heights", () => {
  const items = Array.from({ length: 1000 }, (_, i) => ({ i }));

  test("counts a row that cannot tell for as much as the others are high, unless there is an estimate", () => {
    const items = [{ i: 0 }, { i: 1 }, { i: 2 }];
    const height = (item: { i: number }) => [500, undefined, 700][item.i];
    const [free, told] = [new Heights(height, 300), new Heights(height, 300, 80)];
    expect(free.size(items[1]!)).toBe(80);
    free.fill(items, 0, 1000);
    told.fill(items, 0, 1000);
    expect([free.size(items[1]!), told.size(items[1]!)]).toEqual([600, 80]);
  });

  test("keeps to that when more rows come, so that those in between do not all move", () => {
    const many = Array.from({ length: 61 }, (_, i) => ({ i }));
    const heights = new Heights<{ i: number }>((item) => (item.i === 0 ? undefined : item.i === 60 ? 9000 : 30), 300);
    heights.fill(many.slice(0, 60), 0, 1000);
    heights.fill(many, 60, 1000);
    expect(heights.size(many[0]!)).toBe(30);
  });

  test("one number for all", () => {
    const heights = new Heights<{ i: number }>(44, 300, 80);
    expect(heights.fill(items, 0, 0)).toBe(true);
    expect(heights.size(items[7]!)).toBe(44);
  });

  test("a row that gives no height counts as the estimate", () => {
    const heights = new Heights<{ i: number }>((item) => (item.i === 1 ? undefined : 20), 300, 80);
    heights.fill(items, 0, 1000);
    expect([heights.given(items[0]!), heights.given(items[1]!), heights.size(items[1]!)]).toEqual([20, undefined, 80]);
  });

  test("the room of a row is whole, and a browser's 1/64 px does not add one", () => {
    const heights = new Heights<{ i: number }>((item) => [43.3, 44, 44.015625][item.i], 300, 80);
    heights.fill(items.slice(0, 3), 0, 1000);
    expect(items.slice(0, 3).map((item) => heights.size(item))).toEqual([44, 44, 44]);
  });

  test("asks each item once, and again for a new object", () => {
    let asked = 0;
    const heights = new Heights<{ i: number }>(() => ++asked, 300, 80);
    heights.fill(items, 0, 1000);
    heights.fill([...items.slice(1), { i: 0 }], 0, 1000);
    expect(asked).toBe(1001);
  });

  test("a row that is measured as it is drawn is asked only once it is not any more", () => {
    const asked: number[] = [];
    const heights = new Heights<{ i: number }>((item) => asked.push(item.i), 300, 80);
    const [first, written] = items as [{ i: number }, { i: number }];
    expect(heights.fill([first, written], 1, 1000, (item) => item === written)).toBe(true);
    expect(asked).toEqual([0]);
    heights.fill([first, written], 1, 1000, () => false);
    expect(asked).toEqual([0, 1]);
  });

  test("a shifted row that needs drawing stays pending between known heights", () => {
    const heights = new Heights<{ i: number }>((item) => (item.i === 2 ? undefined : 24), 300);
    const original = items.slice(0, 6);
    heights.fill(original, 0, 1000);
    const next = [{ i: 9 }, ...original, { i: 10 }];
    expect(heights.fill(next, 4, -1)).toBe(false);
    expect(heights.fill(next, 4, 1000)).toBe(true);
    expect(heights.unsure(next, 0, 1).rows).toEqual([3]);
    expect(heights.unsure(next, 7, 1).rows).toEqual([3]);
    const exact = next.with(3, { i: 11 });
    heights.fill(exact, 0, 1000);
    expect(heights.unsure(exact, 4, 1).rows).toEqual([]);
  });

  test("a skipped row among dynamic rows is asked when it leaves the screen", () => {
    const rows = Array.from({ length: 9 }, (_, i) => ({ i }));
    const heights = new Heights<{ i: number }>((item) => (item.i % 4 === 0 ? undefined : 20), 300);
    heights.fill(rows, 5, 1000, (item) => item.i === 5);
    expect(heights.unsure(rows, 5, 5).rows).toEqual([5, 4, 8, 0]);
    drawnAt(rows[4], 35, 300);
    heights.fill(rows, 5, 1000);
    expect(heights.given(rows[5]!)).toBe(20);
    expect(heights.unsure(rows, 5, 5).rows).toEqual([8, 0]);
    drawnAt(rows[4], 45, 400);
    expect(heights.unsure(rows, 5, 5).rows).toEqual([4, 8, 0]);
  });

  test("without time it knows the row the reader is at, guesses the rest from it, and goes on from there", () => {
    const heights = new Heights<{ i: number }>(() => 30, 300, 80);
    expect(heights.fill(items, 500, -1)).toBe(false);
    expect(heights.given(items[500]!)).toBe(30);
    expect(heights.given(items[0]!)).toBeUndefined();
    expect(heights.size(items[0]!)).toBe(30);
    expect(heights.fill(items, 500, 1000)).toBe(true);
  });

  test("resumes either side of the reader and returns to skipped rows before moving on", () => {
    const rows = Array.from({ length: 7 }, (_, i) => ({ i }));
    const asked: number[] = [];
    const heights = new Heights<{ i: number }>((item) => {
      asked.push(item.i);
      return item.i % 2 ? undefined : 24;
    }, 300);
    expect(heights.fill(rows, 3, -1)).toBe(false);
    expect(heights.fill(rows, 3, -1)).toBe(false);
    expect(heights.fill(rows, 3, -1, (item) => item.i === 2)).toBe(false);
    expect(heights.fill(rows, 3, 1000)).toBe(true);
    expect(asked).toEqual([3, 4, 5, 2, 1, 6, 0]);
    expect(heights.unsure(rows, 3, 4).rows).toEqual([3, 5, 1]);
  });

  test("rows that take long to work out do not take more than the time there is", () => {
    let now = 0;
    const clock = spyOn(performance, "now").mockImplementation(() => now);
    let asked = 0;
    const heights = new Heights<{ i: number }>(
      () => {
        now += 5;
        return ++asked;
      },
      300,
      80,
    );
    expect(heights.fill(items, 500, 6)).toBe(false);
    clock.mockRestore();
    expect(asked).toBe(2);
  });

  test("items that are not objects", () => {
    const heights = new Heights<string>((text) => text.length, 300, 80);
    expect(heights.fill(["a", "bcd"], 0, 1000)).toBe(true);
    expect(heights.size("bcd")).toBe(3);
  });

  test("no items", () => {
    expect(new Heights<string>(() => 1, 300, 80).fill([], -1, 1000)).toBe(true);
  });
});

test("indexOfKey finds a row that moved, and says when it is gone", () => {
  const keyAt = (i: number): number => i * 10;
  expect(indexOfKey(100, keyAt, 420, 40)).toBe(42);
  expect(indexOfKey(100, keyAt, 420, 99)).toBe(42);
  expect(indexOfKey(100, keyAt, 420, 5000)).toBe(42);
  expect(indexOfKey(100, keyAt, 421)).toBe(-1);
  expect(indexOfKey(0, keyAt, 420, 3)).toBe(-1);
});

test("movedInView: a row was dragged past the first one in view, not only pushed along by those that come and go", () => {
  // In view: d, e and f.
  const moved = (now: string, view = { startIndex: 3, endIndex: 5 }): boolean =>
    movedInView([..."abcdefgh"], [...now], view, (letter) => letter);
  // The first one itself, up, down and far away. Then another past it, by one place and by more.
  expect(["abdcefgh", "abcedfgh", "dabcefgh"].map((now) => moved(now))).toEqual([true, true, true]);
  expect(["abcedfgh", "abcfdegh", "afbcdegh"].map((now) => moved(now))).toEqual([true, true, true]);
  // The last one of a list that is above the view.
  expect(moved("ahbcdefg", { startIndex: 7, endIndex: 7 })).toBe(true);
  // Rows come, go, and are moved out of view, or below the first one.
  expect(["xyabcdefgh", "xabcydefgh", "bdfh", "habcdefg", "abcdfegh"].map((now) => moved(now))).toEqual(
    Array(5).fill(false),
  );
  expect([moved("abcefgh"), moved("abcdefgh"), moved("x", { startIndex: 9, endIndex: 9 })]).toEqual(
    Array(3).fill(false),
  );
});

describe("rowsToDraw", () => {
  const view = { startIndex: 10, endIndex: 12, count: 100 };

  test("fills the room on either side", () => {
    expect(rowsToDraw(view, () => 50, 100)).toEqual([8, 9, 10, 11, 12, 13, 14]);
  });

  test("stops at the ends", () => {
    expect(rowsToDraw({ startIndex: 0, endIndex: 2, count: 3 }, () => 50, 1000)).toEqual([0, 1, 2]);
  });

  test("keeps the rows in use, in order", () => {
    expect(rowsToDraw(view, () => 50, 50, [90, 11, 3, -1])).toEqual([3, 9, 10, 11, 12, 13, 90]);
  });

  test("of a list that is far out of view only the rows in use", () => {
    const below = { startIndex: 0, endIndex: 0, count: 100 };
    expect(rowsToDraw(below, () => 50, 100)).toEqual([0, 1, 2]);
    expect(rowsToDraw(below, () => 50, 0)).toEqual([]);
    expect(rowsToDraw(below, () => 50, -700, [0, 40])).toEqual([0, 40]);
  });

  test("stays with those that are drawn until one more is needed, or some have to go", () => {
    const next = (before: number[], by: number, kept?: number[]) => {
      const moved = { startIndex: 10 + by, endIndex: 12 + by, count: 100 };
      const rows = rowsToDraw(moved, () => 50, 100, kept, before);
      return rows === before ? "the same" : rows;
    };
    const before = [8, 9, 10, 11, 12, 13, 14, 15, 16];
    expect([next(before, 0), next(before, 2), next(before, 1, [-1, 11])]).toEqual(["the same", "the same", "the same"]);
    expect(next(before, 3)).toEqual([11, 12, 13, 14, 15, 16, 17]);
    expect(next(before, 0, [40])).toEqual([8, 9, 10, 11, 12, 13, 14, 40]);
    expect(next([7, ...before, 17], 1)).toEqual([9, 10, 11, 12, 13, 14, 15]);
    expect(next([3, 8, 9, 10, 11, 12, 13, 14], 0)).toEqual([8, 9, 10, 11, 12, 13, 14]);
  });
});

test("a row that was drawn counts as high as it was then, in the next list too", () => {
  const item = {};
  drawnAt(item, 123, 300);
  expect(new Heights<object>(undefined, 300, 80).size(item)).toBe(123);
  expect(new Heights<object>(() => 40, 300, 80).size(item)).toBe(123);
  expect(new Heights<object>(40, 300, 80).size(item)).toBe(40);
});

test("rows without a height are to be drawn, those next to the reader first, once at each width", () => {
  const items = Array.from({ length: 10 }, (_, i) => ({ i }));
  const heights = (width: number) => {
    const at = new Heights<{ i: number }>((item) => (item.i % 2 ? undefined : 20), width, 80);
    at.fill(items, 0, 1000);
    return at;
  };
  expect(heights(300).unsure(items, 4, 3)).toEqual({ rows: [5, 3, 7], later: false });
  for (const i of [3, 5]) drawnAt(items[i], 50, 300);
  expect(heights(300).unsure(items, 4, 3).rows).toEqual([7, 1, 9]);
  expect(heights(400).unsure(items, 4, 2).rows).toEqual([5, 3]);
  expect(new Heights<{ i: number }>(undefined, 300, 80).unsure(items, 4, 3).rows).toEqual([]);
});

test("what was measured at another width counts only where nothing better is known", () => {
  const [given, none, drawn, later] = [{ px: 20 }, { px: undefined }, { px: undefined }, { px: 20 }];
  const heights = new Heights<{ px: number | undefined }>((item) => item.px, 500, 80);
  heights.fill([given, none, drawn], 0, 1000);
  drawnAt(drawn, 60, 500);
  expect([given, none, drawn, later].map((item) => heights.knows(item))).toEqual([true, false, true, true]);
});

test("an item that changed counts for as much as before, and is drawn to be measured once it rests", () => {
  const now = spyOn(performance, "now").mockReturnValue(1000);
  const heights = new Heights<{ i: number; open?: boolean }>((item) => (item.open ? undefined : 33), 300, 80);
  const before = [{ i: 0 }, { i: 1 }];
  heights.fill(before, 0, 1000);
  const items = steady(
    before,
    [{ i: 0 }, { i: 1, open: true }],
    (item) => item.i,
    (a, b) => heights.carry(a, b),
  );
  heights.fill(items, 0, 1000);
  expect(heights.size(items[1]!)).toBe(33);
  expect(heights.unsure(items, 0, 5)).toEqual({ rows: [], later: true });
  now.mockReturnValue(1600);
  expect(heights.unsure(items, 0, 5)).toEqual({ rows: [1], later: false });
  now.mockRestore();
});

test("between: the rows of a selection, unless they are too many or an end is gone", () => {
  expect(between([7, 4], 10)).toEqual([4, 5, 6, 7]);
  expect(between([4, 90], 10)).toEqual([4, 90]);
  expect([between([], 10), between([4], 10), between([4, -1], 10)]).toEqual([[], [4], [4, -1]]);
});

describe("steady", () => {
  const keyOf = (item: { id: number }): number => item.id;
  const row = (id: number, open = false) => ({ id, open });
  const before = [row(1), row(2), row(3)];

  test("items put together anew that say the same are the ones from before", () => {
    expect(steady(before, [row(1), row(2), row(3)], keyOf)).toBe(before);
  });

  test("only what changed is new, also when rows come and go", () => {
    const now = [row(0), row(1), row(3, true)];
    const items = steady(before, now, keyOf);
    expect(items).toEqual(now);
    expect([items[0] === now[0], items[1] === before[0], items[2] === now[2]]).toEqual([true, true, true]);
  });

  test("an edit before a move and one inside it each carry their own measurement once", () => {
    const old = [row(0), ...before, row(4), row(5)];
    const now = [old[0]!, row(1, true), row(4), row(3, true), row(2), row(6), old[5]!];
    const changes: number[][] = [];
    const items = steady(old, now, keyOf, (a, b) => changes.push([a.id, b.id]));
    expect(changes).toEqual([
      [1, 1],
      [3, 3],
    ]);
    expect(items[2]).toBe(old[4]);
    expect(items[4]).toBe(old[2]);
    expect(items[5]).toBe(now[5]);
    expect(now[2]).not.toBe(old[4]);
  });

  test("a field that came or went is a change", () => {
    const now = [{ id: 1 }, { id: 2, open: undefined }, { id: 3, more: false }];
    expect(steady<{ id: number }>(before, now, keyOf).map((item, i) => item === now[i])).toEqual([true, true, true]);
  });

  test("items that are not objects, and none", () => {
    expect(steady(["a", "b"], ["b", "c"], (text) => text)).toEqual(["b", "c"]);
    expect(steady(before, [], keyOf)).toEqual([]);
  });
});

test("topAt: as far into a tall row at another width, and where it was in one that only grew", () => {
  const left = { top: -3000, size: 10_000, width: 700 };
  expect([topAt(left, 8000, 1000), topAt(left, 12_000, 700)]).toEqual([-2400, -3000]);
  expect(topAt({ top: 40, size: 10_000, width: 700 }, 8000, 1000)).toBe(40);
});

test("filtering anchors the first surviving whole option when the top one goes or is clipped", () => {
  const before = ["a", "b", "c", "d"].map((key, i) => ({ key, start: i * 32, end: (i + 1) * 32 }));
  const anchor = (top: number, left: string[]) =>
    survivingOption(before, { startIndex: 0, endIndex: 3 }, top, 100, (key) => left.indexOf(String(key)));
  expect(anchor(0, ["a", "b"])).toBeUndefined();
  expect(anchor(0, ["b", "c"])).toEqual({ index: 0, top: 32 });
  expect(anchor(8, ["a", "c"])).toEqual({ index: 1, top: 56 });
  expect(anchor(8, ["d"])).toBeUndefined();
});
