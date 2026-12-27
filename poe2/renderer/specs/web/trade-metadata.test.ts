import { beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import { setupTests } from "@specs/vitest.setup";
import { init, TRADE_ITEM_BY_REF } from "@/assets/data";
import { ItemCategory } from "@/parser";
import { Host } from "@/web/background/IPC";
import { useTradeData } from "@/web/background/TradeData";

const officialItems = JSON.parse(fs.readFileSync(new URL("../data/items.json", import.meta.url), "utf8"));
const officialStats = JSON.parse(fs.readFileSync(new URL("../data/stats.json", import.meta.url), "utf8"));
let items = officialItems;
let stats = officialStats;
let status = 200;

describe("PoE 2 authoritative metadata", () => {
  beforeEach(() => {
    items = officialItems;
    stats = officialStats;
    status = 200;
    vi.mocked(Host.proxy).mockImplementation(async (url) => new Response(
      JSON.stringify(String(url).endsWith("/items") ? items : stats), { status },
    ));
  });

  it("recovers trade-only bases after startup without a working API", async () => {
    setupTests();
    status = 503;
    await init("en");
    expect(TRADE_ITEM_BY_REF({ name: "Basket Trap" })).toBeUndefined();
    status = 200;
    await useTradeData().load(true);
    expect(TRADE_ITEM_BY_REF({ name: "Basket Trap" })?.[0].craftable?.category)
      .toBe(ItemCategory.Trap);
  });

  it("indexes every item and stat in the complete official snapshot", async () => {
    const data = useTradeData();
    await data.load(true);
    expect(data.error.value).toBeNull();
    for (const group of officialItems.result) {
      for (const entry of group.entries) {
        if (entry.type) expect(data.tradeItemData.value.has(entry.type)).toBe(true);
        if (entry.text) expect(data.tradeItemData.value.has(entry.text)).toBe(true);
      }
    }
    for (const group of officialStats.result) {
      for (const entry of group.entries) {
        expect(data.tradeStatDataSet.value.has(entry.id)).toBe(true);
        expect(data.tradeStatData.value.get(entry.text)?.[group.id]).toContain(entry.id);
      }
    }
  });

  it("replaces renamed entries even when counts stay the same", async () => {
    const data = useTradeData();
    items = { result: [{ entries: [{ type: "Old base" }] }] };
    stats = { result: [{ id: "explicit", entries: [{ id: "explicit.same", text: "Old stat" }] }] };
    await data.load(true);
    items = { result: [{ entries: [{ type: "New base" }] }] };
    stats = { result: [{ id: "explicit", entries: [{ id: "explicit.same", text: "Renamed stat" }] }] };
    expect(await data.load(true)).toEqual({ foundItems: 1, foundStats: 1 });
    expect([...data.tradeItemData.value]).toEqual(["New base"]);
    expect(data.tradeStatData.value.has("Old stat")).toBe(false);
    expect(data.tradeStatData.value.get("Renamed stat")?.explicit).toEqual(["explicit.same"]);
  });

  it("accepts additions to only one dataset and removes obsolete entries", async () => {
    const data = useTradeData();
    items = { result: [{ entries: [{ type: "Base" }] }] };
    stats = { result: [{ id: "explicit", entries: [{ id: "explicit.old", text: "Old" }] }] };
    await data.load(true);
    stats = { result: [{ id: "explicit", entries: [{ id: "explicit.a", text: "A" }, { id: "explicit.b", text: "B" }] }] };
    await data.load(true);
    expect([...data.tradeStatDataSet.value]).toEqual(["explicit.a", "explicit.b"]);
  });

  it("updates trap categories on same-size refreshes without matching gem names", async () => {
    const data = useTradeData();
    items = { result: [{ id: "weapon", entries: [{ type: "Basket Trap" }] }] };
    await data.load(true);
    expect([...data.trapBases.value]).toEqual(["Basket Trap"]);
    items = { result: [{ id: "gem", entries: [{ type: "Fire Trap" }] }] };
    await data.load(true);
    expect(data.trapBases.value.size).toBe(0);
  });

  it("keeps the last good snapshot on HTTP errors or empty responses", async () => {
    const data = useTradeData();
    await data.load(true);
    const previousItems = [...data.tradeItemData.value];
    const previousStats = [...data.tradeStatDataSet.value];
    status = 503;
    expect(await data.load(true)).toBeUndefined();
    expect(data.error.value).toContain("503");
    status = 200;
    items = { result: [] };
    await data.load(true);
    expect(data.error.value).toContain("empty");
    expect([...data.tradeItemData.value]).toEqual(previousItems);
    expect([...data.tradeStatDataSet.value]).toEqual(previousStats);
  });
});
