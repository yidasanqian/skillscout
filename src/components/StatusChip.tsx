import type { CommandStatus, EnvironmentOverall } from "../types";
import { StatusDot } from "./StatusDot";

type StatusValue = CommandStatus | EnvironmentOverall | "ok" | "warning" | "danger";

interface StatusChipProps {
  value: StatusValue;
  label: string;
}

export function StatusChip({ value, label }: StatusChipProps) {
  return (
    <span className="status-chip">
      <StatusDot value={value} />
      {label}
    </span>
  );
}