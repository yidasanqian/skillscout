import type { ReactNode } from "react";

interface GroupProps {
  title?: ReactNode;
  note?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}

export function Group({ title, note, action, children }: GroupProps) {
  const hasHead = Boolean(title || note || action);
  return (
    <section className="group">
      {hasHead ? (
        <div className="group__head">
          {title ? <h2 className="group__title">{title}</h2> : null}
          {note ? <span className="group__note">{note}</span> : null}
          {action ? <div className="group__action">{action}</div> : null}
        </div>
      ) : null}
      <div className="group__body">{children}</div>
    </section>
  );
}

interface RowProps {
  icon?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  description?: ReactNode;
  value?: ReactNode;
  meta?: ReactNode;
  chevron?: boolean;
  onClick?: () => void;
  className?: string;
}

export function Row({
  icon,
  title,
  subtitle,
  description,
  value,
  meta,
  chevron,
  onClick,
  className,
}: RowProps) {
  const hasValue = value !== undefined && value !== null && value !== false;

  const content = (
    <>
      {icon ? <span className="row__icon">{icon}</span> : null}
      <span className="row__text">
        <span className="row__title">{title}</span>
        {subtitle ? <span className="row__sub">{subtitle}</span> : null}
        {description ? <span className="row__desc">{description}</span> : null}
      </span>
      {meta ? <span className="row__meta">{meta}</span> : null}
      {hasValue ? <span className="row__value">{value}</span> : null}
      {chevron ? <span className="row__chevron">›</span> : null}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        className={`row row--button ${className ?? ""}`}
        onClick={onClick}
      >
        {content}
      </button>
    );
  }

  return <div className={`row ${className ?? ""}`}>{content}</div>;
}