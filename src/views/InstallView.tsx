import { open } from "@tauri-apps/plugin-dialog";
import { AlertCircle, Check, Download, FolderOpen, Search as SearchIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { buildInstallArgs, formatCommand } from "../api/skills";
import { CopyButton } from "../components/CopyButton";
import { IconTile } from "../components/IconTile";
import { Segmented } from "../components/Segmented";
import type { TFunction } from "../i18n";
import type {
  AgentInfo,
  AgentCatalogResponse,
  InstallDefaultsResponse,
  InstallDraft,
  Scope,
  SkillInstallRequest,
} from "../types";
import { monogram } from "../utils/monogram";

interface InstallViewProps {
  draft: InstallDraft | null;
  agentCatalog: AgentCatalogResponse;
  installDefaults: InstallDefaultsResponse;
  agentMetadataLoading: boolean;
  canMutate: boolean;
  busy: boolean;
  t: TFunction;
  onInstall: (request: SkillInstallRequest) => void;
  onCancel: () => void;
}

type AgentGroupId = "universal" | "detected" | "other" | "hidden";
const PROJECT_PATH_STORAGE_KEY = "skillscout:lastProjectPath";

function parseSkillNames(input: string) {
  return input
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function normalize(value: string) {
  return value.trim().toLowerCase();
}

function uniqueInstallDirs(agents: AgentInfo[], selectedAgents: string[], scope: Scope) {
  return new Set(
    selectedAgents
      .map((agentId) => agents.find((agent) => agent.id === agentId))
      .filter((agent): agent is AgentInfo => Boolean(agent))
      .map((agent) => (scope === "global" ? agent.globalSkillsDir : agent.projectSkillsDir))
      .filter((dir): dir is string => Boolean(dir)),
  );
}

function officialCopyDefault(agents: AgentInfo[], selectedAgents: string[], scope: Scope) {
  if (selectedAgents.length === 0) return false;
  return uniqueInstallDirs(agents, selectedAgents, scope).size <= 1;
}

function loadLastProjectPath() {
  return window.localStorage.getItem(PROJECT_PATH_STORAGE_KEY) ?? "";
}

function persistLastProjectPath(path: string) {
  const trimmed = path.trim();
  if (trimmed) window.localStorage.setItem(PROJECT_PATH_STORAGE_KEY, trimmed);
}

function joinDisplayPath(base: string, relativePath: string) {
  const normalizedBase = base.trim().replace(/[\\/]+$/, "");
  const normalizedRelative = relativePath.replace(/^[\\/]+/, "");
  if (!normalizedBase) return normalizedRelative;
  if (!normalizedRelative) return normalizedBase;
  return `${normalizedBase}/${normalizedRelative}`;
}

function groupLabel(group: AgentGroupId, t: TFunction) {
  if (group === "universal") return t("install.agentGroupUniversal");
  if (group === "detected") return t("install.agentGroupDetected");
  if (group === "hidden") return t("install.agentGroupHidden");
  return t("install.agentGroupOther");
}

function detectionLabel(agent: AgentInfo, t: TFunction) {
  if (agent.detectionStatus === "detected") return t("install.detected");
  if (agent.detectionStatus === "missing") return t("install.missing");
  return t("install.unknown");
}

function groupAgents(agents: AgentInfo[]) {
  return {
    universal: agents.filter((agent) => agent.isUniversal && !agent.hidden),
    detected: agents.filter((agent) => !agent.isUniversal && !agent.hidden && agent.detectionStatus === "detected"),
    other: agents.filter((agent) => !agent.isUniversal && !agent.hidden && agent.detectionStatus !== "detected"),
    hidden: agents.filter((agent) => agent.hidden),
  } satisfies Record<AgentGroupId, AgentInfo[]>;
}

const STEP_KEYS = ["install.step1", "install.step2", "install.step3", "install.step4"] as const;

export function InstallView({
  draft,
  agentCatalog,
  installDefaults,
  agentMetadataLoading,
  canMutate,
  busy,
  t,
  onInstall,
  onCancel,
}: InstallViewProps) {
  const [step, setStep] = useState(1);
  const [source, setSource] = useState(draft?.source ?? "anthropics/skills");
  const [skillInput, setSkillInput] = useState(draft?.skillNames.join(", ") ?? "frontend-design");
  const [agents, setAgents] = useState<string[]>([]);
  const [scope, setScope] = useState<Scope>(installDefaults.defaultScope);
  const [projectPath, setProjectPath] = useState(loadLastProjectPath);
  const [copy, setCopy] = useState(installDefaults.defaultCopy);
  const [copyTouched, setCopyTouched] = useState(false);
  const [agentQuery, setAgentQuery] = useState("");

  useEffect(() => {
    if (!draft) return;
    setSource(draft.source);
    setSkillInput(draft.skillNames.join(", "));
    setStep(1);
  }, [draft]);

  useEffect(() => {
    const detectedCatalogIds = new Set(
      agentCatalog.agents.filter((agent) => agent.detectionStatus === "detected").map((agent) => agent.id),
    );
    setAgents(installDefaults.defaultAgents.filter((agent) => detectedCatalogIds.has(agent)));
    setScope(installDefaults.defaultScope);
    setCopy(installDefaults.defaultCopy);
    setCopyTouched(false);
  }, [agentCatalog.agents, installDefaults.defaultAgents, installDefaults.defaultScope, installDefaults.defaultCopy]);

  const skillNames = useMemo(() => parseSkillNames(skillInput), [skillInput]);
  const visibleAgents = useMemo(() => {
    const query = normalize(agentQuery);
    if (!query) return agentCatalog.agents;
    return agentCatalog.agents.filter((agent) =>
      normalize(`${agent.id} ${agent.displayName} ${agent.projectSkillsDir} ${agent.globalSkillsDir ?? ""}`).includes(
        query,
      ),
    );
  }, [agentCatalog.agents, agentQuery]);
  const groupedAgents = useMemo(() => groupAgents(visibleAgents), [visibleAgents]);
  const computedCopyDefault = useMemo(
    () => officialCopyDefault(agentCatalog.agents, agents, scope),
    [agentCatalog.agents, agents, scope],
  );

  useEffect(() => {
    if (!copyTouched) setCopy(computedCopyDefault);
  }, [computedCopyDefault, copyTouched]);

  const request = useMemo<SkillInstallRequest>(
    () => ({
      source: source.trim(),
      skillNames,
      agents,
      scope,
      projectPath: scope === "project" ? projectPath.trim() : undefined,
      copy,
    }),
    [agents, copy, projectPath, scope, skillNames, source],
  );

  const error = agentCatalog.error
    ? t("install.catalogUnavailable")
    : !source.trim()
      ? t("install.missingSource")
      : skillNames.length === 0
        ? t("install.missingSkill")
        : agents.length === 0
          ? t("install.missingAgent")
          : scope === "project" && !projectPath.trim()
            ? t("install.missingProjectPath")
            : "";
  const installDirs = Array.from(uniqueInstallDirs(agentCatalog.agents, agents, scope));
  const displayInstallDirs = installDirs.map((dir) => (scope === "project" ? joinDisplayPath(projectPath, dir) : dir));
  const command = formatCommand(buildInstallArgs(request));

  function toggleAgent(agentId: string) {
    setAgents((current) =>
      current.includes(agentId) ? current.filter((item) => item !== agentId) : [...current, agentId],
    );
  }

  function changeCopy(next: boolean) {
    setCopy(next);
    setCopyTouched(true);
  }

  function changeProjectPath(next: string) {
    const trimmed = next.trim();
    setProjectPath(trimmed);
    persistLastProjectPath(trimmed);
  }

  async function chooseProjectPath() {
    const selected = await open({
      directory: true,
      multiple: false,
      title: t("install.projectPathDialogTitle"),
    });
    if (typeof selected === "string") changeProjectPath(selected);
  }

  return (
    <>
      <div className="sheet__body">
        <div className="install">
          <div className="install__steps">
            {[1, 2, 3, 4].map((item) => (
              <button
                key={item}
                className={`install__step ${step === item ? "is-active" : ""} ${step > item ? "is-done" : ""}`}
                type="button"
                onClick={() => setStep(item)}
              >
                <span>{step > item ? <Check size={10} strokeWidth={3} /> : item}</span>
                {t(STEP_KEYS[item - 1])}
              </button>
            ))}
          </div>

          {step === 1 ? (
            <div className="field">
              <label className="field">
                <span className="field__label">{t("common.source")}</span>
                <input
                  className="input input--mono"
                  value={source}
                  onChange={(event) => setSource(event.target.value)}
                  placeholder={t("install.sourcePlaceholder")}
                  spellCheck={false}
                />
              </label>
              <label className="field">
                <span className="field__label">{t("install.skillNames")}</span>
                <input
                  className="input"
                  value={skillInput}
                  onChange={(event) => setSkillInput(event.target.value)}
                  placeholder={t("install.skillPlaceholder")}
                  spellCheck={false}
                />
              </label>
              <div className="field">
                <span className="field__label">{t("common.skills")}</span>
                <div className="chips">
                  {skillNames.length > 0 ? (
                    skillNames.map((skill) => (
                      <span key={skill} className="chip chip--static">
                        {skill}
                      </span>
                    ))
                  ) : (
                    <span className="muted">{t("common.none")}</span>
                  )}
                </div>
              </div>
            </div>
          ) : null}

          {step === 2 ? (
            <>
              {agentCatalog.error ? <div className="notice notice--warning">{agentCatalog.error}</div> : null}
              <div className="install-search">
                <div className="search-field">
                  <SearchIcon size={15} />
                  <input
                    className="input"
                    value={agentQuery}
                    onChange={(event) => setAgentQuery(event.target.value)}
                    placeholder={t("install.agentSearch")}
                  />
                </div>
                <span className="muted">
                  {agentMetadataLoading
                    ? t("top.catalogLoading")
                    : t("install.selectedAgents", { count: agents.length })}
                </span>
              </div>
              {(["universal", "detected", "other", "hidden"] as AgentGroupId[]).map((group) => {
                const items = groupedAgents[group];
                if (items.length === 0) return null;
                return (
                  <div className="group" key={group}>
                    <div className="group__head">
                      <h3 className="group__title">{groupLabel(group, t)}</h3>
                    </div>
                    <div className="agent-list">
                      {items.map((agent) => (
                        <button
                          key={agent.id}
                          className={`agent-row ${agents.includes(agent.id) ? "is-active" : ""}`}
                          type="button"
                          onClick={() => toggleAgent(agent.id)}
                          disabled={Boolean(agentCatalog.error)}
                        >
                          <IconTile text={monogram(agent.displayName)} />
                          <span className="row__text">
                            <span className="row__title">
                              {agent.displayName}
                              <span className="tag">{agent.id}</span>
                            </span>
                            <span className="row__sub">
                              {detectionLabel(agent, t)} · {agent.projectSkillsDir || agent.globalSkillsDir || "—"}
                            </span>
                          </span>
                          <span className="agent-row__check">
                            <Check size={10} />
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </>
          ) : null}

          {step === 3 ? (
            <div className="field">
              <div className="field">
                <span className="field__label">{t("common.scope")}</span>
                <Segmented
                  ariaLabel={t("common.scope")}
                  value={scope}
                  onChange={setScope}
                  options={[
                    { value: "project", label: t("common.project") },
                    { value: "global", label: t("common.global") },
                  ]}
                />
              </div>
              {scope === "project" ? (
                <div className="field">
                  <span className="field__label">{t("install.projectPath")}</span>
                  <div className="input-group">
                    <input
                      className="input input--mono"
                      value={projectPath}
                      onChange={(event) => changeProjectPath(event.target.value)}
                      placeholder={t("install.projectPathPlaceholder")}
                      spellCheck={false}
                    />
                    <button className="btn btn--secondary" type="button" onClick={() => void chooseProjectPath()}>
                      <FolderOpen size={14} />
                      {t("install.chooseProjectPath")}
                    </button>
                  </div>
                  <span className="hint hint--flush">{t("install.projectPathHint")}</span>
                </div>
              ) : null}
              <div className="field">
                <span className="field__label">{t("install.installMode")}</span>
                <Segmented
                  ariaLabel={t("install.installMode")}
                  value={copy ? "copy" : "symlink"}
                  onChange={(value) => changeCopy(value === "copy")}
                  options={[
                    { value: "symlink", label: t("install.symlinkMode") },
                    { value: "copy", label: t("install.copyMode") },
                  ]}
                />
                <span className="hint hint--flush">
                  {t("install.copyDefaultHint", {
                    mode: computedCopyDefault ? t("install.copyMode") : t("install.symlinkMode"),
                  })}
                </span>
              </div>
              <div className="field">
                <span className="field__label">{t("install.targetDirs")}</span>
                <div className="install-dirs">
                  {displayInstallDirs.length > 0 ? (
                    displayInstallDirs.map((dir) => <code key={dir}>{dir}</code>)
                  ) : (
                    <span className="muted">{t("common.none")}</span>
                  )}
                </div>
              </div>
            </div>
          ) : null}

          {step === 4 ? (
            <div className="summary">
              <div className="summary__row">
                <span>{t("common.source")}</span>
                <strong>{request.source || t("common.none")}</strong>
              </div>
              <div className="summary__row">
                <span>{t("common.skills")}</span>
                <strong>{request.skillNames.join(", ") || t("common.none")}</strong>
              </div>
              <div className="summary__row">
                <span>{t("common.agent")}</span>
                <strong>{request.agents.join(", ") || t("common.none")}</strong>
              </div>
              <div className="summary__row">
                <span>{t("common.scope")}</span>
                <strong>{request.scope === "global" ? t("common.global") : t("common.project")}</strong>
              </div>
              {request.scope === "project" ? (
                <div className="summary__row">
                  <span>{t("install.projectPath")}</span>
                  <strong>{request.projectPath || t("common.none")}</strong>
                </div>
              ) : null}
              <div className="summary__row">
                <span>{t("install.installMode")}</span>
                <strong>{request.copy ? t("install.copyMode") : t("install.symlinkMode")}</strong>
              </div>
            </div>
          ) : null}

          {error && step === 4 ? (
            <div className="notice notice--warning">
              <AlertCircle size={14} />
              <span>{error}</span>
            </div>
          ) : null}

          <div className="install-command">
            <span className="field__label">{t("install.commandHint")}</span>
            <div className="command-line">
              <code title={command}>{command}</code>
              <CopyButton t={t} label={t("common.copy")} value={command} />
            </div>
          </div>
        </div>
      </div>

      <div className="sheet__footer sheet__footer--split">
        <button className="btn btn--secondary" type="button" onClick={onCancel}>
          {t("common.cancel")}
        </button>
        <div className="sheet__footer-right">
          <button className="btn btn--secondary" type="button" onClick={() => setStep(step - 1)} disabled={step === 1}>
            {t("install.previous")}
          </button>
          {step < 4 ? (
            <button className="btn btn--secondary" type="button" onClick={() => setStep(step + 1)}>
              {t("install.next")}
            </button>
          ) : null}
          <button
            className="btn btn--primary"
            type="button"
            onClick={() => onInstall(request)}
            disabled={!canMutate || busy || Boolean(error)}
          >
            <Download size={13} />
            {t("install.ready")}
          </button>
        </div>
      </div>
    </>
  );
}