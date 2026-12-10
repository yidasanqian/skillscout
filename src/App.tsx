import { RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { createAppUpdateApi } from "./api/appUpdate";
import {
  createSkillPagePreviewApi,
  openPageInBrowser,
  skillPageUrl,
  type PageBounds,
} from "./api/preview";
import { buildInstallArgs, buildRemoveArgs, buildUpdateArgs, createSkillsApi } from "./api/skills";
import { AppShell } from "./components/AppShell";
import { CommandDrawer, type CommandLogFocus } from "./components/CommandDrawer";
import { ConfirmDialog, type ConfirmDialogState } from "./components/ConfirmDialog";
import { Sheet } from "./components/Sheet";
import { SkillPreviewDialog, type SkillPreviewState } from "./components/SkillPreviewDialog";
import { SkillPagePreview, type PagePreviewState } from "./components/SkillPagePreview";
import { createTranslator, getInitialLocale, persistLocale } from "./i18n";
import { normalizeProxyUrl } from "./utils/proxy";
import type {
  AgentCatalogResponse,
  AppUpdateState,
  CommandOutputEvent,
  CommandResult,
  EnvironmentStatus,
  InstallDefaultsResponse,
  InstallDraft,
  Locale,
  Scope,
  SkillInstallRequest,
  SkillRecord,
  SkillSearchResult,
  UserSettings,
  ViewId,
} from "./types";
import { DashboardView } from "./views/DashboardView";
import { DiscoverView } from "./views/DiscoverView";
import { InstalledView } from "./views/InstalledView";
import { InstallView } from "./views/InstallView";
import { SearchView } from "./views/SearchView";
import { SettingsView } from "./views/SettingsView";

const SETTINGS_STORAGE_KEY = "skillscout:settings";
const PROJECT_PATH_STORAGE_KEY = "skillscout:lastProjectPath";

const defaultSettings: UserSettings = {
  defaultScope: "global",
};

const initialEnvironment: EnvironmentStatus = {
  overall: "checking",
  node: { name: "Node", ok: false, detail: "..." },
  npx: { name: "npx", ok: false, detail: "..." },
  skills: { name: "skills CLI", ok: false, detail: "..." },
  pathPreview: [],
};

const initialAgentCatalog: AgentCatalogResponse = {
  agents: [],
  coreDefaultAgents: [],
};

const initialInstallDefaults: InstallDefaultsResponse = {
  defaultAgents: [],
  lastSelectedAgents: [],
  detectedAgents: [],
  needsAgentSelection: true,
  defaultScope: "project",
  defaultCopy: false,
};

const initialAppUpdateState: AppUpdateState = {
  phase: "idle",
  downloadedBytes: 0,
};

function loadSettings(): UserSettings {
  try {
    const stored = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!stored) return defaultSettings;
    const parsed = JSON.parse(stored) as Partial<UserSettings> & { updateProxyUrl?: string };
    const { updateProxyUrl, ...rest } = parsed;
    return {
      ...defaultSettings,
      ...rest,
      networkProxyUrl: rest.networkProxyUrl ?? updateProxyUrl,
    };
  } catch {
    return defaultSettings;
  }
}

function persistSettings(settings: UserSettings) {
  window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
}

function isAgentCatalogLoaded(catalog: AgentCatalogResponse) {
  return Boolean(catalog.packagePath || catalog.version || catalog.error || catalog.agents.length > 0);
}

function loadLastProjectPath() {
  return window.localStorage.getItem(PROJECT_PATH_STORAGE_KEY) ?? "";
}

