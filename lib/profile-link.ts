const PROFILE_USER_ID = /^[a-z0-9_-]{1,80}$/;

export function isProfileUserId(id: string): boolean {
  return PROFILE_USER_ID.test(id);
}

export function profileIdFromLink(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  let pathname = trimmed;
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) {
    let url: URL;
    try {
      url = new URL(trimmed);
    } catch {
      return null;
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    pathname = url.pathname;
  }

  const match = /^\/u\/([^/]+)\/?$/.exec(pathname);
  if (!match?.[1]) return null;

  let id: string;
  try {
    id = decodeURIComponent(match[1]);
  } catch {
    return null;
  }
  return isProfileUserId(id) ? id : null;
}
