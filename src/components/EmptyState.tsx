import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  text?: string;
  actions?: ReactNode;
  compact?: boolean;
}

export function EmptyState({ icon: Icon, title, text, actions, compact }: EmptyStateProps) {
  return (
    <div className={`empty ${compact ? "empty--compact" : ""}`}>
      <span className="empty__icon">
        <Icon size={20} strokeWidth={1.6} />
      </span>
      <strong className="empty__title">{title}</strong>
      {text ? <span className="empty__text">{text}</span> : null}
      {actions ? <div className="empty__actions">{actions}</div> : null}
    </div>
  );
}