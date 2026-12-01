const PROXY_PROTOCOLS = new Set(["http:", "https:", "socks4:", "socks4a:", "socks5:", "socks5h:"]);

function withDefaultScheme(value: string) {
  return value.includes("://") ? value : `http://${value}`;
}

/**
 * 代理地址的协议判定交给平台 URL 解析器（与后端 `url` crate 同一套规则）：
 * 没写协议时按 http:// 补全，非法协议原样返回，由 Rust 侧在设置时给出明确报错。
 */
export function normalizeProxyUrl(value?: string | null): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  try {
    const url = new URL(withDefaultScheme(trimmed));
    return PROXY_PROTOCOLS.has(url.protocol) ? url.href : trimmed;
  } catch {
    return trimmed;
  }
}