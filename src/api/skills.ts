import type {
  AgentCatalogResponse,
  AgentMetadataResponse,
  CheckEnvironmentResponse,
  CommandResult,
  InstallDefaultsResponse,
  LeaderboardPage,
  LeaderboardView,
  Scope,
  SkillInstallRequest,
  SkillRemoveRequest,
  SkillsFindResponse,
  SkillsListResponse,
  SkillsMutationResponse,
  SkillTreeResponse,
  SkillUpdateRequest,
} from "../types";
import { invoke } from "@tauri-apps/api/core";
import { requireTauriRuntime } from "./tauriRuntime";

export interface SkillsApi {
  checkEnvironment(): Promise<CheckEnvironmentResponse>;
  skillsAgentMetadata(): Promise<AgentMetadataResponse>;
  skillsAgentCatalog(): Promise<AgentCatalogResponse>;
  skillsInstallDefaults(): Promise<InstallDefaultsResponse>;
  skillsFind(query: string): Promise<SkillsFindResponse>;
  skillsLeaderboard(view: LeaderboardView, page: number): Promise<LeaderboardPage>;
  skillsList(scope: Scope, agents: string[], projectPath?: string): Promise<SkillsListResponse>;
  skillsAdd(request: SkillInstallRequest): Promise<SkillsMutationResponse>;
  skillsRemove(request: SkillRemoveRequest): Promise<SkillsMutationResponse>;
  skillsUpdate(request: SkillUpdateRequest): Promise<SkillsMutationResponse>;
  checkSymlinkPaths(paths: string[]): Promise<string[]>;
  skillTree(path: string): Promise<SkillTreeResponse>;
  readSkillFile(path: string, relativePath: string): Promise<string>;
  setNetworkProxy(proxy?: string): Promise<void>;
}

function getNpxBinaryName() {
  return navigator.userAgent.includes("Windows") ? "npx.cmd" : "npx";
}

export function toAgentCliId(agent: string) {
  return agent.trim().toLowerCase().replace(/[\s_]+/g, "-").replace(/-+/g, "-");
}

function isGitHubShorthandSource(source: string) {
  return /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(source.trim());
}

function hasInlineSkillSelector(source: string) {
  return /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+@[A-Za-z0-9_.-]+$/.test(source.trim());
}

function installSourceAndSkillFlags(source: string, skillNames: string[]) {
  const trimmedSource = source.trim();
  if (skillNames.length === 1 && isGitHubShorthandSource(trimmedSource)) {
    return {
      source: `${trimmedSource}@${skillNames[0]}`,
      skillNames: [],
    };
  }
  if (hasInlineSkillSelector(trimmedSource)) {
    return {
      source: trimmedSource,
      skillNames: [],
    };
  }
  return {
    source: trimmedSource,
    skillNames,
  };
}

function buildSkillsCommandArgs(args: string[]) {
  return ["--yes", "skills", ...args];
}

export function buildInstallArgs(request: SkillInstallRequest) {
  const installTarget = installSourceAndSkillFlags(request.source, request.skillNames);
  const args = buildSkillsCommandArgs(["add", installTarget.source]);

  installTarget.skillNames.forEach((skillName) => {
    args.push("--skill", skillName);
  });

  request.agents.forEach((agent) => {
    args.push("--agent", toAgentCliId(agent));
  });

  args.push(request.scope === "global" ? "-g" : "-p");
  args.push("-y");

  if (request.copy) {
    args.push("--copy");
  }

  return args;
}

export function buildRemoveArgs(request: SkillRemoveRequest) {
  const args = buildSkillsCommandArgs(["remove", request.skillName]);

  request.agents.forEach((agent) => {
    args.push("--agent", toAgentCliId(agent));
  });

  args.push(request.scope === "global" ? "-g" : "-p");
  args.push("-y");

  return args;
}

export function buildUpdateArgs(request: SkillUpdateRequest) {
  // update 不接受 --agent：CLI 会把它当未知选项，后面的值退化成 skill 名。
  const args = buildSkillsCommandArgs(["update", request.skillName]);

  args.push(request.scope === "global" ? "-g" : "-p");
  args.push("-y");

  return args;
}

export function formatCommand(args: string[]) {
  return `${getNpxBinaryName()} ${args
    .map((arg) => (/\s/.test(arg) ? JSON.stringify(arg) : arg))
    .join(" ")}`;
}

function invokeTauri<T>(
  command: string,
  args?: Record<string, unknown>,
  purpose = "SkillScout CLI operations",
) {
  requireTauriRuntime(purpose);
  return invoke<T>(command, args);
}

function createTauriSkillsApi(): SkillsApi {
  return {
    checkEnvironment() {
      return invokeTauri<CheckEnvironmentResponse>("check_environment");
    },
    skillsAgentMetadata() {
      return invokeTauri<AgentMetadataResponse>("skills_agent_metadata");
    },
    skillsAgentCatalog() {
      return invokeTauri<AgentCatalogResponse>("skills_agent_catalog");
    },
    skillsInstallDefaults() {
      return invokeTauri<InstallDefaultsResponse>("skills_install_defaults");
    },
    skillsFind(query) {
      return invokeTauri<SkillsFindResponse>("skills_find", { query });
    },
    skillsLeaderboard(view, page) {
      return invokeTauri<LeaderboardPage>("skills_leaderboard", { view, page }, "skills.sh leaderboard");
    },
    skillsList(scope, agents, projectPath) {
      return invokeTauri<SkillsListResponse>("skills_list", { scope, agents, projectPath });
    },
    skillsAdd(request) {
      return invokeTauri<SkillsMutationResponse>("skills_add", { request });
    },
    skillsRemove(request) {
      return invokeTauri<SkillsMutationResponse>("skills_remove", { request });
    },
    skillsUpdate(request) {
      return invokeTauri<SkillsMutationResponse>("skills_update", { request });
    },
    checkSymlinkPaths(paths) {
      return invokeTauri<string[]>("check_symlink_paths", { paths });
    },
    skillTree(path) {
      return invokeTauri<SkillTreeResponse>("skill_tree", { path });
    },
    readSkillFile(path, relativePath) {
      return invokeTauri<string>("read_skill_file", { path, relativePath });
    },
    setNetworkProxy(proxy) {
      return invokeTauri<void>("set_network_proxy", { proxy: proxy ?? null });
    },
  };
}

export function createSkillsApi(): SkillsApi {
  return createTauriSkillsApi();
}