function createPendingCommand(args: string[]): CommandResult {
  return {
    id: `pending-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    status: "pending",
    command: navigator.userAgent.includes("Windows") ? "npx.cmd" : "npx",
    args,
    startedAt: new Date().toISOString(),
    stdout: "",
    stderr: "",
  };
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function isTauriRuntimeError(message: string) {
  return message.includes("Tauri desktop runtime");
}

export default function App() {
  const api = useMemo(() => createSkillsApi(), []);
  const appUpdateApi = useMemo(() => createAppUpdateApi(), []);
  const pagePreviewApi = useMemo(() => createSkillPagePreviewApi(), []);
  const [pagePreview, setPagePreview] = useState<PagePreviewState | null>(null);
  const [activeView, setActiveView] = useState<ViewId>("dashboard");
  const [locale, setLocaleState] = useState<Locale>(() => getInitialLocale());
  const t = useMemo(() => createTranslator(locale), [locale]);
  const [settings, setSettingsState] = useState<UserSettings>(() => loadSettings());
  const [environment, setEnvironment] = useState<EnvironmentStatus>(initialEnvironment);
  const [checkingEnvironment, setCheckingEnvironment] = useState(false);
  const [commands, setCommands] = useState<CommandResult[]>([]);
  const [logOpen, setLogOpen] = useState(false);
  const [logFocus, setLogFocus] = useState<CommandLogFocus | null>(null);
  const [installedSkills, setInstalledSkills] = useState<SkillRecord[]>([]);
  const [installedRawOutput, setInstalledRawOutput] = useState("");
  const [installedParsed, setInstalledParsed] = useState(true);
  const [installedLoading, setInstalledLoading] = useState(false);
  const [confirmState, setConfirmState] = useState<ConfirmDialogState | null>(null);
  const [mutationBusy, setMutationBusy] = useState(false);
  const [previewState, setPreviewState] = useState<SkillPreviewState | null>(null);
  const [agentCatalog, setAgentCatalog] = useState<AgentCatalogResponse>(initialAgentCatalog);
  const [installDefaults, setInstallDefaults] = useState<InstallDefaultsResponse>(initialInstallDefaults);
  const [agentMetadataLoading, setAgentMetadataLoading] = useState(false);
  const [installSheet, setInstallSheet] = useState<{ open: boolean; draft: InstallDraft | null }>({
    open: false,
    draft: null,
  });
  const [appUpdate, setAppUpdate] = useState<AppUpdateState>(initialAppUpdateState);
  const installedRequestId = useRef(0);
  const networkProxyUrlRef = useRef<string | undefined>(normalizeProxyUrl(settings.networkProxyUrl));
  const pagePreviewRef = useRef<PagePreviewState | null>(null);
  const pagePreviewMounted = useRef(false);

  const appendCommand = useCallback((command: CommandResult) => {
    setCommands((current) => [command, ...current].slice(0, 80));
  }, []);

  const replaceCommand = useCallback((pendingId: string, command: CommandResult) => {
    setCommands((current) => [command, ...current.filter((item) => item.id !== pendingId)].slice(0, 80));
  }, []);

  const appendCommandOutput = useCallback((event: CommandOutputEvent) => {
    setCommands((current) =>
      current.map((command) => {
        if (command.id !== event.commandId) return command;
        const key = event.stream;
        return {
          ...command,
          [key]: `${command[key]}${event.chunk}`,
        };
      }),
    );
  }, []);

  const checkEnvironment = useCallback(async () => {
    setCheckingEnvironment(true);
    setEnvironment((current) => ({ ...current, overall: "checking" }));
    try {
      const response = await api.checkEnvironment();
      setEnvironment(response.environment);
      appendCommand(response.command);
    } finally {
      setCheckingEnvironment(false);
    }
  }, [api, appendCommand]);

  const loadAgentMetadata = useCallback(async () => {
    setAgentMetadataLoading(true);
    try {
      let catalogResponse: AgentCatalogResponse;
      let defaultsResponse: InstallDefaultsResponse;

      try {
        const response = await api.skillsAgentMetadata();
        catalogResponse = response.catalog;
        defaultsResponse = response.installDefaults;

        if (!isAgentCatalogLoaded(catalogResponse)) {
          throw new Error("agent metadata returned an empty catalog");
        }
      } catch (error) {
        try {
          [catalogResponse, defaultsResponse] = await Promise.all([
            api.skillsAgentCatalog(),
            api.skillsInstallDefaults(),
          ]);
        } catch (fallbackError) {
          const message = fallbackError instanceof Error
            ? fallbackError.message
            : error instanceof Error
              ? error.message
              : String(fallbackError);
          setAgentCatalog({
            agents: [],
            coreDefaultAgents: [],
            error: message,
          });
          setInstallDefaults(initialInstallDefaults);
          return;
        }
      }

      setAgentCatalog(catalogResponse);
      setInstallDefaults(defaultsResponse);
    } finally {
      setAgentMetadataLoading(false);
    }
  }, [api]);

  const loadInstalled = useCallback(
    async (scope: Scope, agents: string[] = [], projectPath?: string) => {
      const requestId = installedRequestId.current + 1;
      installedRequestId.current = requestId;
      setInstalledLoading(true);
      try {
        const response = await api.skillsList(scope, agents, projectPath);
        if (requestId !== installedRequestId.current) return;
        setInstalledSkills(response.skills);
        setInstalledRawOutput(response.rawOutput);
        setInstalledParsed(response.parsed);
        appendCommand(response.command);
      } finally {
        if (requestId === installedRequestId.current) {
          setInstalledLoading(false);
        }
      }
    },
    [api, appendCommand],
  );

  const refreshInstalled = useCallback(
    (scope: Scope) => {
      void loadInstalled(scope, [], scope === "project" ? loadLastProjectPath() || undefined : undefined);
    },
    [loadInstalled],
  );

  const checkPaths = useCallback(
    (paths: string[]) => api.checkSymlinkPaths(paths),
    [api],
  );

  const checkAppUpdate = useCallback(async () => {
    const checkedAt = new Date().toISOString();
    setAppUpdate((current) => ({
      ...current,
      phase: "checking",
      checkedAt,
      error: undefined,
      downloadedBytes: 0,
      contentLength: undefined,
    }));

    try {
      const currentVersion = await appUpdateApi.getCurrentAppVersion();
      const update = await appUpdateApi.checkForAppUpdate(networkProxyUrlRef.current);
      setAppUpdate({
        phase: update ? "available" : "upToDate",
        currentVersion: update?.currentVersion ?? currentVersion,
        checkedAt,
        info: update ?? undefined,
        downloadedBytes: 0,
      });
    } catch (error) {
      const message = errorMessage(error);
      setAppUpdate((current) => ({
        ...current,
        phase: isTauriRuntimeError(message) ? "unsupported" : "error",
        checkedAt,
        error: message,
        downloadedBytes: 0,
        contentLength: undefined,
      }));
    }
  }, [appUpdateApi]);

  const downloadAppUpdate = useCallback(async () => {
    setAppUpdate((current) => ({
      ...current,
      phase: "downloading",
      error: undefined,
      downloadedBytes: 0,
      contentLength: undefined,
    }));

    try {
      await appUpdateApi.downloadAndInstallAppUpdate(
        (progress) => {
          setAppUpdate((current) => ({
            ...current,
            downloadedBytes: progress.downloadedBytes,
            contentLength: progress.contentLength,
          }));
        },
        networkProxyUrlRef.current,
      );
      setAppUpdate((current) => ({
        ...current,
        phase: "readyToRelaunch",
        error: undefined,
      }));
    } catch (error) {
      setAppUpdate((current) => ({
        ...current,
        phase: "error",
        error: errorMessage(error),
      }));
    }
  }, [appUpdateApi]);

  const relaunchApp = useCallback(async () => {
    try {
      await appUpdateApi.relaunchApp();
    } catch (error) {
      setAppUpdate((current) => ({
        ...current,
        phase: "error",
        error: errorMessage(error),
      }));
    }
  }, [appUpdateApi]);

  useEffect(() => {
    document.documentElement.lang = locale.split("-")[0];
    persistLocale(locale);
  }, [locale]);

  useEffect(() => {
    const proxy = normalizeProxyUrl(settings.networkProxyUrl);
    networkProxyUrlRef.current = proxy;
    // 安装/更新 skill 用的是 npx → git/npm/node 子进程，必须把代理同步进后端进程状态，
    // 否则只有应用更新走代理，技能克隆仍然直连。
    try {
      void api.setNetworkProxy(proxy).catch(() => undefined);
    } catch {
      // 浏览器模式没有 Tauri 运行时，代理只在桌面端生效。
    }
  }, [api, settings.networkProxyUrl]);

  useEffect(() => {
    void (async () => {
      await checkEnvironment();
      await loadAgentMetadata();
    })();
  }, [checkEnvironment, loadAgentMetadata]);

  useEffect(() => {
    void checkAppUpdate();
  }, [checkAppUpdate]);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    void listen<CommandOutputEvent>("skillscout://command-output", (event) => {
      appendCommandOutput(event.payload);
    }).then((cleanup) => {
      unlisten = cleanup;
    });
    return () => {
      unlisten?.();
    };
  }, [appendCommandOutput]);

  function setLocale(localeValue: Locale) {
    setLocaleState(localeValue);
  }

  function setSettings(next: UserSettings) {
    setSettingsState(next);
    persistSettings(next);
  }

  function closeConfirm() {
    // 确认框只在没有任务执行时存在：确认后它立即关闭，任务才开始跑。
    // 因此关闭永远安全，不再被 mutationBusy 卡住。
    setConfirmState(null);
  }

  function requestInstall(request: SkillInstallRequest) {
    if (mutationBusy) return;
    const args = buildInstallArgs(request);
    setConfirmState({
      title: t("confirm.installTitle"),
      confirmLabel: t("confirm.executeInstall"),
      rows: [
        { label: t("common.source"), value: request.source },
        { label: t("common.skills"), value: request.skillNames.join(", ") },
        { label: t("common.agent"), value: request.agents.join(", ") || t("common.none") },
        { label: t("common.scope"), value: request.scope === "global" ? t("common.global") : t("common.project") },
        ...(request.scope === "project"
          ? [{ label: t("install.projectPath"), value: request.projectPath || t("common.none") }]
          : []),
        { label: t("common.copy"), value: request.copy ? "--copy" : t("install.symlinkOrDefault") },
      ],
      args,
      onConfirm: async () => {
        const pendingCommand = createPendingCommand(args);
        appendCommand(pendingCommand);
        setLogFocus({ commandId: pendingCommand.id, filter: "add" });
        setLogOpen(true);
        setMutationBusy(true);
        setConfirmState(null);
        try {
          const response = await api.skillsAdd({ ...request, commandId: pendingCommand.id });
          replaceCommand(pendingCommand.id, response.command);
          await loadInstalled(request.scope, [], request.projectPath);
          setInstallSheet((current) => ({ ...current, open: false }));
        } finally {
          setMutationBusy(false);
        }
      },
    });
  }

  function requestRemove(skill: SkillRecord) {
    if (mutationBusy) return;
    const request = {
      skillName: skill.name,
      agents: skill.agents,
      scope: skill.scope,
      projectPath: skill.scope === "project" ? loadLastProjectPath() || undefined : undefined,
    };
    const args = buildRemoveArgs(request);
    setConfirmState({
      title: t("confirm.removeTitle"),
      confirmLabel: t("confirm.executeRemove"),
      danger: true,
      rows: [
        { label: t("common.skill"), value: skill.name },
        { label: t("common.agent"), value: skill.agents.join(", ") || t("common.none") },
        { label: t("common.scope"), value: skill.scope === "global" ? t("common.global") : t("common.project") },
      ],
      args,
      onConfirm: async () => {
        const pendingCommand = createPendingCommand(args);
        appendCommand(pendingCommand);
        setLogFocus({ commandId: pendingCommand.id, filter: "remove" });
        setLogOpen(true);
        setMutationBusy(true);
        setConfirmState(null);
        try {
          const response = await api.skillsRemove({ ...request, commandId: pendingCommand.id });
          replaceCommand(pendingCommand.id, response.command);
          await loadInstalled(skill.scope);
        } finally {
          setMutationBusy(false);
        }
      },
    });
  }

  function requestUpdate(skill: SkillRecord) {
    if (mutationBusy) return;
    const request = {
      skillName: skill.name,
      agents: skill.agents,
      scope: skill.scope,
      projectPath: skill.scope === "project" ? loadLastProjectPath() || undefined : undefined,
    };
    const args = buildUpdateArgs(request);
    setConfirmState({
      title: t("confirm.updateTitle"),
      confirmLabel: t("confirm.executeUpdate"),
      rows: [
        { label: t("common.skill"), value: skill.name },
        { label: t("common.agent"), value: skill.agents.join(", ") || t("common.none") },
        { label: t("common.scope"), value: skill.scope === "global" ? t("common.global") : t("common.project") },
      ],
      args,
      onConfirm: async () => {
        const pendingCommand = createPendingCommand(args);
        appendCommand(pendingCommand);
        setLogFocus({ commandId: pendingCommand.id, filter: "update" });
        setLogOpen(true);
        setMutationBusy(true);
        setConfirmState(null);
        try {
          const response = await api.skillsUpdate({ ...request, commandId: pendingCommand.id });
          replaceCommand(pendingCommand.id, response.command);
          await loadInstalled(skill.scope);
        } finally {
          setMutationBusy(false);
        }
      },
    });
  }

  function closePreview() {
    setPreviewState(null);
  }

  async function loadPreviewFile(skillPath: string, relativePath: string) {
    setPreviewState((current) =>
      current && current.path === skillPath
        ? {
            ...current,
            selectedPath: relativePath,
            file: { path: relativePath, content: null, loading: true },
          }
        : current,
    );
    try {
      const content = await api.readSkillFile(skillPath, relativePath);
      setPreviewState((current) =>
        current && current.path === skillPath && current.selectedPath === relativePath
          ? { ...current, file: { path: relativePath, content, loading: false } }
          : current,
      );
    } catch (error) {
      setPreviewState((current) =>
        current && current.path === skillPath && current.selectedPath === relativePath
          ? {
              ...current,
              file: {
                path: relativePath,
                content: null,
                loading: false,
                error: errorMessage(error),
              },
            }
          : current,
      );
    }
  }

  async function handlePreviewSkill(skill: SkillRecord) {
    setPreviewState({
      skillName: skill.name,
      path: skill.source,
      rootName: skill.name,
      entries: null,
      truncated: false,
      loading: true,
      selectedPath: null,
      file: null,
    });
    try {
      const tree = await api.skillTree(skill.source);
      setPreviewState((current) =>
        current && current.path === skill.source
          ? {
              ...current,
              entries: tree.entries,
              rootName: tree.rootName,
              truncated: tree.truncated,
              loading: false,
            }
          : current,
      );
      const preferred =
        tree.entries.find(
          (entry) => !entry.isDirectory && entry.path.toLowerCase() === "skill.md",
        ) ?? tree.entries.find((entry) => !entry.isDirectory);
      if (preferred) await loadPreviewFile(skill.source, preferred.path);
    } catch (error) {
      setPreviewState((current) =>
        current && current.path === skill.source
          ? { ...current, loading: false, error: errorMessage(error) }
          : current,
      );
    }
  }

  function selectPreviewFile(relativePath: string) {
    if (!previewState) return;
    void loadPreviewFile(previewState.path, relativePath);
  }

  const updatePagePreview = useCallback((patch: Partial<PagePreviewState>) => {
    const current = pagePreviewRef.current;
    if (!current) return;
    const next = { ...current, ...patch };
    pagePreviewRef.current = next;
    setPagePreview(next);
  }, []);

  const previewSkillPage = useCallback((result: SkillSearchResult) => {
    const next: PagePreviewState = { result, status: "loading" };
    pagePreviewRef.current = next;
    pagePreviewMounted.current = false;
    setPagePreview(next);
  }, []);

  const closePagePreview = useCallback(() => {
    if (!pagePreviewRef.current) return;
    pagePreviewRef.current = null;
    pagePreviewMounted.current = false;
    setPagePreview(null);
    void pagePreviewApi.close();
  }, [pagePreviewApi]);

  // 子 webview 只能按占位区域的几何定位；首次出现即创建，之后只同步尺寸。
  const layoutPagePreview = useCallback(
    (bounds: PageBounds) => {
      const preview = pagePreviewRef.current;
      if (!preview) return;
      if (pagePreviewMounted.current) {
        void pagePreviewApi.setBounds(bounds);
        return;
      }
      pagePreviewMounted.current = true;
      void pagePreviewApi
        .show(skillPageUrl(preview.result), bounds)
        .then(() => updatePagePreview({ status: "ready", error: undefined }))
        .catch((error) => {
          pagePreviewMounted.current = false;
          updatePagePreview({ status: "error", error: errorMessage(error) });
        });
    },
    [pagePreviewApi, updatePagePreview],
  );

  const navigate = useCallback(
    (view: ViewId) => {
      closePagePreview();
      setActiveView(view);
    },
    [closePagePreview],
  );

  useEffect(() => {
    void pagePreviewApi.closeStale();
    return () => {
      void pagePreviewApi.close();
    };
  }, [pagePreviewApi]);

  const canMutate = environment.overall === "ready";

  function prepareInstall(draft: InstallDraft) {
    setInstallSheet({ open: true, draft });
  }

  function openInstallSheet() {
    closePagePreview();
    setInstallSheet((current) => ({ ...current, open: true }));
  }

  function closeInstallSheet() {
    setInstallSheet((current) => ({ ...current, open: false }));
  }

  function openLog(commandId?: string) {
    setLogFocus(commandId ? { commandId, filter: "all" } : null);
    setLogOpen(true);
  }

  return (
    <>
      <AppShell
        activeView={activeView}
        environment={environment.overall}
        installedCount={installedSkills.length}
        agentCatalog={agentCatalog}
        agentMetadataLoading={agentMetadataLoading}
        appUpdate={appUpdate}
        logOpen={logOpen}
        t={t}
        onNavigate={navigate}
        onOpenInstall={openInstallSheet}
        onToggleLog={() => setLogOpen((current) => !current)}
        drawer={
          <CommandDrawer
            commands={commands}
            open={logOpen}
            focus={logFocus}
            t={t}
            onToggle={() => setLogOpen((current) => !current)}
          />
        }
      >
        <div className={`view-pane ${activeView === "dashboard" ? "is-active" : ""}`}>
          <DashboardView
            environment={environment}
            installedCount={installedSkills.length}
            checking={checkingEnvironment}
            agentCatalog={agentCatalog}
            installDefaults={installDefaults}
            agentMetadataLoading={agentMetadataLoading}
            recentCommands={commands}
            appUpdate={appUpdate}
            t={t}
            onRecheck={() => void checkEnvironment()}
            onReloadAgents={() => void loadAgentMetadata()}
            onCheckAppUpdate={() => void checkAppUpdate()}
            onOpenLog={openLog}
          />
        </div>

        <div className={`view-pane ${activeView === "discover" ? "is-active" : ""}`}>
          <DiscoverView
            api={api}
            active={activeView === "discover"}
            canMutate={canMutate}
            t={t}
            onPrepareInstall={prepareInstall}
            onPreviewPage={previewSkillPage}
          />
        </div>

        <div className={`view-pane ${activeView === "search" ? "is-active" : ""}`}>
          <SearchView
            api={api}
            canMutate={canMutate}
            t={t}
            installedSkills={installedSkills}
            onCommand={appendCommand}
            onPrepareInstall={prepareInstall}
            onUpdate={requestUpdate}
            onPreviewPage={previewSkillPage}
          />
        </div>

        <div className={`view-pane ${activeView === "installed" ? "is-active" : ""}`}>
          <InstalledView
            skills={installedSkills}
            rawOutput={installedRawOutput}
            loading={installedLoading}
            busy={mutationBusy}
            parsed={installedParsed}
            defaultScope={settings.defaultScope}
            agentCatalog={agentCatalog}
            t={t}
            onRefresh={refreshInstalled}
            onCheckPaths={checkPaths}
            onRemove={requestRemove}
            onUpdate={requestUpdate}
            onPreview={handlePreviewSkill}
            onOpenInstall={openInstallSheet}
          />
        </div>

        <div className={`view-pane ${activeView === "settings" ? "is-active" : ""}`}>
          <SettingsView
            locale={locale}
            settings={settings}
            environment={environment}
            agentCatalog={agentCatalog}
            agentMetadataLoading={agentMetadataLoading}
            appUpdate={appUpdate}
            t={t}
            onLocaleChange={setLocale}
            onSettingsChange={setSettings}
            onReloadAgents={() => void loadAgentMetadata()}
            onCheckAppUpdate={() => void checkAppUpdate()}
            onDownloadAppUpdate={() => void downloadAppUpdate()}
            onRelaunchApp={() => void relaunchApp()}
          />
        </div>

        {pagePreview ? (
          <SkillPagePreview
            state={pagePreview}
            t={t}
            onLayout={layoutPagePreview}
            onClose={closePagePreview}
            onOpenExternal={() =>
              void openPageInBrowser(skillPageUrl(pagePreview.result)).catch(() => undefined)
            }
          />
        ) : null}
      </AppShell>

      <Sheet
        open={installSheet.open}
        title={t("install.title")}
        subtitle={t("install.sheetSubtitle")}
        size="md"
        closeLabel={t("common.close")}
        onClose={closeInstallSheet}
        actions={
          <button
            className="icon-btn"
            type="button"
            onClick={() => void loadAgentMetadata()}
            disabled={agentMetadataLoading}
            aria-label={t("dashboard.reloadAgents")}
            title={t("dashboard.reloadAgents")}
          >
            <RefreshCw size={14} className={agentMetadataLoading ? "spin" : ""} />
          </button>
        }
      >
        <InstallView
          draft={installSheet.draft}
          agentCatalog={agentCatalog}
          installDefaults={installDefaults}
          agentMetadataLoading={agentMetadataLoading}
          canMutate={canMutate}
          busy={mutationBusy}
          t={t}
          onInstall={requestInstall}
          onCancel={closeInstallSheet}
        />
      </Sheet>

      <ConfirmDialog state={confirmState} t={t} onClose={closeConfirm} />
      <SkillPreviewDialog
        state={previewState}
        t={t}
        onClose={closePreview}
        onSelectFile={selectPreviewFile}
      />
    </>
  );
}
