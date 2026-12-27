import fs from "node:fs";
import { beforeEach, expect, it } from "vitest";
import { init } from "@/assets/data";
import type { BaseType } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { ItemCategory } from "@/parser/meta";
import { setupTests } from "../vitest.setup";

beforeEach(() => setupTests());

it("knows the category of every unique, so its sockets are read", async () => {
  await init("en");
  const uniques = fs
    .readFileSync(
      new URL("../../public/data/en/items.ndjson", import.meta.url),
      "utf8",
    )
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line) as BaseType)
    .filter((item) => item.namespace === "UNIQUE");
  const failures = uniques.filter((unique) => {
    const item = parseClipboard(
      [
        "Item Class: Any",
        "Rarity: Unique",
        unique.name,
        unique.unique!.base,
        "--------",
        "Item Level: 80",
      ].join("\n"),
    )._unsafeUnwrap();
    return !item.category || item.category === ItemCategory.Unknown;
  });
  expect(uniques.length).toBeGreaterThan(900);
  expect(failures.map((item) => item.unique!.base)).toEqual([]);
});
