import { PackageCheck, RefreshCw, Trash2, Upload } from "lucide-react";
import { useEffect, useState } from "react";
import { buildRemoveArgs, buildUpdateArgs, formatCommand } from "../api/skills";
import { CopyButton } from "../components/CopyButton";
import { EmptyState } from "../components/EmptyState";
import { IconTile } from "../components/IconTile";
import { Group } from "../components/Panel";
import { Segmented } from "../components/Segmented";
import type { TFunction } from "../i18n";
import type { AgentCatalogResponse, AgentInfo, Scope, SkillRecord } from "../types";
import { formatTerminalOutput } from "../utils/terminal";
import { monogram } from "../utils/monogram";

interface InstalledViewProps {
  skills: SkillRecord[];
  rawOutput: string;
  loading: boolean;
  busy: boolean;
  parsed: boolean;
  defaultScope: Scope;
  agentCatalog: AgentCatalogResponse;
  t: TFunction;
  onRefresh: (scope: Scope) => void;
  onCheckPaths: (paths: string[]) => Promise<string[]>;
  onRemove: (skill: SkillRecord) => void;
  onUpdate: (skill: SkillRecord) => void;
  onPreview: (skill: SkillRecord) => void;
  onOpenInstall: () => void;
}

function normalizePath(path: string) {
  return path.replaceAll("\\", "/").replace(/\/+$/, "");
}

function normalizeAgentName(name: string) {
  return name.trim().toLowerCase().replace(/[\s_-]+/g, "");
}

function agentNameMatches(agent: AgentInfo, name: string) {
  const normalized = normalizeAgentName(name);
  return normalized === normalizeAgentName(agent.id) || normalized === normalizeAgentName(agent.displayName);
}

function explicitLinkedAgents(skill: SkillRecord, agents: AgentInfo[]) {
  if (skill.agents.length === 0) return [];
  return agents.filter((agent) => skill.agents.some((name) => agentNameMatches(agent, name)));
}

function projectRootFromSource(canonicalDir: string, agents: AgentInfo[]) {
  for (const agent of agents) {
    const relativeDir = normalizePath(agent.projectSkillsDir);
    if (!relativeDir || relativeDir.startsWith("/")) continue;
    if (canonicalDir.endsWith(`/${relativeDir}`)) {
      return canonicalDir.slice(0, -relativeDir.length - 1);
    }
  }
  return null;
}

function agentInstallDir(skill: SkillRecord, agent: AgentInfo, canonicalDir: string, catalog: AgentCatalogResponse) {
  if (skill.scope === "global") return agent.globalSkillsDir ?? null;
  const projectDir = normalizePath(agent.projectSkillsDir);
  if (!projectDir) return null;
  if (projectDir.startsWith("/")) return projectDir;
  const projectRoot = projectRootFromSource(canonicalDir, catalog.agents);
  return projectRoot ? `${projectRoot}/${projectDir}` : null;
}

function symlinkPaths(skill: SkillRecord, catalog: AgentCatalogResponse): string[] {
  const normalizedSource = normalizePath(skill.source);
  const lastSlash = normalizedSource.lastIndexOf("/");
  if (lastSlash < 0) return [];
  const canonicalDir = normalizedSource.substring(0, lastSlash);
  const paths = explicitLinkedAgents(skill, catalog.agents).flatMap((agent) => {
    const dir = agentInstallDir(skill, agent, canonicalDir, catalog);
    if (!dir) return [];
    const normalizedDir = normalizePath(dir);
    if (normalizedDir === canonicalDir) return [];
    return [`${normalizedDir}/${skill.name}`];
  });
  return [...new Set(paths)];
}

function shortDate(value: string | undefined) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString();
}

function agentsSummary(skill: SkillRecord, t: TFunction) {
  if (skill.agents.length === 0) return t("installed.agentsEmpty");
  const shown = skill.agents.slice(0, 2).join(", ");
  return skill.agents.length > 2 ? `${shown} +${skill.agents.length - 2}` : shown;
}

