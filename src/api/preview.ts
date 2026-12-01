import { LogicalPosition, LogicalSize } from "@tauri-apps/api/dpi";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Webview } from "@tauri-apps/api/webview";
import { openUrl } from "@tauri-apps/plugin-opener";
import type { SkillSearchResult } from "../types";
import { isTauriRuntime, requireTauriRuntime } from "./tauriRuntime";

const SKILLS_PAGE_ORIGIN = "https://www.skills.sh";
const SKILLS_PAGE_URL = /^https:\/\/(?:www\.)?skills\.sh\/\S+/i;
const PREVIEW_WEBVIEW_LABEL = "skill-page-preview";
const SKILLS_PAGE_BACKGROUND: [number, number, number] = [11, 11, 12];

/** 子 webview 的窗口内逻辑像素位置与尺寸，取自占位区域的 getBoundingClientRect。 */
export interface PageBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SkillPagePreviewApi {
  show(url: string, bounds: PageBounds): Promise<void>;
  setBounds(bounds: PageBounds): Promise<void>;
  close(): Promise<void>;
  closeStale(): Promise<void>;
}

/** 技能页地址：优先用 CLI 打印的链接，缺失或异常时按 source/name 拼装。 */
export function skillPageUrl(result: Pick<SkillSearchResult, "name" | "source" | "pageUrl">) {
  const provided = result.pageUrl?.trim();
  if (provided && SKILLS_PAGE_URL.test(provided)) {
    return provided.replace(/^https:\/\/skills\.sh\//i, `${SKILLS_PAGE_ORIGIN}/`);
  }
  const segments = `${sourcePath(result.source)}/${result.name}`
    .split("/")
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment));
  return `${SKILLS_PAGE_ORIGIN}/${segments.join("/")}`;
}

/** skills.sh 的页面路径用 owner/repo，CLI 对 URL 型 source 打印的也是 GitHub 仓库。 */
function sourcePath(source: string) {
  const trimmed = source.trim();
  const github = /^https?:\/\/github\.com\/([^/]+)\/([^/#?]+)/i.exec(trimmed);
  return github ? `${github[1]}/${github[2]}` : trimmed;
}

export async function openPageInBrowser(url: string) {
  if (!isTauriRuntime()) {
    window.open(url, "_blank", "noopener,noreferrer");
    return;
  }
  await openUrl(url);
}

/**
 * 技能页在应用内以子 webview 呈现。
 *
 * 原生 webview 永远盖在同一窗口的 HTML 之上，无法放进对话框里，因此它只贴在
 * 内容区的一个占位块上，标题栏与侧栏仍是普通 HTML，可点可关闭。
 */
export function createSkillPagePreviewApi(): SkillPagePreviewApi {
  let webview: Webview | null = null;
  let generation = 0;

  async function closeStaleWebviews() {
    if (!isTauriRuntime()) return;
    const webviews = await Webview.getAll().catch(() => []);
    await Promise.all(
      webviews
        .filter((item) => item.label === PREVIEW_WEBVIEW_LABEL)
        .map((item) => item.close().catch(() => undefined)),
    );
  }

  async function closeCurrent() {
    generation += 1;
    const current = webview;
    webview = null;
    if (current) await current.close().catch(() => undefined);
  }

  return {
    async show(url, bounds) {
      requireTauriRuntime("Skill page preview");
      await closeCurrent();
      // 热重载或异常退出可能留下同 label 的残留，先清掉再建。
      await closeStaleWebviews();
      const token = ++generation;

      const preview = new Webview(getCurrentWindow(), PREVIEW_WEBVIEW_LABEL, {
        url,
        x: bounds.x,
        y: bounds.y,
        width: bounds.width,
        height: bounds.height,
        focus: false,
        backgroundColor: SKILLS_PAGE_BACKGROUND,
      });

      await new Promise<void>((resolve, reject) => {
        void preview.once("tauri://created", () => resolve());
        void preview.once("tauri://error", (event) => reject(new Error(String(event.payload))));
      });

      if (token !== generation) {
        // 创建期间预览已被关闭，丢弃这次结果。
        await preview.close().catch(() => undefined);
        return;
      }

      webview = preview;
    },

    async setBounds(bounds) {
      if (!webview) return;
      try {
        await webview.setPosition(new LogicalPosition(bounds.x, bounds.y));
        await webview.setSize(new LogicalSize(bounds.width, bounds.height));
      } catch {
        // 同步失败不致命：下一次打开会清掉残留并重建。
      }
    },

    close: closeCurrent,

    closeStale: closeStaleWebviews,
  };
}