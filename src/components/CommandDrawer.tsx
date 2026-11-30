import { ChevronDown, ChevronUp } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatCommand } from "../api/skills";
import type { TFunction } from "../i18n";
import type { CommandResult } from "../types";
import { formatTerminalOutput } from "../utils/terminal";
import { CopyButton } from "./CopyButton";
import { EmptyState } from "./EmptyState";
import { StatusDot } from "./StatusDot";
import { TerminalSquare } from "lucide-react";

export type LogFilter = "all" | "success" | "failed" | "add" | "remove" | "update" | "find" | "list";

export interface CommandLogFocus {
  commandId: string;
  filter: LogFilter;
}

interface CommandDrawerProps {
  commands: CommandResult[];
  open: boolean;
  focus: CommandLogFocus | null;
  t: TFunction;
  onToggle: () => void;
}

const filterKeys: Array<{ id: LogFilter; label: Parameters<TFunction>[0] }> = [
  { id: "all", label: "log.filters.all" },
  { id: "success", label: "log.filters.success" },
  { id: "failed", label: "log.filters.failed" },
  { id: "add", label: "log.filters.add" },
  { id: "remove", label: "log.filters.remove" },
  { id: "update", label: "log.filters.update" },
  { id: "find", label: "log.filters.find" },
  { id: "list", label: "log.filters.list" },
];

function commandMatches(command: CommandResult, filter: LogFilter) {
  if (filter === "all") return true;
  if (filter === "success" || filter === "failed") return command.status === filter;
  return command.args.includes(filter);
}

function commandStatusLabel(status: CommandResult["status"], t: TFunction) {
  if (status === "success") return t("common.success");
  if (status === "failed") return t("common.failed");
  if (status === "timeout") return t("common.timeout");
  return t("common.running");
}

export function CommandDrawer({ commands, open, focus, t, onToggle }: CommandDrawerProps) {
  const [filter, setFilter] = useState<LogFilter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const filtered = useMemo(
    () => commands.filter((command) => commandMatches(command, filter)),
    [commands, filter],
  );
  const latest = commands[0];
  const selected = filtered.find((command) => command.id === selectedId) ?? filtered[0] ?? null;
  const stdoutRef = useRef<HTMLPreElement>(null);
  const stderrRef = useRef<HTMLPreElement>(null);
  const stick = useRef({ stdout: true, stderr: true });

  useEffect(() => {
    if (!focus) return;
    setFilter(focus.filter);
    setSelectedId(focus.commandId);
  }, [focus]);

  useEffect(() => {
    stick.current = { stdout: true, stderr: true };
  }, [selected?.id]);

  useEffect(() => {
    if (!open) return;
    if (stick.current.stdout && stdoutRef.current) {
      stdoutRef.current.scrollTop = stdoutRef.current.scrollHeight;
    }
    if (stick.current.stderr && stderrRef.current) {
      stderrRef.current.scrollTop = stderrRef.current.scrollHeight;
    }
  }, [open, selected?.stdout, selected?.stderr]);

  function handleScroll(key: "stdout" | "stderr") {
    const element = key === "stdout" ? stdoutRef.current : stderrRef.current;
    if (!element) return;
    stick.current[key] = element.scrollHeight - element.scrollTop - element.clientHeight < 24;
  }

  return (
    <section className={`drawer ${open ? "is-open" : ""}`} aria-label={t("log.title")}>
      <button className="drawer__bar" type="button" onClick={onToggle} aria-expanded={open}>
        <span className="drawer__summary">
          <StatusDot value={latest?.status ?? "pending"} />
          <strong>{t("log.title")}</strong>
          <code>{latest ? formatCommand(latest.args) : t("log.empty")}</code>
        </span>
        {open ? (
          <ChevronDown size={14} className="drawer__chevron" />
        ) : (
          <ChevronUp size={14} className="drawer__chevron" />
        )}
      </button>

      <div className="drawer__body">
        <div className="drawer__inner">
          {open ? (
            <>
              <div className="drawer__filters" role="toolbar" aria-label={t("log.title")}>
                {filterKeys.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`chip ${filter === item.id ? "is-active" : ""}`}
                    onClick={() => setFilter(item.id)}
                  >
                    {t(item.label)}
                  </button>
                ))}
              </div>
              {filtered.length === 0 ? (
                <EmptyState icon={TerminalSquare} title={t("log.empty")} compact />
              ) : (
                <div className="drawer__grid">
                  <div className="drawer__list">
                    {filtered.map((command) => (
                      <button
                        key={command.id}
                        type="button"
                        className={`log-item ${selected?.id === command.id ? "is-active" : ""}`}
                        onClick={() => setSelectedId(command.id)}
                      >
                        <StatusDot value={command.status} />
                        <code>{formatCommand(command.args)}</code>
                        <small>{command.durationMs ? `${command.durationMs}ms` : ""}</small>
                      </button>
                    ))}
                  </div>
                  {selected ? (
                    <div className="drawer__detail">
                      <div className="drawer__command">
                        <code title={formatCommand(selected.args)}>{formatCommand(selected.args)}</code>
                        <CopyButton
                          t={t}
                          label={t("installed.copyCommand")}
                          value={() => formatCommand(selected.args)}
                        />
                      </div>
                      <div className="kv">
                        <span>
                          {t("common.exitCode")}: <strong>{selected.exitCode ?? t("common.none")}</strong>
                        </span>
                        <span>
                          {t("common.duration")}:{" "}
                          <strong>{selected.durationMs ? `${selected.durationMs}ms` : t("common.none")}</strong>
                        </span>
                        <span>
                          {t("common.status")}: <strong>{commandStatusLabel(selected.status, t)}</strong>
                        </span>
                      </div>
                      <div className="output-panes">
                        <div className="output-pane">
                          <div className="output-pane__head">
                            <span>{t("common.stdout")}</span>
                            <CopyButton t={t} label={t("log.copyStdout")} value={() => selected.stdout} />
                          </div>
                          <pre
                            className="code-block"
                            ref={stdoutRef}
                            onScroll={() => handleScroll("stdout")}
                          >
                            {formatTerminalOutput(selected.stdout, t("common.none"))}
                          </pre>
                        </div>
                        <div className="output-pane">
                          <div className="output-pane__head">
                            <span>{t("common.stderr")}</span>
                            <CopyButton t={t} label={t("log.copyStderr")} value={() => selected.stderr} />
                          </div>
                          <pre
                            className="code-block"
                            ref={stderrRef}
                            onScroll={() => handleScroll("stderr")}
                          >
                            {formatTerminalOutput(selected.stderr, t("common.none"))}
                          </pre>
                        </div>
                      </div>
                    </div>
                  ) : null}
                </div>
              )}
            </>
          ) : null}
        </div>
      </div>
    </section>
  );
}