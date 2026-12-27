import { expect, it } from "vitest";
import fs from "node:fs";
import { CATEGORY_TO_TRADE_ID } from "@/web/price-check/trade/pathofexile-trade";

it("compares all category mappings against the complete official PoE 2 category set", () => {
  const filters = JSON.parse(fs.readFileSync(new URL("../data/filters.json", import.meta.url), "utf8"));
  const audit = JSON.parse(fs.readFileSync(new URL("../data/metadata-audit.json", import.meta.url), "utf8"));
  const options: Array<{ id: string | null }> = filters.result.find((group: { id: string }) => group.id === "type_filters")
    .filters.find((filter: { id: string }) => filter.id === "category").option.options;
  const official = new Set(options.flatMap(option => option.id ? [option.id] : []));
  const mapped = new Set(CATEGORY_TO_TRADE_ID.values());
  expect([...mapped].filter(id => !official.has(id))).toEqual([]);
  // Broad categories and item families handled by exact name/bulk tags are
  // recorded explicitly, so new or renamed categories cannot pass unnoticed.
  expect([...official].filter(id => !mapped.has(id)).sort()).toEqual(audit.categories.missingLocally);
});
