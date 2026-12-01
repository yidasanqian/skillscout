import {
  AlertCircle,
  CheckCircle2,
  DownloadCloud,
  Globe,
  Languages,
  Network,
  RefreshCw,
  RotateCcw,
  Timer,
} from "lucide-react";
import { CopyButton } from "../components/CopyButton";
import { IconTile } from "../components/IconTile";
import { Group } from "../components/Panel";
import { Segmented } from "../components/Segmented";
import { StatusDot } from "../components/StatusDot";
import type { TFunction } from "../i18n";
import type {
  AgentCatalogResponse,
  AppUpdateState,
  EnvironmentStatus,
  Locale,
  Scope,
  UserSettings,
} from "../types";

interface SettingsViewProps {
  locale: Locale;
  settings: UserSettings;
  agentCatalog: AgentCatalogResponse;
  environment: EnvironmentStatus;
  agentMetadataLoading: boolean;
  appUpdate: AppUpdateState;
  t: TFunction;
  onLocaleChange: (locale: Locale) => void;
  onSettingsChange: (settings: UserSettings) => void;
  onReloadAgents: () => void;
  onCheckAppUpdate: () => void;
  onDownloadAppUpdate: () => void;
  onRelaunchApp: () => void;
}

function formatDate(value: string | undefined, locale: Locale, fallback: string) {
  if (!value) return fallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function formatBytes(value: number) {
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / 1024 / 1024).toFixed(1)} MB`;
}

function progressPercent(appUpdate: AppUpdateState) {
  if (!appUpdate.contentLength) return null;
  return Math.min(100, Math.round((appUpdate.downloadedBytes / appUpdate.contentLength) * 100));
}

function updateStatusLabel(appUpdate: AppUpdateState, t: TFunction) {
  switch (appUpdate.phase) {
    case "checking":
      return t("settings.update.phase.checking");
    case "upToDate":
      return t("settings.update.phase.upToDate");
    case "available":
      return t("settings.update.phase.available");
    case "downloading":
      return t("settings.update.phase.downloading");
    case "readyToRelaunch":
      return t("settings.update.phase.readyToRelaunch");
    case "error":
      return t("settings.update.phase.error");
    case "unsupported":
      return t("settings.update.phase.unsupported");
    default:
      return t("settings.update.phase.idle");
  }
}

export function SettingsView({
  locale,
  settings,
  agentCatalog,
  environment,
  agentMetadataLoading,
  appUpdate,
  t,
  onLocaleChange,
  onSettingsChange,
  onReloadAgents,
  onCheckAppUpdate,
  onDownloadAppUpdate,
  onRelaunchApp,
}: SettingsViewProps) {
  const universalDir = agentCatalog.agents.find((agent) => agent.isUniversal)?.projectSkillsDir ?? "—";
  const updateProgress = progressPercent(appUpdate);
  const updateBusy = appUpdate.phase === "checking" || appUpdate.phase === "downloading";
  const latestVersion =
    appUpdate.info?.latestVersion ?? (appUpdate.phase === "upToDate" ? appUpdate.currentVersion : undefined) ?? "—";

  function patchSettings(patch: Partial<UserSettings>) {
    onSettingsChange({ ...settings, ...patch });
  }

  return (
    <div className="view">
      <header className="view-header">
        <div className="view-header__text">
          <h1 className="view-title">{t("settings.title")}</h1>
          <p className="view-subtitle">{t("settings.subtitle")}</p>
        </div>
      </header>

      <Group title={t("settings.general")}>
        <div className="setting-row">
          <IconTile icon={Languages} tone="accent" />
          <span className="setting-row__label">{t("settings.language")}</span>
          <div className="setting-row__control">
            <Segmented
              ariaLabel={t("settings.language")}
              value={locale}
              onChange={onLocaleChange}
              options={[
                { value: "zh-CN", label: "简体中文" },
                { value: "en-US", label: "English" },
              ]}
            />
          </div>
        </div>
        <div className="setting-row">
          <IconTile icon={Globe} />
          <span className="setting-row__label">{t("settings.listScope")}</span>
          <div className="setting-row__control">
            <Segmented
              ariaLabel={t("settings.listScope")}
              value={settings.defaultScope}
              onChange={(value: Scope) => patchSettings({ defaultScope: value })}
              options={[
                { value: "global", label: t("common.global") },
                { value: "project", label: t("common.project") },
              ]}
            />
          </div>
        </div>
        <div className="setting-row">
          <IconTile icon={Timer} />
          <span className="setting-row__label">{t("settings.timeout")}</span>
          <span className="row__value">{t("settings.timeoutValue")}</span>
        </div>
      </Group>

      <Group
        title={t("settings.update.title")}
        action={
          <span className="status-chip">
            <StatusDot value={appUpdate.phase} />
            {updateStatusLabel(appUpdate, t)}
          </span>
        }
      >
        <div className="setting-row">
          <span className="setting-row__label">{t("settings.update.currentVersion")}</span>
          <span className="row__value">{appUpdate.currentVersion ?? "—"}</span>
        </div>
        <div className="setting-row">
          <span className="setting-row__label">{t("settings.update.latestVersion")}</span>
          <span className="row__value">{latestVersion}</span>
        </div>
        <div className="setting-row">
          <span className="setting-row__label">{t("settings.update.lastChecked")}</span>
          <span className="row__value">
            {formatDate(appUpdate.checkedAt, locale, t("settings.update.notChecked"))}
          </span>
        </div>
        <div className="setting-row">
          <IconTile icon={Network} />
          <span className="setting-row__label">{t("settings.update.proxy")}</span>
          <div className="setting-row__control">
            <input
              className="input input--mono"
              value={settings.updateProxyUrl ?? ""}
              onChange={(event) => patchSettings({ updateProxyUrl: event.target.value })}
              placeholder={t("settings.update.proxyPlaceholder")}
              spellCheck={false}
              disabled={updateBusy}
            />
          </div>
        </div>
        {appUpdate.phase === "downloading" ? (
          <div className="setting-row">
            <div className="progress" style={{ width: "100%" }}>
              <div className="progress__bar" style={{ width: `${updateProgress ?? 12}%` }} />
            </div>
            <span className="row__value">
              {appUpdate.contentLength
                ? t("settings.update.progressKnown", {
                    downloaded: formatBytes(appUpdate.downloadedBytes),
                    total: formatBytes(appUpdate.contentLength),
                    percent: updateProgress ?? 0,
                  })
                : t("settings.update.progressUnknown", {
                    downloaded: formatBytes(appUpdate.downloadedBytes),
                  })}
            </span>
          </div>
        ) : null}
        <div className="setting-row">
          <span className="setting-row__label">{t("settings.update.actions")}</span>
          <div className="setting-row__control">
            <button className="btn btn--secondary btn--sm" type="button" onClick={onCheckAppUpdate} disabled={updateBusy}>
              <RefreshCw size={13} className={appUpdate.phase === "checking" ? "spin" : ""} />
              {t("settings.update.checkNow")}
            </button>
            {appUpdate.phase === "available" ? (
              <button className="btn btn--primary btn--sm" type="button" onClick={onDownloadAppUpdate}>
                <DownloadCloud size={13} />
                {t("settings.update.downloadAndInstall")}
              </button>
            ) : null}
            {appUpdate.phase === "readyToRelaunch" ? (
              <button className="btn btn--primary btn--sm" type="button" onClick={onRelaunchApp}>
                <RotateCcw size={13} />
                {t("settings.update.relaunch")}
              </button>
            ) : null}
          </div>
        </div>
      </Group>

      {appUpdate.error ? (
        <div className="notice notice--danger">
          <AlertCircle size={14} />
          <span>{appUpdate.error}</span>
        </div>
      ) : appUpdate.phase === "upToDate" ? (
        <div className="notice">
          <CheckCircle2 size={14} />
          <span>{t("settings.update.upToDateCopy")}</span>
        </div>
      ) : null}

      {appUpdate.info?.body ? (
        <details className="disclosure">
          <summary className="disclosure__summary">
            <span className="disclosure__chevron">›</span>
            {t("settings.update.releaseNotes")}
          </summary>
          <div className="disclosure__body">
            <p className="row__desc">{appUpdate.info.body}</p>
          </div>
        </details>
      ) : null}

      <Group
        title={t("settings.officialCatalog")}
        note={agentCatalog.packagePath ?? agentCatalog.error ?? t("dashboard.catalogNotLoaded")}
        action={
          <button
            className="btn btn--plain btn--sm"
            type="button"
            onClick={onReloadAgents}
            disabled={agentMetadataLoading}
          >
            <RefreshCw size={13} className={agentMetadataLoading ? "spin" : ""} />
            {agentCatalog.version ?? "—"}
          </button>
        }
      >
        <div className="setting-row">
          <span className="setting-row__label">{t("settings.agentCount")}</span>
          <span className="row__value">{agentCatalog.agents.length}</span>
        </div>
        <div className="setting-row">
          <span className="setting-row__label">{t("install.agentGroupUniversal")}</span>
          <span className="row__value">
            {agentCatalog.agents.filter((agent) => agent.isUniversal).length}
          </span>
        </div>
        <div className="setting-row">
          <span className="setting-row__label">{t("dashboard.detectedAgents")}</span>
          <span className="row__value">
            {agentCatalog.agents.filter((agent) => agent.detectionStatus === "detected").length}
          </span>
        </div>
        <div className="setting-row">
          <span className="setting-row__label">{t("settings.catalogPath")}</span>
          <span className="row__value mono" title={universalDir}>
            {universalDir}
          </span>
        </div>
      </Group>

      <Group
        title={t("settings.pathPreview")}
        action={
          <CopyButton
            t={t}
            label={t("common.copy")}
            value={() => environment.pathPreview.join("\n")}
          />
        }
      >
        {environment.pathPreview.length === 0 ? (
          <div className="setting-row">
            <span className="row__value">{t("common.none")}</span>
          </div>
        ) : (
          environment.pathPreview.map((path) => (
            <div className="setting-row" key={path}>
              <span className="row__title mono" title={path}>
                {path}
              </span>
            </div>
          ))
        )}
      </Group>
    </div>
  );
}