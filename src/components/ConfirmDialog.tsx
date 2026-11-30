import { PlayCircle, TriangleAlert } from "lucide-react";
import { formatCommand } from "../api/skills";
import type { TFunction } from "../i18n";
import { CopyButton } from "./CopyButton";
import { IconTile } from "./IconTile";
import { Sheet } from "./Sheet";

export interface ConfirmDialogState {
  title: string;
  confirmLabel: string;
  danger?: boolean;
  rows: Array<{ label: string; value: string }>;
  args: string[];
  onConfirm: () => Promise<void>;
}

interface ConfirmDialogProps {
  state: ConfirmDialogState | null;
  t: TFunction;
  busy: boolean;
  onClose: () => void;
}

export function ConfirmDialog({ state, t, busy, onClose }: ConfirmDialogProps) {
  return (
    <Sheet
      open={Boolean(state)}
      title={state?.title ?? ""}
      size="sm"
      closeLabel={t("common.close")}
      onClose={onClose}
      onKeyDown={(event) => {
        if (event.key !== "Enter" || busy || !state) return;
        if (event.target instanceof HTMLElement && event.target.closest("button")) return;
        event.preventDefault();
        void state.onConfirm();
      }}
    >
      {state ? (
        <>
          <div className="sheet__body">
            <div className="alert">
              <IconTile
                large
                tone={state.danger ? "danger" : "accent"}
                icon={state.danger ? TriangleAlert : PlayCircle}
                size={17}
              />
              <div className="alert__rows">
                {state.rows.map((row) => (
                  <div className="alert__row" key={row.label}>
                    <span>{row.label}</span>
                    <strong>{row.value}</strong>
                  </div>
                ))}
              </div>
              <div className="command-line">
                <code title={formatCommand(state.args)}>{formatCommand(state.args)}</code>
                <CopyButton t={t} label={t("common.copy")} value={() => formatCommand(state.args)} />
              </div>
            </div>
          </div>
          <div className="sheet__footer">
            <button className="btn btn--secondary" type="button" onClick={onClose} disabled={busy}>
              {t("common.cancel")}
            </button>
            <button
              className={`btn ${state.danger ? "btn--danger" : "btn--primary"}`}
              type="button"
              data-autofocus
              onClick={() => void state.onConfirm()}
              disabled={busy}
            >
              {busy ? t("common.running") : state.confirmLabel}
            </button>
          </div>
        </>
      ) : null}
    </Sheet>
  );
}