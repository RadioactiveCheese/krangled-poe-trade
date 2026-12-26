import fs from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { init, ITEM_BY_REF } from "@/assets/data";
import type { BaseType } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { setupTests } from "../vitest.setup";

const LANGUAGES = "en ru cmn-Hant ko ja de es pt fr th".split(" ");
const official: { name?: string; type: string; flags?: { unique?: true } }[] =
  JSON.parse(
    fs.readFileSync(new URL("./items.json", import.meta.url), "utf8"),
  ).result.flatMap((group: { entries: unknown[] }) => group.entries);
const officialPairs = official
  .filter((entry) => entry.flags?.unique && entry.name)
  .map((entry) => `${entry.name} | ${entry.type}`);

function loadUniques(lang: string): BaseType[] {
  return fs
    .readFileSync(
      new URL(`../../public/data/${lang}/items.ndjson`, import.meta.url),
      "utf8",
    )
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line) as BaseType)
    .filter((item) => item.namespace === "UNIQUE");
}

function iconArt(icon: string): string {
  const payload = icon.split("/image/")[1].split("/")[0];
  return JSON.parse(Buffer.from(payload, "base64url").toString())[2].f;
}

describe("unique item images", () => {
  beforeEach(() => setupTests());

  it.each(LANGUAGES)("covers every official unique variant in %s", (lang) => {
    const uniques = loadUniques(lang);
    const pairs = new Set(
      uniques.map((item) => `${item.refName} | ${item.unique!.base}`),
    );
    expect(officialPairs.length).toBeGreaterThan(870);
    expect(officialPairs.filter((pair) => !pairs.has(pair))).toEqual([]);
    expect(
      uniques.filter(
        (item) =>
          !item.name || !item.refName || !item.icon?.startsWith("https://"),
      ),
    ).toEqual([]);
  });

  it("does not use placeholder or sibling variant art", async () => {
    await init("en");
    const art = (name: string, base: string) =>
      iconArt(
        ITEM_BY_REF("UNIQUE", name)!.find((i) => i.unique!.base === base)!.icon,
      );
    for (const gem of ["Ruby", "Emerald", "Sapphire"]) {
      expect(art("Grand Spectrum", gem)).toMatch(`GrandSpectrum_${gem}`);
    }
    expect(art("Splinter of Lorrata", "Hardwood Spear")).toMatch(
      "Uniques/SplinterOfLorrata",
    );
    expect(art("Call of the Brotherhood", "Topaz Ring")).toMatch(
      "Uniques/CallOfTheBrotherhood",
    );
  });

  it.each(LANGUAGES)(
    "resolves image and base of every unique by its %s name",
    async (lang) => {
      await init(lang);
      const { ITEM_BY_TRANSLATED } = await import("@/assets/data");
      const failures = loadUniques(lang).filter(
        (item) =>
          !ITEM_BY_TRANSLATED("UNIQUE", item.name)?.some(
            (found) =>
              found.refName === item.refName &&
              found.unique!.base === item.unique!.base &&
              found.icon === item.icon,
          ),
      );
      expect(failures.map((item) => item.refName)).toEqual([]);
    },
  );

  it("returns each unique once when two share a translated name", async () => {
    await init("cmn-Hant");
    const { ITEM_BY_TRANSLATED } = await import("@/assets/data");
    expect(
      ITEM_BY_TRANSLATED("UNIQUE", "死亡之聲")!
        .map((i) => i.unique!.base)
        .sort(),
    ).toEqual(["Ornate Gauntlets", "Runemastered Twig Focus", "Twig Focus"]);
  });

  it("parses a German unique whose base has no local entry", async () => {
    await init("de");
    const item = parseClipboard(
      [
        "Gegenstandsklasse: Helme",
        "Seltenheit: Einzigartig",
        "Abyssus",
        "Runenveredelter Goliath-Großhelm",
        "--------",
        "Gegenstandsstufe: 80",
      ].join("\n"),
    )._unsafeUnwrap();
    expect(item.info.unique!.base).toBe("Runemastered Goliath Greathelm");
    expect(iconArt(item.info.icon)).toMatch("Uniques/Abyssus");
  });
});
