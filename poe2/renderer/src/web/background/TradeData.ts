import { readonly, shallowRef } from "vue";
import { createGlobalState } from "@vueuse/core";
import { Host } from "@/web/background/IPC";

// from Prices.ts, but longer periods since maybe would slowdown ui more
const RETRY_INTERVAL_MS = 30 * 60 * 1000; // 30 min, try to get new stuff
const UPDATE_INTERVAL_MS = 2 * 60 * 60 * 1000; // 2 hours, only allow every this period
const INTEREST_SPAN_MS = 60 * 60 * 1000; // 20 min, refuse to get if haven't used for this period

export interface ItemQuery {
  group: string;
  type: string;
  name?: string;
}

interface TradeItem {
  type: string;
  text?: string;
  name?: string;
  flags?: {
    unique: true;
  };
}

interface TradeStat {
  id: string;
  text: string;
}

export const useTradeData = createGlobalState(() => {
  let lastUpdateTime = 0;
  let downloadController: AbortController | undefined;
  let lastInterestTime = 0;

  const isLoading = shallowRef(false);
  const error = shallowRef<string | null>(null);
  // ref data - nameplates are always REF
  const itemData = shallowRef<Set<string>>(new Set([]));
  const trapBases = shallowRef(new Set<string>());
  // translated data
  const statDataSet = shallowRef<Set<string>>(new Set([]));
  const statData = shallowRef<Map<string, { [type: string]: string[] }>>(
    new Map(),
  );

  async function loadStatData(signal: AbortSignal): Promise<
    [Map<string, Record<string, string[]>>, Set<string>]
  > {
    if (!downloadController) {
      throw new Error("download controller not initialized");
    }

    const response = await Host.proxy(
      // don't use `getTradeEndpoint` since we want ref items, not translated
      `www.pathofexile.com/api/trade2/data/stats`,
      {
        signal,
      },
    );
    if (!response.ok) throw new Error(`Trade stats returned HTTP ${response.status}`);
    const resText = await response.text();
    const tradeStatsProcessingTime = performance.now();

    const rawStatsData = JSON.parse(resText) as {
      result: Array<{ id: string; entries: TradeStat[] }>;
    };

    const outStatData: Map<string, { [type: string]: string[] }> = new Map();
    const statDataSet = new Set<string>();

    for (const { id: modType, entries } of rawStatsData.result) {
      for (const { id: statId, text: matcher } of entries) {
        let modMap = outStatData.get(matcher);

        if (!modMap) {
          modMap = {};
          outStatData.set(matcher, modMap);
        }

        let statIds = modMap[modType];

        if (!statIds) {
          statIds = [];
          modMap[modType] = statIds;
        }

        statDataSet.add(statId);
        statIds.push(statId);
      }
    }
    performance.measure("loadStatData", {
      start: tradeStatsProcessingTime,
      end: performance.now(),
    });

    return [outStatData, statDataSet];
  }

  async function loadItemData(signal: AbortSignal) {
    if (!downloadController) {
      throw new Error("download controller not initialized");
    }

    const response = await Host.proxy(
      // don't use `getTradeEndpoint` since we want ref items, not translated
      `www.pathofexile.com/api/trade2/data/items`,
      {
        signal,
      },
    );
    if (!response.ok) throw new Error(`Trade items returned HTTP ${response.status}`);
    const resText = await response.text();
    const tradeItemsProcessingTime = performance.now();

    const rawItemData = JSON.parse(resText) as {
      result: Array<{ id: string; entries: TradeItem[] }>;
    };

    const outItemData = new Set<string>();
    const traps = new Set<string>();

    for (const category of rawItemData.result) {
      for (const { type, text } of category.entries) {
        if (type) {
          outItemData.add(type);
          // The items endpoint groups equipment by family, without filter IDs.
          // Restrict this to weapons: many skill gems also end in " Trap".
          if (category.id === "weapon" && type.endsWith(" Trap")) traps.add(type);
        }
        if (text) {
          outItemData.add(text);
        }
      }
    }

    performance.measure("loadItemData", {
      start: tradeItemsProcessingTime,
      end: performance.now(),
    });

    return { names: outItemData, traps };
  }

  async function load(force: boolean = false) {
    if (
      !force &&
      // don't update more that this frequently
      (Date.now() - lastUpdateTime < UPDATE_INTERVAL_MS ||
        // don't update if user hasn't needed them recently
        Date.now() - lastInterestTime > INTEREST_SPAN_MS)
    )
      return;

    if (downloadController) downloadController.abort();
    const controller = new AbortController();
    downloadController = controller;

    try {
      performance.mark("trade-data-load-start");
      isLoading.value = true;
      error.value = null;

      // grab the data
      const [{ names: outItemData, traps }, outStatTuple] = await Promise.all([
        loadItemData(controller.signal),
        loadStatData(controller.signal),
      ]);
      if (controller.signal.aborted) return;
      if (!outItemData.size || !outStatTuple[1].size) {
        throw new Error("Trade metadata was empty; keeping the previous dataset");
      }

      // The reload UI offers Retry when it finds new matches. Count additions
      // and renamed entries even when other entries disappeared in this update.
      let foundItems = 0;
      for (const name of outItemData) {
        if (!itemData.value.has(name) || (traps.has(name) && !trapBases.value.has(name))) {
          foundItems++;
        }
      }
      let foundStats = 0;
      for (const [text, groups] of outStatTuple[0]) {
        const previous = statData.value.get(text);
        for (const [group, ids] of Object.entries(groups)) {
          for (const id of ids) {
            if (!previous?.[group]?.includes(id)) foundStats++;
          }
        }
      }

      itemData.value = outItemData;
      trapBases.value = traps;
      statData.value = outStatTuple[0];
      statDataSet.value = outStatTuple[1];

      lastUpdateTime = Date.now();
      return { foundItems, foundStats };
    } catch (e) {
      if (controller.signal.aborted) return;
      console.warn(e);
      error.value = (e as Error).message;
    } finally {
      if (downloadController === controller) isLoading.value = false;
      performance.mark("trade-data-load-end");
    }
  }

  function expressInterest() {
    lastInterestTime = Date.now();
  }

  // TODO: remove possibly, if this is laggy then don't want to load at random times
  setInterval(() => {
    load();
  }, RETRY_INTERVAL_MS);

  return {
    isLoading,
    error,
    expressInterest,
    tradeItemData: readonly(itemData),
    trapBases: readonly(trapBases),
    tradeStatData: readonly(statData),
    tradeStatDataSet: readonly(statDataSet),
    load,
  };
});
