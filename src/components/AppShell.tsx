import {
  Download,
  Home,
  Minus,
  PackageCheck,
  RotateCcw,
  Search,
  Settings,
  Square,
  TerminalSquare,
  TrendingUp,
  X,
} from "lucide-react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { ReactNode } from "react";
import { isTauriRuntime } from "../api/tauriRuntime";
import type { TFunction } from "../i18n";
import type { AgentCatalogResponse, AppUpdateState, EnvironmentOverall, ViewId } from "../types";
import { StatusDot } from "./StatusDot";

interface AppShellProps {
  activeView: ViewId;
  children: ReactNode;
  drawer: ReactNode;
  environment: EnvironmentOverall;
  installedCount: number;
  agentCatalog: AgentCatalogResponse;
  agentMetadataLoading: boolean;
  appUpdate: AppUpdateState;
  logOpen: boolean;
  t: TFunction;
  onNavigate: (view: ViewId) => void;
  onOpenInstall: () => void;
  onToggleLog: () => void;
}

type Platform = "mac" | "win" | "linux";

function detectPlatform(): Platform {
  const ua = navigator.userAgent;
  if (/Macintosh|Mac OS X/i.test(ua)) return "mac";
  if (/Windows/i.test(ua)) return "win";
  return "linux";
}

const platform = detectPlatform();
const isDesktopRuntime = isTauriRuntime();

const navItems: Array<{ id: ViewId; icon: typeof Home; labelKey: Parameters<TFunction>[0] }> = [
  { id: "dashboard", icon: Home, labelKey: "nav.dashboard" },
  { id: "discover", icon: TrendingUp, labelKey: "nav.discover" },
  { id: "search", icon: Search, labelKey: "nav.search" },
  { id: "installed", icon: PackageCheck, labelKey: "nav.installed" },
];

function environmentLabel(environment: EnvironmentOverall, t: TFunction) {
  if (environment === "ready") return t("top.ready");
  if (environment === "partial") return t("top.partial");
  if (environment === "missing") return t("top.missing");
  return t("top.checking");
}

function environmentTone(environment: EnvironmentOverall) {
  if (environment === "ready") return "ready";
  if (environment === "partial") return "partial";
  if (environment === "missing") return "missing";
  return "checking";
}

function updateEntryLabel(appUpdate: AppUpdateState, t: TFunction) {
  if (appUpdate.phase === "available") {
    return t("top.updateAvailable", { version: appUpdate.info?.latestVersion ?? "-" });
  }
  if (appUpdate.phase === "readyToRelaunch") return t("top.updateReady");
  return t("top.updateFailed");
}

function WindowControls({ t }: { t: TFunction }) {
  const appWindow = getCurrentWindow();
  return (
    <div className="win-controls">
      <button
        className="win-control"
        type="button"
        aria-label={t("window.minimize")}
        onClick={() => void appWindow.minimize()}
      >
        <Minus size={12} />
      </button>
      <button
        className="win-control"
        type="button"
        aria-label={t("window.maximize")}
        onClick={() => void appWindow.toggleMaximize()}
      >
        <Square size={10} />
      </button>
      <button
        className="win-control win-control--close"
        type="button"
        aria-label={t("window.close")}
        onClick={() => void appWindow.close()}
      >
        <X size={13} />
      </button>
    </div>
  );
}

export function AppShell({
  activeView,
  children,
  drawer,
  environment,
  installedCount,
  agentCatalog,
  agentMetadataLoading,
  appUpdate,
  logOpen,
  t,
  onNavigate,
  onOpenInstall,
  onToggleLog,
}: AppShellProps) {
  const updateVisible = ["available", "readyToRelaunch", "error"].includes(appUpdate.phase);
  const catalogSummary = agentMetadataLoading
    ? t("top.catalogLoading")
    : agentCatalog.error
      ? t("top.catalogError")
      : t("top.catalogSummary", {
          version: agentCatalog.version ?? "-",
          count: agentCatalog.agents.length,
        });

  return (
    <div className="app" data-platform={platform}>
      <aside className="sidebar">
        <div className="sidebar__top" data-tauri-drag-region>
          <span className="sidebar__brand" data-tauri-drag-region>
            <span className="brand-mark">S</span>
            SkillScout
          </span>
        </div>

        <nav className="sidebar__nav" aria-label={t("nav.sectionViews")}>
          <div className="sidebar__group">
            <div className="sidebar__group-title">{t("nav.sectionViews")}</div>
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`nav-item ${activeView === item.id ? "is-active" : ""}`}
                  onClick={() => onNavigate(item.id)}
                  aria-current={activeView === item.id ? "page" : undefined}
                >
                  <Icon size={15} strokeWidth={1.9} />
                  {t(item.labelKey)}
                  {item.id === "installed" && installedCount > 0 ? (
                    <span className="nav-item__badge">{installedCount}</span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <div className="sidebar__group">
            <div className="sidebar__group-title">{t("nav.sectionSystem")}</div>
            <button
              type="button"
              className={`nav-item ${activeView === "settings" ? "is-active" : ""}`}
              onClick={() => onNavigate("settings")}
              aria-current={activeView === "settings" ? "page" : undefined}
            >
              <Settings size={15} strokeWidth={1.9} />
              {t("nav.settings")}
            </button>
          </div>
        </nav>

        <div className="sidebar__footer">
          {updateVisible ? (
            <button type="button" className="sidebar__update" onClick={() => onNavigate("settings")}>
              <RotateCcw size={12} />
              {updateEntryLabel(appUpdate, t)}
            </button>
          ) : null}
          <div className="sidebar__status">
            <StatusDot value={environmentTone(environment)} />
            {t("top.env")}: {environmentLabel(environment, t)}
          </div>
          <div className="sidebar__meta" title={catalogSummary}>
            {catalogSummary}
          </div>
        </div>
      </aside>

      <div className="main">
        <div className="toolbar" data-tauri-drag-region>
          <div className="toolbar__spacer" data-tauri-drag-region />
          <div className="toolbar__actions">
            <button type="button" className="btn btn--primary btn--sm" onClick={onOpenInstall}>
              <Download size={13} />
              {t("nav.install")}
            </button>
            <button
              type="button"
              className={`icon-btn ${logOpen ? "is-active" : ""}`}
              onClick={onToggleLog}
              aria-label={t("top.log")}
              aria-pressed={logOpen}
              title={t("top.log")}
            >
              <TerminalSquare size={15} />
            </button>
          </div>
          {isDesktopRuntime && platform === "win" ? <WindowControls t={t} /> : null}
        </div>

        <div className="content">{children}</div>
        {drawer}
      </div>
    </div>
  );
}