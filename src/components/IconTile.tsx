import type { LucideIcon } from "lucide-react";

type Tone = "neutral" | "accent" | "success" | "warning" | "danger";

interface IconTileProps {
  icon?: LucideIcon;
  text?: string;
  tone?: Tone;
  large?: boolean;
  size?: number;
}

export function IconTile({ icon: Icon, text, tone = "neutral", large, size }: IconTileProps) {
  const toneClass = tone === "neutral" ? "" : `icon-tile--${tone}`;
  return (
    <span className={`icon-tile ${large ? "icon-tile--lg" : ""} ${toneClass}`} aria-hidden="true">
      {Icon ? <Icon size={size ?? (large ? 15 : 13)} /> : <span className="icon-tile__monogram">{text}</span>}
    </span>
  );
}