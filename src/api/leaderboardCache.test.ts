import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LeaderboardCacheEntry } from "./leaderboardCache";
import {
  LEADERBOARD_CACHE_TTL_MS,
  isLeaderboardCacheFresh,
  leaderboardCacheKey,
  readLeaderboardCache,
  writeLeaderboardCache,
} from "./leaderboardCache";

function createStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => [...map.keys()][index] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  } as Storage;
}

const entry: LeaderboardCacheEntry = {
  fetchedAt: 1_700_000_000_000,
  total: 9973,
  hasMore: true,
  nextPage: 4,
  skills: [
    { source: "vercel-labs/skills", skillId: "find-skills", name: "find-skills", installs: 16939 },
  ],
};

describe("leaderboardCache", () => {
  let storage: Storage;

  beforeEach(() => {
    storage = createStorage();
    vi.stubGlobal("window", { localStorage: storage });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("round-trips a written entry", () => {
    writeLeaderboardCache("hot", entry);
    expect(readLeaderboardCache("hot")).toEqual(entry);
  });

  it("keeps the two views apart", () => {
    writeLeaderboardCache("hot", entry);
    expect(readLeaderboardCache("trending")).toBeNull();
  });

  it("ignores entries from another cache version", () => {
    storage.setItem(leaderboardCacheKey("hot"), JSON.stringify({ version: 0, ...entry }));
    expect(readLeaderboardCache("hot")).toBeNull();
  });

  it("ignores unknown shapes and broken json", () => {
    storage.setItem(leaderboardCacheKey("hot"), JSON.stringify({ version: 1, skills: [] }));
    expect(readLeaderboardCache("hot")).toBeNull();

    storage.setItem(leaderboardCacheKey("hot"), "{not json");
    expect(readLeaderboardCache("hot")).toBeNull();
  });

  it("survives a storage that refuses to write", () => {
    const failing = createStorage();
    failing.setItem = () => {
      throw new Error("QuotaExceededError");
    };
    vi.stubGlobal("window", { localStorage: failing });

    expect(() => writeLeaderboardCache("hot", entry)).not.toThrow();
    expect(readLeaderboardCache("hot")).toBeNull();
  });

  it("expires entries older than the ttl", () => {
    expect(isLeaderboardCacheFresh({ ...entry, fetchedAt: Date.now() })).toBe(true);
    expect(
      isLeaderboardCacheFresh({ ...entry, fetchedAt: Date.now() - LEADERBOARD_CACHE_TTL_MS - 1 }),
    ).toBe(false);
  });
});