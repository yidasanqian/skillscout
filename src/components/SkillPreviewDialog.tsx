import { FileText, Folder, Loader2 } from "lucide-react";
import { marked } from "marked";
import { useMemo } from "react";
import type { CSSProperties } from "react";
import type { TFunction } from "../i18n";
import type { SkillTreeEntry } from "../types";
import { CopyButton } from "./CopyButton";
import { EmptyState } from "./EmptyState";
import { Sheet } from "./Sheet";

export interface PreviewFile {
  path: string;
  content: string | null;
  loading: boolean;
  error?: string;
}

export interface SkillPreviewState {
  skillName: string;
  path: string;
  rootName: string;
  entries: SkillTreeEntry[] | null;
  truncated: boolean;
  loading: boolean;
  error?: string;
  selectedPath: string | null;
  file: PreviewFile | null;
}

interface SkillPreviewDialogProps {
  state: SkillPreviewState | null;
  t: TFunction;
  onClose: () => void;
  onSelectFile: (relativePath: string) => void;
}

function stripFrontmatter(content: string) {
  return content.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "");
}

function isMarkdown(path: string) {
  return /\.(md|markdown|mdx)$/i.test(path);
}

function formatBytes(value: number) {
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / 1024 / 1024).toFixed(1)} MB`;
}

function depthOf(path: string) {
  return Math.max(0, path.split("/").length - 1);
}

export function SkillPreviewDialog({ state, t, onClose, onSelectFile }: SkillPreviewDialogProps) {
  const fileContent = state?.file?.content ?? "";
  const html = useMemo(() => {
    if (!state?.file?.path || !fileContent || !isMarkdown(state.file.path)) return "";
    return marked.parse(stripFrontmatter(fileContent)) as string;
  }, [state?.file?.path, fileContent]);

  const selectedEntry = state?.entries?.find((entry) => entry.path === state.selectedPath);
  const entries = useMemo(() => {
    const list = state?.entries ? [...state.entries] : [];
    const skillIndex = list.findIndex(
      (entry) => !entry.isDirectory && entry.path.toLowerCase() === "skill.md",
    );
    if (skillIndex > 0) list.unshift(list.splice(skillIndex, 1)[0]);
    return list;
  }, [state?.entries]);

  return (
    <Sheet
      open={Boolean(state)}
      title={
        <>
          {t("installed.previewTitle")}
          {state ? <code> · {state.skillName}</code> : null}
        </>
      }
      subtitle={state ? <span className="mono">{state.path}</span> : undefined}
      size="lg"
      closeLabel={t("common.close")}
      onClose={onClose}
    >
      <div className="sheet__body preview-body">
        {state?.loading ? (
          <EmptyState icon={Loader2} title={t("installed.previewLoading")} text={state.skillName} compact />
        ) : state?.error ? (
          <div className="notice notice--warning">
            {t("installed.previewError")}: {state.error}
          </div>
        ) : state ? (
          <div className="preview">
            <aside className="file-tree" aria-label={t("installed.previewFiles")}>
              <div className="file-tree__root">
                <Folder size={14} />
                <span title={state.rootName}>{state.rootName}</span>
              </div>
              <div className="file-tree__list">
                {entries.map((entry) => {
                  const style = { paddingLeft: 10 + depthOf(entry.path) * 14 } as CSSProperties;
                  if (entry.isDirectory) {
                    return (
                      <div className="file-tree__dir" key={entry.path} style={style} title={entry.path}>
                        <Folder size={13} />
                        <span>{entry.name}</span>
                      </div>
                    );
                  }
                  return (
                    <button
                      key={entry.path}
                      type="button"
                      className={`file-tree__file ${state.selectedPath === entry.path ? "is-active" : ""}`}
                      style={style}
                      onClick={() => onSelectFile(entry.path)}
                      title={entry.path}
                    >
                      <FileText size={13} />
                      <span>{entry.name}</span>
                    </button>
                  );
                })}
                {entries.length === 0 ? (
                  <div className="file-tree__note">{t("installed.previewNoFile")}</div>
                ) : null}
              </div>
              {state.truncated ? (
                <div className="file-tree__note">{t("installed.previewTruncated")}</div>
              ) : null}
            </aside>

            <section className="file-view">
              <div className="file-view__head">
                <FileText size={13} />
                <span className="mono" title={state.selectedPath ?? ""}>
                  {state.selectedPath ?? t("installed.previewNoFile")}
                </span>
                {selectedEntry && !selectedEntry.isDirectory ? (
                  <span className="file-view__size">{formatBytes(selectedEntry.size)}</span>
                ) : null}
                {state.file?.content ? (
                  <CopyButton
                    t={t}
                    label={t("common.copy")}
                    value={() => state.file?.content ?? ""}
                  />
                ) : null}
              </div>
              <div className="file-view__body">
                {state.file?.loading ? (
                  <div className="preview-loading">
                    <Loader2 size={16} className="spin" />
                    {t("installed.previewLoading")}
                  </div>
                ) : state.file?.error ? (
                  <div className="notice notice--warning">{state.file.error}</div>
                ) : state.file?.content ? (
                  isMarkdown(state.file.path) ? (
                    // 内容来自本地受信任的技能目录，非外部用户输入
                    <div className="markdown" dangerouslySetInnerHTML={{ __html: html }} />
                  ) : (
                    <pre className="code-block code-block--flat">{state.file.content}</pre>
                  )
                ) : (
                  <EmptyState icon={FileText} title={t("installed.previewNoFile")} compact />
                )}
              </div>
            </section>
          </div>
        ) : null}
      </div>
    </Sheet>
  );
}