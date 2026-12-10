import { Download, ExternalLink, Search as SearchIcon, Upload, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import type { SkillsApi } from "../api/skills";
import { CopyButton } from "../components/CopyButton";
import { EmptyState } from "../components/EmptyState";
import { IconTile } from "../components/IconTile";
import { Group } from "../components/Panel";
import type { TFunction } from "../i18n";
import type { CommandResult, InstallDraft, SkillRecord, SkillSearchResult } from "../types";
import { formatTerminalOutput } from "../utils/terminal";
import { monogram } from "../utils/monogram";
import { findInstalledSkill } from "../utils/installed";

interface SearchViewProps {
  api: SkillsApi;
  canMutate: boolean;
  t: TFunction;
  installedSkills: SkillRecord[];
  onCommand: (command: CommandResult) => void;
  onPrepareInstall: (draft: InstallDraft) => void;
  onUpdate: (skill: SkillRecord) => void;
  onPreviewPage: (result: SkillSearchResult) => void;
}

const EXAMPLES = ["frontend-design", "design-taste-frontend", "office-pptx"];

function inferSkillName(source: string) {
  return source.split(/[\\/@]/).filter(Boolean).at(-1) ?? "";
}

export function SearchView({
  api,
  canMutate,
  t,
  installedSkills,
  onCommand,
  onPrepareInstall,
  onUpdate,
  onPreviewPage,
}: SearchViewProps) {
  const [query, setQuery] = useState("chrome-cdp-kit");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<SkillSearchResult[]>([]);
  const [rawOutput, setRawOutput] = useState("");
  const [selected, setSelected] = useState<SkillSearchResult | null>(null);
  const [rawSource, setRawSource] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const rows = useMemo(
    () =>
      results.map((result) => ({
        result,
        installed: findInstalledSkill(installedSkills, result.name),
      })),
    [results, installedSkills],
  );

  useEffect(() => {
    function focusSearch(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "f") {
        event.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    }
    window.addEventListener("keydown", focusSearch);
    return () => window.removeEventListener("keydown", focusSearch);
  }, []);

  async function runSearch(term = query) {
    const value = term.trim();
    if (!value) return;
    setQuery(value);
    setLoading(true);
    try {
      const response = await api.skillsFind(value);
      setResults(response.results);
      setRawOutput(response.rawOutput);
      setSelected(response.results[0] ?? null);
      onCommand(response.command);
    } finally {
      setLoading(false);
    }
  }

  function clearResults() {
    setResults([]);
    setRawOutput("");
    setSelected(null);
    setQuery("");
    inputRef.current?.focus();
  }

  function prepareSelected(result: SkillSearchResult) {
    setSelected(result);
    onPrepareInstall({ source: result.source, skillNames: [result.name] });
  }

  function prepareRaw() {
    const source = rawSource.trim();
    if (!source) return;
    const name = inferSkillName(source);
    onPrepareInstall({ source, skillNames: name ? [name] : [] });
  }

  function handleListKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const rows = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>("[data-result-row]"),
    );
    const active = document.activeElement as HTMLElement | null;
    const index = active ? rows.indexOf(active) : -1;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      rows[Math.min(index + 1, rows.length - 1)]?.focus();
    } else {
      event.preventDefault();
      if (index <= 0) inputRef.current?.focus();
      else rows[index - 1]?.focus();
    }
  }

  const hasResults = results.length > 0;

  return (
    <div className="view">
      <header className="view-header">
        <div className="view-header__text">
          <h1 className="view-title">{t("search.title")}</h1>
          <p className="view-subtitle">{t("search.subtitle")}</p>
        </div>
      </header>

      <div className="search-bar">
        <div className="search-field">
          <SearchIcon size={15} />
          <input
            ref={inputRef}
            className="input"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void runSearch();
              } else if (event.key === "ArrowDown" && hasResults) {
                event.preventDefault();
                listRef.current?.querySelector<HTMLElement>("[data-result-row]")?.focus();
              }
            }}
            placeholder={t("search.placeholder")}
            aria-label={t("search.title")}
            spellCheck={false}
          />
          {query ? (
            <button
              className="icon-btn search-field__clear"
              type="button"
              onClick={() => {
                setQuery("");
                inputRef.current?.focus();
              }}
              aria-label={t("common.none")}
            >
              <X size={13} />
            </button>
          ) : null}
        </div>
        <button
          className="btn btn--primary"
          type="button"
          onClick={() => void runSearch()}
          disabled={loading || !query.trim()}
        >
          <SearchIcon size={14} />
          {loading ? t("common.running") : t("common.search")}
        </button>
      </div>

      {hasResults ? (
        <Group
          title={t("search.resultsCount", { count: results.length })}
          action={
            <button className="btn btn--plain btn--sm" type="button" onClick={clearResults}>
              <X size={12} />
              {t("search.clear")}
            </button>
          }
        >
          <div onKeyDown={handleListKeyDown} ref={listRef}>
            {rows.map(({ result, installed }) => (
              <div
                key={result.id}
                className={`row row--result ${selected?.id === result.id ? "is-selected" : ""}`}
                data-result-row
                role="button"
                tabIndex={0}
                aria-label={`${result.name} — ${t("search.previewPage")}`}
                title={t("search.previewPage")}
                onFocus={() => setSelected(result)}
                onClick={() => onPreviewPage(result)}
                onKeyDown={(event) => {
                  if (event.target !== event.currentTarget) return;
                  if (event.key !== "Enter" && event.key !== " ") return;
                  event.preventDefault();
                  onPreviewPage(result);
                }}
              >
                <span className="row__icon">
                  <IconTile text={monogram(result.name)} large />
                </span>
                <span className="row__text">
                  <span className="row__title">
                    {result.name}
                    {result.tags?.slice(0, 3).map((tag) => (
                      <span className="tag" key={tag}>
                        {tag}
                      </span>
                    ))}
                  </span>
                  <span className="row__sub mono">{result.source}</span>
                  <span className="row__desc">{result.description}</span>
                </span>
                <span className="row__cta">
                  {installed ? (
                    <button
                      className="btn btn--secondary btn--sm"
                      type="button"
                      disabled={!canMutate}
                      onClick={(event) => {
                        event.stopPropagation();
                        onUpdate(installed);
                      }}
                    >
                      <Upload size={12} />
                      {t("common.update")}
                    </button>
                  ) : (
                    <button
                      className="btn btn--secondary btn--sm"
                      type="button"
                      disabled={!canMutate}
                      onClick={(event) => {
                        event.stopPropagation();
                        prepareSelected(result);
                      }}
                    >
                      <Download size={12} />
                      {t("common.install")}
                    </button>
                  )}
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
            ))}
          </div>
        </Group>
      ) : (
        <EmptyState
          icon={SearchIcon}
          title={t("search.emptyTitle")}
          text={rawOutput ? t("search.noResults") : t("search.emptyQuery")}
          actions={
            <div className="search-examples">
              {t("search.examples")}
              {EXAMPLES.map((example) => (
                <button
                  key={example}
                  className="chip"
                  type="button"
                  onClick={() => void runSearch(example)}
                >
                  {example}
                </button>
              ))}
            </div>
          }
        />
      )}

      <details className="disclosure" open={Boolean(rawOutput)}>
        <summary className="disclosure__summary">
          <span className="disclosure__chevron">›</span>
          {t("common.rawOutput")}
        </summary>
        <div className="disclosure__body">
          <pre className="code-block">{formatTerminalOutput(rawOutput, t("common.none"))}</pre>
        </div>
      </details>

      <Group title={t("search.rawGroup")}>
        <div className="search-raw">
          <label className="field">
            <span className="field__label">{t("search.rawSource")}</span>
            <input
              className="input input--mono"
              value={rawSource}
              onChange={(event) => setRawSource(event.target.value)}
              placeholder="org/repo 或 https://github.com/org/repo"
              spellCheck={false}
            />
          </label>
          <button
            className="btn btn--secondary"
            type="button"
            onClick={prepareRaw}
            disabled={!canMutate || !rawSource.trim()}
          >
            {t("search.useRaw")}
          </button>
          {rawSource ? <CopyButton t={t} label={t("common.copy")} value={rawSource} /> : null}
        </div>
      </Group>
    </div>
  );
}