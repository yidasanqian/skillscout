import { describe, expect, it } from "vitest";
import { skillPageUrl } from "./preview";

describe("skillPageUrl", () => {
  it("normalizes the CLI link to the www host", () => {
    expect(
      skillPageUrl({
        name: "frontend-design",
        source: "anthropics/skills",
        pageUrl: "https://skills.sh/anthropics/skills/frontend-design",
      }),
    ).toBe("https://www.skills.sh/anthropics/skills/frontend-design");
  });

  it("keeps an already normalized page url", () => {
    expect(
      skillPageUrl({
        name: "frontend-design",
        source: "anthropics/skills",
        pageUrl: "https://www.skills.sh/anthropics/skills/frontend-design",
      }),
    ).toBe("https://www.skills.sh/anthropics/skills/frontend-design");
  });

  it("builds the page url from source and name when the link is missing", () => {
    expect(skillPageUrl({ name: "frontend-design", source: "anthropics/skills" })).toBe(
      "https://www.skills.sh/anthropics/skills/frontend-design",
    );
  });

  it("ignores links outside skills.sh and derives the path from a GitHub source", () => {
    expect(
      skillPageUrl({
        name: "hyperframes",
        source: "https://github.com/heygen-com/hyperframes",
        pageUrl: "https://example.com/evil",
      }),
    ).toBe("https://www.skills.sh/heygen-com/hyperframes/hyperframes");
  });
});