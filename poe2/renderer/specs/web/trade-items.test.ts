import fs from "node:fs";
import { beforeAll, expect, it } from "vitest";
import { init } from "@/assets/data";
import { ItemCategory, parseClipboard } from "@/parser";
import { createFilters } from "@/web/price-check/filters/create-item-filters";
import { tradeTag } from "@/web/price-check/trade/common";
import { createTradeRequest } from "@/web/price-check/trade/pathofexile-trade";
import { MetaSkillGem } from "@specs/Parser/items";
import { setupTests } from "@specs/vitest.setup";

interface Entry {
  type: string;
  name?: string;
  flags?: { unique?: boolean };
}
const groups: { id: string; entries: Entry[] }[] = JSON.parse(
  fs.readFileSync(new URL("../data/items.json", import.meta.url), "utf8"),
).result;
const options = {
  league: "Standard",
  exact: false,
  useEn: true,
  collapseListings: "app",
  activateStockFilter: false,
  currency: null,
  listingType: undefined,
} as const;

beforeAll(async () => {
  setupTests();
  await init("en");
});

function parse(itemClass: string, rarity: string, ...names: string[]) {
  const result = parseClipboard(
    [
      `Item Class: ${itemClass}`,
      `Rarity: ${rarity}`,
      ...names,
      "--------",
      "Item Level: 80",
    ].join("\n"),
  );
  if (result.isErr()) throw new Error(`${names.join(" ")}: ${result.error}`);
  return result.value;
}

it("uses the exact official name and base for every named unique equipment variant", () => {
  const entries = groups
    .filter((g) =>
      ["armour", "weapon", "accessory", "flask", "jewel"].includes(g.id),
    )
    .flatMap((g) => g.entries)
    .filter((e) => e.flags?.unique && e.name && e.name !== "INCOMPLETE");
  expect(entries.length).toBeGreaterThan(780);
  const failures: string[] = [];
  for (const { name, type } of entries) {
    try {
      const item = parse("Equipment", "Unique", name!, type);
      const { query } = createTradeRequest(
        createFilters(item, options),
        [],
        item,
      );
      if (query.name !== name || query.type !== type)
        failures.push(
          `${name} ${type} searched as ${query.name} ${query.type}`,
        );
    } catch (error) {
      failures.push(String(error));
    }
  }
  expect(failures).toEqual([]);
});

it("offers both category and exact searches for all official trap bases", () => {
  const bases = groups
    .find((g) => g.id === "weapon")!
    .entries.filter((e) => !e.name && e.type.endsWith(" Trap"));
  expect(bases.length).toBeGreaterThanOrEqual(22);
  for (const { type } of bases) {
    const item = parse("Traps", "Normal", type);
    const relaxed = createTradeRequest(createFilters(item, options), [], item);
    expect(
      relaxed.query.filters.type_filters?.filters.category?.option,
      type,
    ).toBe("weapon.trap");
    const exact = createTradeRequest(
      createFilters(item, { ...options, exact: true }),
      [],
      item,
    );
    expect(exact.query.type).toBe(type);
  }
});

it("recognizes magic and rare traps without classifying trap gems as equipment", () => {
  expect(parse("Traps", "Magic", "Sturdy Basket Trap").category).toBe(
    ItemCategory.Trap,
  );
  expect(parse("Traps", "Rare", "Storm Bite", "Basket Trap").category).toBe(
    ItemCategory.Trap,
  );
  expect(parse("Skill Gems", "Gem", "Fire Trap").category).not.toBe(
    ItemCategory.Trap,
  );
});

it("keeps the official bulk ID when Rune of Acrobatics is renamed", () => {
  const bulk: { entries: { id: string; text: string }[] }[] = JSON.parse(
    fs.readFileSync(new URL("../data/static.json", import.meta.url), "utf8"),
  ).result;
  const rune = bulk
    .flatMap((g) => g.entries)
    .find((e) => e.id === "rune-of-acrobatics")!;
  expect(rune.text).toBe("Rune of Liberation");
  expect(tradeTag(parse("Runes", "Currency", rune.text))).toBe(rune.id);
});

it("searches the current meta gem by its official trade name", () => {
  const gem = parseClipboard(MetaSkillGem.rawText);
  if (gem.isErr()) throw new Error(gem.error);
  const { query } = createTradeRequest(
    createFilters(gem.value, options),
    [],
    gem.value,
  );
  expect(query.type).toBe("Projected Mirage");
  expect(
    groups
      .find((g) => g.id === "gem")
      ?.entries.some((entry) => entry.type === query.type),
  ).toBe(true);
});

it("rejects an unlisted pairing instead of searching another variant", () => {
  expect(() =>
    parse("Equipment", "Unique", "Beetlebite", "Knight Armour"),
  ).toThrow("item.unknown");
});

it("can search an untranslated base even with localized trade enabled", () => {
  const item = parse("Helmets", "Unique", "Abyssus", "Goliath Greathelm");
  const filters = createFilters(item, { ...options, useEn: false });
  expect(createTradeRequest(filters, [], item).query).toMatchObject({
    name: "Abyssus",
    type: "Goliath Greathelm",
  });
});

it("searches each shield family in its own trade category", () => {
  const families = [
    ["Aged Tower Shield", "armour.towershield"],
    ["Avian Targe", "armour.targe"],
    ["Blacksteel Crest Shield", "armour.crestshield"],
  ];
  for (const [type, category] of families) {
    const item = parse("Shields", "Normal", type);
    const { query } = createTradeRequest(
      createFilters(item, options),
      [],
      item,
    );
    expect(query.filters.type_filters?.filters.category?.option, type).toBe(
      category,
    );
  }
});