export function InstalledView({
  skills,
  rawOutput,
  loading,
  busy,
  parsed,
  defaultScope,
  agentCatalog,
  t,
  onRefresh,
  onCheckPaths,
  onRemove,
  onUpdate,
  onPreview,
  onOpenInstall,
}: InstalledViewProps) {
  const [scope, setScope] = useState<Scope>(defaultScope);
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
  const [verifiedPathsById, setVerifiedPathsById] = useState<Map<string, string[]>>(new Map());

  function toggleRow(id: string) {
    setExpandedRows((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  useEffect(() => {
    let cancelled = false;
    const pathToSkillId = new Map<string, string>();
    const allPaths: string[] = [];
    for (const skill of skills) {
      for (const path of symlinkPaths(skill, agentCatalog)) {
        if (!pathToSkillId.has(path)) {
          allPaths.push(path);
          pathToSkillId.set(path, skill.id);
        }
      }
    }
    if (allPaths.length === 0) {
      setVerifiedPathsById(new Map());
      return () => {
        cancelled = true;
      };
    }
    void onCheckPaths(allPaths)
      .then((existing) => {
        if (cancelled) return;
        const result = new Map<string, string[]>();
        for (const path of existing) {
          const skillId = pathToSkillId.get(path);
          if (skillId) {
            const current = result.get(skillId) ?? [];
            current.push(path);
            result.set(skillId, current);
          }
        }
        setVerifiedPathsById(result);
      })
      .catch(() => {
        if (!cancelled) setVerifiedPathsById(new Map());
      });
    return () => {
      cancelled = true;
    };
  }, [skills, agentCatalog, onCheckPaths]);

  useEffect(() => {
    onRefresh(scope);
  }, [onRefresh, scope]);

  return (
    <div className="view">
      <header className="view-header">
        <div className="view-header__text">
          <h1 className="view-title">{t("installed.title")}</h1>
          <p className="view-subtitle">{t("installed.subtitle")}</p>
        </div>
        <div className="view-actions">
          <button
            className="btn btn--secondary btn--sm"
            type="button"
            onClick={() => onRefresh(scope)}
            disabled={loading}
          >
            <RefreshCw size={13} className={loading ? "spin" : ""} />
            {t("common.refresh")}
          </button>
        </div>
      </header>

      <div className="view-bar">
        <Segmented
          ariaLabel={t("common.scope")}
          value={scope}
          onChange={setScope}
          options={[
            { value: "global", label: t("common.global") },
            { value: "project", label: t("common.project") },
          ]}
        />
        <span className="view-bar__count">{t("installed.items", { count: skills.length })}</span>
      </div>
      <p className="hint">{t("installed.scopeOnlyHint")}</p>

      {!parsed ? <div className="notice notice--warning">{t("installed.parseFailed")}</div> : null}

      <Group>
        {skills.length === 0 ? (
          <EmptyState
            icon={PackageCheck}
            title={t("installed.emptyTitle")}
            text={t("installed.emptyText")}
            actions={
              <button className="btn btn--primary" type="button" onClick={onOpenInstall}>
                {t("nav.install")}
              </button>
            }
          />
        ) : (
          skills.map((skill) => {
            const links = verifiedPathsById.get(skill.id) ?? [];
            const expanded = expandedRows.has(skill.id);
            const updated = shortDate(skill.updatedAt);
            return (
              <div className="skill-row" key={skill.id}>
                <button className="skill-row__main" type="button" onClick={() => onPreview(skill)}>
                  <IconTile text={monogram(skill.name)} large />
                  <span className="row__text">
                    <span className="row__title">{skill.name}</span>
                    <span className="row__sub mono" title={skill.source}>
                      {skill.source}
                    </span>
                  </span>
                  <span className="skill-row__meta" title={skill.agents.join(", ")}>
                    <span>{agentsSummary(skill, t)}</span>
                    {updated ? <span title={skill.updatedAt}>{updated}</span> : null}
                  </span>
                </button>
                <div className="skill-row__actions">
                  <button
                    className="icon-btn"
                    type="button"
                    onClick={() => onUpdate(skill)}
                    aria-label={t("common.update")}
                    title={busy ? t("common.running") : t("common.update")}
                    disabled={busy}
                  >
                    <Upload size={14} />
                  </button>
                  <button
                    className="icon-btn icon-btn--danger"
                    type="button"
                    onClick={() => onRemove(skill)}
                    aria-label={t("common.remove")}
                    title={busy ? t("common.running") : t("common.remove")}
                    disabled={busy}
                  >
                    <Trash2 size={14} />
                  </button>
                  <CopyButton
                    t={t}
                    label={t("installed.copyCommand")}
                    value={() =>
                      `${formatCommand(
                        buildUpdateArgs({ skillName: skill.name, agents: skill.agents, scope: skill.scope }),
                      )}\n${formatCommand(
                        buildRemoveArgs({ skillName: skill.name, agents: skill.agents, scope: skill.scope }),
                      )}`
                    }
                  />
                </div>
                {links.length > 0 ? (
                  <div className="skill-row__links">
                    <button className="link-toggle" type="button" onClick={() => toggleRow(skill.id)}>
                      {expanded
                        ? t("installed.symlinkCollapse")
                        : t("installed.symlinkPaths", { count: links.length })}
                    </button>
                    {expanded ? (
                      <div className="symlink-list">
                        {links.map((path) => (
                          <div key={path} className="symlink-item">
                            <span aria-hidden="true">↳</span>
                            <span>{path}</span>
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            );
          })
        )}
      </Group>

      <details className="disclosure">
        <summary className="disclosure__summary">
          <span className="disclosure__chevron">›</span>
          {t("common.rawOutput")}
        </summary>
        <div className="disclosure__body">
          <pre className="code-block">{formatTerminalOutput(rawOutput, t("common.none"))}</pre>
        </div>
      </details>
    </div>
  );
}