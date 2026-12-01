import { Download, ExternalLink, RefreshCw, TrendingUp } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  isLeaderboardCacheFresh,
  readLeaderboardCache,
  writeLeaderboardCache,
} from "../api/leaderboardCache";
import type { SkillsApi } from "../api/skills";
import { EmptyState } from "../components/EmptyState";
import { IconTile } from "../components/IconTile";
import { Group } from "../components/Panel";
import { Segmented } from "../components/Segmented";
import type { TFunction } from "../i18n";
import type { InstallDraft, LeaderboardSkill, LeaderboardView, SkillSearchResult } from "../types";
import { monogram } from "../utils/monogram";

interface DiscoverViewProps {
  api: SkillsApi;
  active: boolean;
  canMutate: boolean;
  t: TFunction;
  onPrepareInstall: (draft: InstallDraft) => void;
  onPreviewPage: (result: SkillSearchResult) => void;
}

type LoadMode = "replace" | "append" | "background";

function skillKey(skill: LeaderboardSkill) {
  return `${skill.source}/${skill.skillId}`;
}

/** hot 榜按滚动小时统计，翻页期间榜单会漂移，分页结果必须按 source/skillId 去重。 */
function mergeSkills(current: LeaderboardSkill[], incoming: LeaderboardSkill[]) {
  const seen = new Set(current.map(skillKey));
  const merged = [...current];
  for (const skill of incoming) {
    const key = skillKey(skill);
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(skill);
  }
  return merged;
}

