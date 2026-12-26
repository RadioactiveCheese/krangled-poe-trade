import { beforeEach, describe, expect, it } from "vitest";
import fs from "fs";
import path from "path";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { createFilters } from "@/web/price-check/filters/create-item-filters";
import {
  __testExports,
  createTradeRequest,
  DisplayItemLine,
} from "@/web/price-check/trade/pathofexile-trade";
import { createTestCreateOptions } from "@specs/helper";
import { setupTests } from "@specs/vitest.setup";
import { HeartOfTheWell } from "@specs/Parser/items";

function getFetchResult(idPrefix: string) {
  const filePath = path.resolve(__dirname, "../../../docs/fetchResponses.json");
  const data = JSON.parse(fs.readFileSync(filePath, "utf8"));
  return data.result.find((result: { id: string }) =>
    result.id.startsWith(idPrefix),
  );
}
function getTiers(lines: DisplayItemLine[] | undefined) {
  return lines?.map((line) => line.tier);
}

describe("pathofexile-trade tooltip parsing", () => {
  beforeEach(async () => {
    setupTests();
    await init("en");
  });

  it("preserves affix tiers for listing tooltip modifiers", () => {
    const displayItem = __testExports.parseFetchResult(
      getFetchResult("65c7c4e8"),
    );
    const tiers = getTiers(displayItem!.explicitMods);

    expect(tiers).toEqual(["P2", "S3"]);
  });

  it("reuses the same affix tier for hybrid modifier lines", () => {
    const displayItem = __testExports.parseFetchResult(
      getFetchResult("ece06af2"),
    );
    const tiers = getTiers(displayItem!.explicitMods);

    expect(tiers).toEqual(["P7", "P7", "P5", "S5", "S6"]);
  });

  it("can do many tiers to one mod", () => {
    const displayItem = __testExports.parseFetchResult(
      getFetchResult("2fa2f1ee"),
    );
    const tiers = getTiers(displayItem!.explicitMods);

    expect(tiers).toEqual(["P2 + P5", "P6", "P5", "S4", "S4", "S4"]);
  });

  it("can do many mods from one tier", () => {
    const displayItem = __testExports.parseFetchResult(
      getFetchResult("91c9f13"),
    );
    const tiers = getTiers(displayItem!.explicitMods);

    expect(tiers).toEqual(["P19", "S1", "S1", "S1"]);
  });
});


describe('Krangled tooltip foundation', () => {
  beforeEach(async () => { setupTests(); await init('en'); });
  it('retains named affix ranges and summaries from EE2 fetch metadata', () => {
    const result = getFetchResult('ece06af2');
    const display = __testExports.parseFetchResult(result)!;
    expect(display.explicitMods?.[0].modName).toBe("Journeyman's");
    expect(display.explicitMods?.[0].affixParts?.[0].level).toBe(11);
    expect(display.explicitMods?.[0].affixParts?.[0].range).toBe("20–24, 21–46");
    expect(display.summary?.length).toBeGreaterThan(0);
  });
  it('keeps PoE 2 sections and socket data alongside the shared affix model', () => {
    const result = getFetchResult('ece06af2');
    result.item.runeMods = ['20% increased Armour'];
    result.item.desecratedMods = ['+30 to maximum Life'];
    result.item.mutatedMods = ['+15 to Strength'];
    result.item.pseudoMods = ['10% increased Effect'];
    result.item.sanctified = true;
    const display = __testExports.parseFetchResult(result)!;
    expect(display.runeMods?.[0].text).toBe('20% increased Armour');
    expect(display.desecratedMods?.[0].color).toBe(8731);
    expect(display.mutatedMods?.[0].color).toBe(8733);
    expect(display.pseudoMods?.[0].text).toBe('10% increased Effect');
    expect(display.itemTags?.some(tag => tag.color === 8732)).toBe(true);
    expect(display.sockets).toEqual(result.item.sockets);
  });
});


it('formats PoE 2 properties with the shared parser without placeholders or duplicate DPS', async () => {
  setupTests(); await init('en');
  const display = __testExports.parseFetchResult(getFetchResult('2fa2f1ee'))!;
  expect(display.nameBlock?.some(line => line.text.includes('{0}'))).toBe(false);
  expect(display.nameBlock?.find(line => line.text.startsWith('Quality'))?.value).toBe('+20%');
  expect(display.nameBlock?.find(line => line.text.startsWith('Physical Damage'))?.value).toBe('454-639');
  expect(display.summary?.find(line => line.label === 'DPS')?.value).toBe('819.75');
  expect(display.nameBlock?.some(line => /DPS/i.test(line.text))).toBe(false);
});
// FIXME: dont do integration here. change to creating item & passing in
describe("unrevealed mods count", () => {
  function unrevealedFilter(body: ReturnType<typeof createTradeRequest>) {
    return body.query.stats[0].filters.find(
      (f) => f.id === "pseudo.pseudo_number_of_unrevealed_mods",
    );
  }

  beforeEach(async () => {
    setupTests();
    await init("en");
  });

  it("uses the count shown in the filter", () => {
    const item = parseClipboard(HeartOfTheWell.rawText)._unsafeUnwrap();
    const filters = createFilters(item, createTestCreateOptions());
    expect(filters.veiled?.value).toBe(5);
    expect(filters.veiled?.disabled).toBe(false);

    filters.veiled!.value = 2;
    const body = createTradeRequest(filters, [], item);
    expect(unrevealedFilter(body)?.value).toEqual({ min: 2 });
    expect(body.query.filters.misc_filters?.filters.veiled?.option).toBe(
      "true",
    );
  });

  it("drops the count when it is 0", () => {
    const item = parseClipboard(HeartOfTheWell.rawText)._unsafeUnwrap();
    const filters = createFilters(item, createTestCreateOptions());

    filters.veiled!.value = 0;
    const body = createTradeRequest(filters, [], item);
    expect(unrevealedFilter(body)).toBeUndefined();
    expect(body.query.filters.misc_filters?.filters.veiled?.option).toBe(
      "true",
    );
  });
});
