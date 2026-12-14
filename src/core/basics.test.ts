/** The small pieces: SHA-256, money and time formatting, the generated week. */
import { createHash, randomBytes } from "node:crypto";
import { describe, expect, test } from "vitest";
import { BLOCKS, load, openOn, seeded } from "./fixtures.js";
import { formatCents, formatSigned, formatWhole, parseDollars, toDecimal } from "./money.js";
import { sha256 } from "./sha256.js";
import { dayName, fmtHours, fmtTime, hm, overlap, shortDate } from "./time.js";

describe("sha256", () => {
  test.each([
    ["", "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"],
    ["abc", "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"],
    [
      "abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq",
      "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1",
    ],
  ])("the standard vector %#", (input, hex) => {
    expect(sha256(input)).toBe(hex);
  });

  test("agrees with node:crypto on 300 random strings of every length around a block edge", () => {
    for (let i = 0; i < 300; i += 1) {
      const s = randomBytes(i).toString("base64").slice(0, i);
      expect(sha256(s)).toBe(createHash("sha256").update(s).digest("hex"));
    }
  });

  test("hashes text as UTF-8", () => {
    const s = "Café Lonsdale · 13:04";
    expect(sha256(s)).toBe(createHash("sha256").update(s, "utf8").digest("hex"));
  });
});

describe("money", () => {
  test.each([
    [0, "$0.00"],
    [5, "$0.05"],
    [123456, "$1,234.56"],
    [-350, "-$3.50"],
    [1199.6, "$12.00"],
    [-0.4, "$0.00"],
  ])("formatCents(%d) is %s", (c, s) => {
    expect(formatCents(c)).toBe(s);
  });

  test("blank for nothing", () => {
    expect(formatCents(null)).toBe("");
    expect(formatCents(Number.NaN)).toBe("");
  });

  test("whole dollars and signed changes", () => {
    expect(formatWhole(1545622)).toBe("$15,456");
    expect(formatSigned(420)).toBe("+$4.20");
    expect(formatSigned(-105)).toBe("-$1.05");
    expect(formatSigned(0.2)).toBe("$0.00");
  });

  test("payroll decimals are exact", () => {
    expect(toDecimal(0)).toBe("0.00");
    expect(toDecimal(7)).toBe("0.07");
    expect(toDecimal(123450)).toBe("1234.50");
    expect(toDecimal(-5)).toBe("-0.05");
    expect(() => toDecimal(1.5)).toThrow();
  });

  test("dollars typed by a person", () => {
    expect(parseDollars("42")).toBe(4200);
    expect(parseDollars("$1,234.5")).toBe(123450);
    expect(parseDollars("0.07")).toBe(7);
    expect(parseDollars("12.345")).toBeNull();
    expect(parseDollars("-3")).toBeNull();
    expect(parseDollars("lots")).toBeNull();
    expect(parseDollars("")).toBeNull();
  });
});

describe("time", () => {
  test("clock times", () => {
    expect(hm(13, 4)).toBe(784);
    expect(fmtTime(784)).toBe("13:04");
    expect(fmtTime(0)).toBe("00:00");
    expect(fmtHours(450)).toBe("7.5 h");
  });

  test("day names do not depend on the runtime's locale", () => {
    expect(dayName("2026-10-02")).toBe("Friday");
    expect(dayName("2026-09-28")).toBe("Monday");
    expect(shortDate("2026-09-28")).toBe("Sep 28");
  });

  test("overlap", () => {
    expect(overlap(0, 10, 5, 20)).toBe(5);
    expect(overlap(0, 10, 10, 20)).toBe(0);
    expect(overlap(0, 10, 20, 30)).toBe(0);
  });
});

describe("the generated week", () => {
  const asOf = new Date("2026-10-06T12:00:00Z");
  const data = load({ asOf });

  test("is the last complete Monday to Sunday", () => {
    expect(data.week.from).toBe("2026-09-28");
    expect(data.week.to).toBe("2026-10-04");
    expect(data.week.days).toHaveLength(7);
    expect(dayName(data.week.from)).toBe("Monday");
  });

  test("a Monday still shows the week before, never the one that just started", () => {
    expect(load({ asOf: new Date("2026-10-05T23:00:00Z") }).week.from).toBe("2026-09-28");
    expect(load({ asOf: new Date("2026-10-04T23:00:00Z") }).week.from).toBe("2026-09-21");
  });

  test("tips per room, per day, per half day: 4 x 7 x 2", () => {
    expect(data.tips).toHaveLength(56);
    expect(new Set(data.tips.map((t) => t.id)).size).toBe(56);
    for (const t of data.tips) {
      expect(Number.isInteger(t.cardCents)).toBe(true);
      expect(t.cardCents).toBeGreaterThan(0);
    }
  });

  test("exactly one blank cash line, at Langley on Thursday evening", () => {
    expect(data.tips.filter((t) => t.cashCents === null).map((t) => t.id)).toEqual([`langley:${data.week.days[3]}:PM`]);
  });

  test("punches have unique ids and an in before the out", () => {
    expect(new Set(data.punches.map((p) => p.id)).size).toBe(data.punches.length);
    for (const p of data.punches) if (p.out != null) expect(p.out).toBeGreaterThan(p.in);
  });

  test("nobody works more than five days, or twice in a day except where planted", () => {
    const days = new Map<string, string[]>();
    for (const p of data.punches) days.set(p.personId, [...(days.get(p.personId) ?? []), p.date]);
    for (const [id, ds] of days) {
      expect(new Set(ds).size).toBeLessThanOrEqual(5);
      if (id !== "E204") expect(new Set(ds).size).toBe(ds.length);
    }
  });

  test("the seed is the seed", () => {
    const a = seeded(1);
    const b = seeded(1);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });

  test("opening hours run Monday first, and blocks meet at 14:00", () => {
    expect(openOn(0)).toEqual([hm(7), hm(17)]);
    expect(openOn(6)).toEqual([hm(8), hm(16)]);
    expect(BLOCKS[0]?.to).toBe(BLOCKS[1]?.from);
  });
});
