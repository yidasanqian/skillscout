import { describe, expect, it } from "vitest";
import { normalizeProxyUrl } from "./proxy";

describe("normalizeProxyUrl", () => {
  it("returns undefined for empty input", () => {
    expect(normalizeProxyUrl(undefined)).toBeUndefined();
    expect(normalizeProxyUrl(null)).toBeUndefined();
    expect(normalizeProxyUrl("   ")).toBeUndefined();
  });

  it("adds the http scheme when it is omitted", () => {
    expect(normalizeProxyUrl("127.0.0.1:7890")).toBe("http://127.0.0.1:7890/");
    expect(normalizeProxyUrl(" localhost:7890 ")).toBe("http://localhost:7890/");
  });

  it("keeps supported proxy protocols", () => {
    expect(normalizeProxyUrl(" socks5://127.0.0.1:7891 ")).toBe("socks5://127.0.0.1:7891");
    expect(normalizeProxyUrl("https://proxy.example.com:8080")).toBe("https://proxy.example.com:8080/");
  });

  it("passes unsupported protocols through for the backend to reject", () => {
    expect(normalizeProxyUrl("ftp://127.0.0.1:21")).toBe("ftp://127.0.0.1:21");
  });
});