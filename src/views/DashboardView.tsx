import {
  CircleAlert,
  Cpu,
  FolderTree,
  LayoutGrid,
  ListChecks,
  Package,
  PackageSearch,
  RefreshCw,
  ScanEye,
  Tag,
  Terminal,
} from "lucide-react";
import { formatCommand } from "../api/skills";
import { IconTile } from "../components/IconTile";
import { Group, Row } from "../components/Panel";
import { StatusDot } from "../components/StatusDot";
import { CopyButton } from "../components/CopyButton";
import type { TFunction } from "../i18n";
import type {
  AgentCatalogResponse,
  AppUpdateState,
  CommandResult,
  EnvironmentStatus,
  InstallDefaultsResponse,
} from "../types";

interface DashboardViewProps {
  environment: EnvironmentStatus;
  installedCount: number;
  checking: boolean;
  agentCatalog: AgentCatalogResponse;
  installDefaults: InstallDefaultsResponse;
  agentMetadataLoading: boolean;
  recentCommands: CommandResult[];
  appUpdate: AppUpdateState;
  t: TFunction;
  onRecheck: () => void;
  onReloadAgents: () => void;
  onCheckAppUpdate: () => void;
  onOpenLog: (commandId?: string) => void;
}

export function DashboardView({
  environment,
  installedCount,
  checking,
  agentCatalog,
  installDefaults,
  agentMetadataLoading,
  recentCommands,
  appUpdate,
  t,
  onRecheck,
  onReloadAgents,
  onCheckAppUpdate,
  onOpenLog,
}: DashboardViewProps) {
  const detected = agentCatalog.agents.filter((agent) => agent.detectionStatus === "detected");
  const updateBusy = appUpdate.phase === "checking";
  const updateAvailable = appUpdate.phase === "available";
  const envChecks = [environment.node, environment.npx, environment.skills];
  const envIcons = [Cpu, Package, Terminal];

  return (
    <div className="view">
      <section className="about-hero">
        <img className="about-hero__icon" src="/app-icon.png" width={56} height={56} alt="" />
        <div className="about-hero__text">
          <h1 className="about-hero__name">{t("app.name")}</h1>
          <p className="about-hero__meta">
            {t("about.version", { version: appUpdate.currentVersion ?? "—" })}
            {updateAvailable
              ? ` · ${t("top.updateAvailable", { version: appUpdate.info?.latestVersion ?? "-" })}`
              : ""}
          </p>
        </div>
        <div className="about-hero__action">
          <button
            className="btn btn--secondary btn--sm"
            type="button"
            onClick={onCheckAppUpdate}
            disabled={updateBusy}
          >
            <RefreshCw size={13} className={updateBusy ? "spin" : ""} />
            {updateBusy ? t("settings.update.phase.checking") : t("settings.update.checkNow")}
          </button>
        </div>
      </section>

      <Group
        title={t("dashboard.cliVersion")}
        note={environment.checkedAt
          ? `${t("dashboard.lastChecked")}: ${new Date(environment.checkedAt).toLocaleTimeString()}`
          : undefined}
        action={
          <button className="btn btn--plain btn--sm" type="button" onClick={onRecheck} disabled={checking}>
            <RefreshCw size={13} className={checking ? "spin" : ""} />
            {t("dashboard.recheck")}
          </button>
        }
      >
        {envChecks.map((check, index) => {
          const Icon = envIcons[index];
          return (
            <Row
              key={check.name}
              icon={<IconTile icon={Icon} />}
              title={check.name}
              subtitle={check.detail}
              value={
                <>
                  <StatusDot value={check.ok ? "success" : "danger"} />
                  {check.ok ? t("top.ready") : t("top.missing")}
                </>
              }
            />
          );
        })}
        <Row
          title={t("dashboard.installedCount")}
          icon={<IconTile icon={PackageSearch} tone="accent" />}
          value={installedCount}
        />
      </Group>

      <Group
        title={t("dashboard.agentCatalog")}
        note={agentMetadataLoading ? t("top.catalogLoading") : agentCatalog.version ? `skills@${agentCatalog.version}` : ""}
        action={
          <button
            className="btn btn--plain btn--sm"
            type="button"
            onClick={onReloadAgents}
            disabled={agentMetadataLoading}
          >
            <RefreshCw size={13} className={agentMetadataLoading ? "spin" : ""} />
            {t("dashboard.reloadAgents")}
          </button>
        }
      >
        <Row icon={<IconTile icon={Tag} />} title={t("dashboard.catalogVersion")} value={agentCatalog.version ?? "—"} />
        <Row
          icon={<IconTile icon={LayoutGrid} />}
          title={t("settings.agentCount")}
          value={agentCatalog.agents.length}
        />
        <Row
          icon={<IconTile icon={ScanEye} />}
          title={t("dashboard.detectedAgents")}
          value={detected.length}
          subtitle={detected.map((agent) => agent.displayName).join(", ") || t("common.none")}
        />
        <Row
          icon={<IconTile icon={ListChecks} />}
          title={t("dashboard.cliDefaults")}
          value={installDefaults.defaultAgents.length}
          subtitle={installDefaults.defaultAgents.join(", ") || t("common.none")}
        />
        {agentCatalog.packagePath ? (
          <Row
            icon={<IconTile icon={FolderTree} />}
            title={t("settings.catalogPath")}
            subtitle={<span className="mono">{agentCatalog.packagePath}</span>}
          />
        ) : agentCatalog.error ? (
          <Row
            icon={<IconTile icon={CircleAlert} tone="danger" />}
            title={t("top.catalogError")}
            subtitle={agentCatalog.error}
          />
        ) : null}
      </Group>

      <Group
        title={t("dashboard.recent")}
        action={
          <button className="btn btn--plain btn--sm" type="button" onClick={() => onOpenLog()}>
            {t("dashboard.viewAll")}
          </button>
        }
      >
        {recentCommands.length === 0 ? (
          <div className="row">
            <span className="row__text">
              <span className="row__sub">{t("log.empty")}</span>
            </span>
          </div>
        ) : (
          recentCommands.slice(0, 5).map((command) => (
            <button
              key={command.id}
              type="button"
              className="row row--button"
              onClick={() => onOpenLog(command.id)}
            >
              <span className="row__icon">
                <IconTile icon={Terminal} />
              </span>
              <span className="row__text">
                <span className="row__title mono" title={formatCommand(command.args)}>
                  {formatCommand(command.args)}
                </span>
              </span>
              <span className="row__value">
                <StatusDot value={command.status} />
                {command.durationMs ? `${command.durationMs}ms` : t("common.running")}
              </span>
            </button>
          ))
        )}
      </Group>

      <Group
        title={t("dashboard.pathPreview")}
        action={<CopyButton t={t} label={t("common.copy")} value={() => environment.pathPreview.join("\n")} />}
      >
        {environment.pathPreview.length === 0 ? (
          <div className="row">
            <span className="row__text">
              <span className="row__sub">{t("common.none")}</span>
            </span>
          </div>
        ) : (
          environment.pathPreview.map((path) => (
            <div className="row" key={path}>
              <span className="row__text">
                <span className="row__title mono" title={path}>
                  {path}
                </span>
              </span>
            </div>
          ))
        )}
      </Group>
    </div>
  );
}