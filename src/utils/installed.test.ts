import { describe, expect, it } from "vitest";
import type { SkillRecord } from "../types";
import { findInstalledSkill } from "./installed";

function installedSkill(name: string): SkillRecord {
  return {
    id: `${name}:0`,
    name,
    source: `/Users/me/.agents/skills/${name}`,
    agents: ["claude"],
    scope: "global",
  };
}

describe("findInstalledSkill", () => {
  it("returns the installed record with the same skill name", () => {
    const installed = installedSkill("chrome-cdp-kit");
    expect(findInstalledSkill([installed], "chrome-cdp-kit")).toBe(installed);
  });

  it("matches regardless of case and surrounding whitespace", () => {
    const installed = installedSkill("Chrome-CDP-Kit");
    expect(findInstalledSkill([installed], " chrome-cdp-kit ")).toBe(installed);
  });

  it("returns null when the skill is not installed", () => {
    expect(findInstalledSkill([installedSkill("office-pptx")], "chrome-cdp-kit")).toBeNull();
  });
});