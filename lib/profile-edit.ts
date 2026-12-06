const NAME_MAX = 80;
const LINE_MAX = 48;

export type ProfileEdit = {
  name: string;
  title: string | null;
  industry: string | null;
  linkedin: string | null;
};

export function parseProfileEdit(input: {
  name: string;
  title: string;
  industry: string;
  linkedin: string;
}): { ok: true; value: ProfileEdit } | { ok: false; error: string } {
  const name = oneLine(input.name);
  if (!name) return { ok: false, error: "Add your name." };
  if (name.length > NAME_MAX) return { ok: false, error: "That name is too long." };

  const title = oneLine(input.title);
  const industry = oneLine(input.industry);
  if ((title && title.length > LINE_MAX) || (industry && industry.length > LINE_MAX)) {
    return { ok: false, error: "Keep the title and industry to a short line." };
  }

  const linkedin = parseLinkedIn(input.linkedin);
  if (!linkedin.ok) {
    return { ok: false, error: "Use a LinkedIn profile link, like linkedin.com/in/your-name." };
  }

  return {
    ok: true,
    value: { name, title, industry, linkedin: linkedin.url },
  };
}

function oneLine(raw: string): string | null {
  const value = raw.trim().replace(/\s+/g, " ");
  return value || null;
}

function parseLinkedIn(raw: string): { ok: true; url: string | null } | { ok: false } {
  const value = raw.trim();
  if (!value) return { ok: true, url: null };

  const slug = value.match(/^[A-Za-z0-9._-]{3,100}$/);
  if (slug) return { ok: true, url: `https://www.linkedin.com/in/${slug[0]}` };

  const withScheme = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return { ok: false };
  }
  const host = url.hostname.replace(/^www\./i, "").toLowerCase();
  if (host !== "linkedin.com") return { ok: false };
  const path = url.pathname.replace(/\/+$/, "");
  if (!/^\/in\/[A-Za-z0-9._%-]{2,100}$/.test(path)) return { ok: false };
  return { ok: true, url: `https://www.linkedin.com${path}` };
}