function toSearchResult(skill: LeaderboardSkill): SkillSearchResult {
  return {
    id: skillKey(skill),
    name: skill.name,
    source: skill.source,
    description: "",
    rawLine: "",
  };
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function changeLabel(skill: LeaderboardSkill) {
  if (typeof skill.change !== "number") return null;
  return `${skill.change > 0 ? "+" : ""}${skill.change.toLocaleString()}`;
}

function formatTime(timestamp: number) {
  return new Date(timestamp).toLocaleTimeString();
}

export function DiscoverView({
  api,
  active,
  canMutate,
  t,
  onPrepareInstall,
  onPreviewPage,
}: DiscoverViewProps) {
  const [view, setView] = useState<LeaderboardView>("trending");
  const [skills, setSkills] = useState<LeaderboardSkill[]>([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [nextPage, setNextPage] = useState(1);
  const [fetchedAt, setFetchedAt] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const skillsRef = useRef<LeaderboardSkill[]>([]);
  const requestId = useRef(0);
  const started = useRef(false);

  const applySkills = useCallback((next: LeaderboardSkill[]) => {
    skillsRef.current = next;
    setSkills(next);
  }, []);

  /** 命中缓存就直接铺满界面；返回缓存条目，null 表示没有可用缓存。 */
  const restoreCache = useCallback((targetView: LeaderboardView) => {
    const cached = readLeaderboardCache(targetView);
    if (!cached) return null;
    skillsRef.current = cached.skills;
    setSkills(cached.skills);
    setTotal(cached.total);
    setHasMore(cached.hasMore);
    setNextPage(cached.nextPage);
    setError(null);
    return cached;
  }, []);

  const load = useCallback(
    async (targetView: LeaderboardView, page: number, mode: LoadMode) => {
      const token = ++requestId.current;
      if (mode === "append") setLoadingMore(true);
      else if (mode === "replace") setLoading(true);
      else setRefreshing(true);
      setError(null);
      try {
        const response = await api.skillsLeaderboard(targetView, page);
        if (token !== requestId.current) return;
        const nextSkills =
          mode === "append" ? mergeSkills(skillsRef.current, response.skills) : response.skills;
        applySkills(nextSkills);
        setTotal(response.total);
        setHasMore(response.hasMore);
        setNextPage(response.page + 1);
        const now = Date.now();
        setFetchedAt(now);
        writeLeaderboardCache(targetView, {
          fetchedAt: now,
          total: response.total,
          hasMore: response.hasMore,
          nextPage: response.page + 1,
          skills: nextSkills,
        });
      } catch (cause) {
        if (token !== requestId.current) return;
        setError(errorMessage(cause));
        if (mode === "replace") {
          applySkills([]);
          setTotal(0);
          setHasMore(false);
        }
      } finally {
        if (token === requestId.current) {
          setLoading(false);
          setLoadingMore(false);
          setRefreshing(false);
        }
      }
    },
    [api, applySkills],
  );

  /** 切到某个榜单：先吃缓存立即出内容，过期就后台静默刷新，没缓存才显示加载态。 */
  const openView = useCallback(
    (targetView: LeaderboardView) => {
      const cached = restoreCache(targetView);
      setFetchedAt(cached?.fetchedAt ?? 0);
      if (cached && isLeaderboardCacheFresh(cached)) return;
      if (!cached) {
        applySkills([]);
        setTotal(0);
        setHasMore(false);
        setNextPage(1);
      }
      void load(targetView, 0, cached ? "background" : "replace");
    },
    [applySkills, load, restoreCache],
  );

  useEffect(() => {
    if (!active || started.current) return;
    started.current = true;
    openView(view);
  }, [active, openView, view]);

  function changeView(next: LeaderboardView) {
    if (next === view) return;
    setView(next);
    openView(next);
  }

  function refresh() {
    void load(view, 0, "replace");
  }

  function loadMore() {
    void load(view, nextPage, "append");
  }

  const busy = loading || refreshing;
  const updatedLabel = fetchedAt ? t("discover.updatedAt", { time: formatTime(fetchedAt) }) : undefined;
  const note = error
    ? t("discover.staleHint", { summary: t("discover.summary", { count: skills.length, total }) })
    : t("discover.summary", { count: skills.length, total });

  const rows = skills.map((skill, index) => {
    const result = toSearchResult(skill);
    const change = changeLabel(skill);
    return (
      <div
        key={result.id}
        className="row row--result row--rank"
        data-result-row
        role="button"
        tabIndex={0}
        aria-label={`${skill.name} — ${t("search.previewPage")}`}
        title={t("search.previewPage")}
        onClick={() => onPreviewPage(result)}
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget) return;
          if (event.key !== "Enter" && event.key !== " ") return;
          event.preventDefault();
          onPreviewPage(result);
        }}
      >
        <span className="leaderboard-rank">{index + 1}</span>
        <span className="row__icon">
          <IconTile text={monogram(skill.name)} large />
        </span>
        <span className="row__text">
          <span className="row__title">
            {skill.name}
            {skill.isOfficial ? <span className="tag">{t("discover.official")}</span> : null}
          </span>
          <span className="row__sub mono">{skill.source}</span>
        </span>
        {change ? <span className="leaderboard-change">{change}</span> : null}
        <span className="row__meta">{skill.installs.toLocaleString()}</span>
        <span className="row__cta">
          <button
            className="btn btn--secondary btn--sm"
            type="button"
            disabled={!canMutate}
            aria-label={t("common.install")}
            onClick={(event) => {
              event.stopPropagation();
              onPrepareInstall({ source: skill.source, skillNames: [skill.name] });
            }}
          >
            <Download size={12} />
            {t("common.install")}
          </button>
          <button
            className="icon-btn"
            type="button"
            aria-label={t("search.previewPage")}
            title={t("search.previewPage")}
            onClick={(event) => {
              event.stopPropagation();
              onPreviewPage(result);
            }}
          >
            <ExternalLink size={13} />
          </button>
        </span>
      </div>
    );
  });

  return (
    <div className="view">
      <header className="view-header">
        <div className="view-header__text">
          <h1 className="view-title">{t("discover.title")}</h1>
          <p className="view-subtitle">
            {view === "hot" ? t("discover.subtitleHot") : t("discover.subtitleTrending")}
          </p>
        </div>
        <div className="view-actions">
          <Segmented
            ariaLabel={t("discover.title")}
            options={[
              { value: "trending", label: t("discover.trending") },
              { value: "hot", label: t("discover.hot") },
            ]}
            value={view}
            onChange={changeView}
          />
          <button
            className="btn btn--secondary btn--sm"
            type="button"
            onClick={refresh}
            disabled={busy}
            title={updatedLabel}
          >
            <RefreshCw size={12} />
            {busy ? t("common.running") : t("common.refresh")}
          </button>
        </div>
      </header>

      {error && skills.length === 0 ? (
        <EmptyState
          icon={TrendingUp}
          title={t("discover.errorTitle")}
          text={error}
          actions={
            <button className="btn btn--secondary btn--sm" type="button" onClick={refresh}>
              <RefreshCw size={12} />
              {t("common.refresh")}
            </button>
          }
        />
      ) : skills.length === 0 ? (
        <EmptyState
          icon={TrendingUp}
          title={loading ? t("common.running") : t("discover.empty")}
          text={loading ? t("discover.loading") : undefined}
        />
      ) : (
        <Group note={note}>
          <div>{rows}</div>
          {hasMore ? (
            <div className="leaderboard-more">
              <button
                className="btn btn--secondary btn--sm"
                type="button"
                onClick={loadMore}
                disabled={loadingMore}
              >
                {loadingMore ? t("common.running") : t("discover.loadMore")}
              </button>
            </div>
          ) : null}
        </Group>
      )}
    </div>
  );
}