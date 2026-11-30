import { X } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import type { KeyboardEvent, ReactNode } from "react";

interface SheetProps {
  open: boolean;
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  size?: "sm" | "md" | "lg";
  closeLabel: string;
  hideClose?: boolean;
  onClose: () => void;
  onKeyDown?: (event: KeyboardEvent<HTMLDialogElement>) => void;
  children: ReactNode;
}

export function Sheet({
  open,
  title,
  subtitle,
  actions,
  size = "md",
  closeLabel,
  hideClose,
  onClose,
  onKeyDown,
  children,
}: SheetProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) {
        if (typeof dialog.showModal === "function") dialog.showModal();
        else dialog.setAttribute("open", "");
      }
      const focusTarget = dialog.querySelector<HTMLElement>("[data-autofocus]") ?? dialog;
      focusTarget.focus();
    } else if (dialog.open) {
      if (typeof dialog.close === "function") dialog.close();
      else dialog.removeAttribute("open");
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className={`sheet ${size === "lg" ? "sheet--lg" : size === "sm" ? "sheet--sm" : ""}`}
      aria-labelledby={titleId}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose();
      }}
    >
      <div className="sheet__layout">
        <header className="sheet__head">
          <div>
            <h2 className="sheet__title" id={titleId}>
              {title}
            </h2>
            {subtitle ? <p className="sheet__subtitle">{subtitle}</p> : null}
          </div>
          <div className="sheet__head-actions">
            {actions}
            {hideClose ? null : (
              <button className="icon-btn" type="button" onClick={onClose} aria-label={closeLabel}>
                <X size={15} />
              </button>
            )}
          </div>
        </header>
        {children}
      </div>
    </dialog>
  );
}