/**
 * The vendored Harbour & Co data and design tokens are byte-for-byte what harbour-data
 * shipped. VERSION is a SHA-256 over every vendored file (its path under src/, then its
 * bytes, in sorted order), so this proves offline that nobody edited the copy by hand.
 * CI also checks it against harbour-data itself with `sync.mjs --check`.
 */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "vitest";
import { LEGAL_NAME, person, SITES, STAFF } from "./harbour/index.js";

const SRC = import.meta.dirname;

test("the vendored copy matches its VERSION", () => {
  const files = [
    ...readdirSync(path.join(SRC, "harbour"))
      .filter((f) => f.endsWith(".ts"))
      .map((f) => `harbour/${f}`),
    "ui/tokens.css",
  ].sort();
  const hash = createHash("sha256");
  for (const rel of files) hash.update(rel).update(readFileSync(path.join(SRC, rel), "utf8"));
  expect(hash.digest("hex").slice(0, 16)).toBe(readFileSync(path.join(SRC, "harbour", "VERSION"), "utf8").trim());
});

test("the group is a corporation with a director on the staff list, on purpose", () => {
  expect(LEGAL_NAME).toMatch(/Ltd\.$/);
  expect(person("E001")?.kind).toBe("director");
  expect(STAFF.filter((s) => s.kind === "director")).toHaveLength(1);
});

test("four rooms", () => {
  expect(SITES.map((s) => s.id)).toEqual(["harbour", "lonsdale", "oakridge", "langley"]);
});
