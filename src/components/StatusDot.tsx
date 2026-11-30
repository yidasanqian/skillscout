interface StatusDotProps {
  value: string;
  label?: string;
}

export function StatusDot({ value, label }: StatusDotProps) {
  return (
    <span
      className={`status-dot status-dot--${value}`}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      title={label}
    />
  );
}