import type { LeaderboardSkill, LeaderboardView } from "../types";

const CACHE_VERSION = 1;
const CACHE_PREFIX = "skillscout:leaderboard:";

/** 榜单缓存有效期。trending/hot 都在分钟级变化，5 分钟内复用即可免掉重复请求。 */
export const LEADERBOARD_CACHE_TTL_MS = 5 * 60 * 1000;

export interface LeaderboardCacheEntry {
  fetchedAt: number;
  total: number;
  hasMore: boolean;
  nextPage: number;
  skills: LeaderboardSkill[];
}

interface StoredLeaderboardCache extends LeaderboardCacheEntry {
  version: number;
}

export function leaderboardCacheKey(view: LeaderboardView) {
  return `${CACHE_PREFIX}${view}`;
}

/** 版本不符、结构不认识或写坏时都当成没有缓存。 */
export function readLeaderboardCache(view: LeaderboardView): LeaderboardCacheEntry | null {
  try {
    const raw = window.localStorage.getItem(leaderboardCacheKey(view));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredLeaderboardCache>;
    if (parsed.version !== CACHE_VERSION) return null;
    if (!Array.isArray(parsed.skills) || parsed.skills.length === 0) return null;
    if (typeof parsed.fetchedAt !== "number" || typeof parsed.nextPage !== "number") return null;
    return {
      fetchedAt: parsed.fetchedAt,
      total: typeof parsed.total === "number" ? parsed.total : parsed.skills.length,
      hasMore: Boolean(parsed.hasMore),
      nextPage: parsed.nextPage,
      skills: parsed.skills,
    };
  } catch {
    return null;
  }
}

export function writeLeaderboardCache(view: LeaderboardView, entry: LeaderboardCacheEntry) {
  try {
    window.localStorage.setItem(
      leaderboardCacheKey(view),
      JSON.stringify({ version: CACHE_VERSION, ...entry }),
    );
  } catch {
    // 配额写满或隐私模式下不可写：缓存只是加速，不该影响浏览。
  }
}

export function isLeaderboardCacheFresh(entry: LeaderboardCacheEntry, now = Date.now()) {
  return now - entry.fetchedAt < LEADERBOARD_CACHE_TTL_MS;
}