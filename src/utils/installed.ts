import type { SkillRecord } from "../types";

function normalizeSkillName(name: string) {
  return name.trim().toLowerCase();
}

/** 按技能名匹配本地已安装记录（忽略大小写与首尾空格）。已安装记录不保留仓库来源，只能按名称比对。 */
export function findInstalledSkill(skills: SkillRecord[], name: string): SkillRecord | null {
  const target = normalizeSkillName(name);
  return skills.find((skill) => normalizeSkillName(skill.name) === target) ?? null;
}