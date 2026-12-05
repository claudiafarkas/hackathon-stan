const LUMA_HOSTS = new Set(["lu.ma", "www.lu.ma", "luma.com", "www.luma.com"]);

export function isLumaHost(hostname: string): boolean {
  return LUMA_HOSTS.has(hostname.toLowerCase().replace(/\.$/, ""));
}

export function isHttpUrl(input: string): boolean {
  try {
    const url = new URL(input);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

// Stable identity for a public Luma event link. lu.ma and luma.com match.
export function canonicalLumaUrl(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed || trimmed.length > 500) return null;

  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return null;
  }

  if (url.username || url.password) return null;
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (!isLumaHost(url.hostname)) return null;

  const path = url.pathname.replace(/\/+$/, "");
  if (!path.startsWith("/") || path === "/" || path.includes("//") || path.includes("\\")) {
    return null;
  }
  if (path.split("/").some((part) => part === "." || part === "..")) return null;

  return `https://luma.com${path}`;
}

export function sameEventUrl(a: string, b: string): boolean {
  const canonicalA = canonicalLumaUrl(a);
  const canonicalB = canonicalLumaUrl(b);
  if (canonicalA && canonicalB) return canonicalA === canonicalB;
  return a === b;
}
