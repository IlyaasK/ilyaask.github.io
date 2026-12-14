// Shared helpers for the agent-friendly edge function.
//
// Plain ESM with no Deno, Netlify or Node APIs, so the negotiation rules can be
// unit-tested directly with `node --test`.

export const MARKDOWN_CONTENT_TYPE = "text/markdown; charset=utf-8";

// Parse an Accept header into [{ type, q }], e.g.
//   "text/markdown, text/html;q=0.8" ->
//   [{ type: "text/markdown", q: 1 }, { type: "text/html", q: 0.8 }]
export function parseAccept(header) {
  if (!header) return [];
  return header
    .split(",")
    .map((part) => {
      const [rawType, ...params] = part.trim().split(";");
      const type = rawType.trim().toLowerCase();
      let q = 1;
      for (const param of params) {
        const [key, value] = param.trim().split("=");
        if (key?.trim().toLowerCase() === "q") {
          const parsed = Number.parseFloat(value);
          if (Number.isFinite(parsed)) q = parsed;
        }
      }
      return { type, q: q > 0 ? q : 0 };
    })
    .filter((entry) => entry.type.length > 0);
}

// Highest q value explicitly given to a media type (0 when it is absent).
export function qualityFor(entries, mediaType) {
  const target = mediaType.toLowerCase();
  let quality = 0;
  for (const entry of entries) {
    if (entry.type === target && entry.q > quality) quality = entry.q;
  }
  return quality;
}

// Only negotiate to Markdown when the client explicitly asks for it and does
// not prefer HTML more. `*/*` alone keeps the HTML default.
export function prefersMarkdown(accept) {
  const entries = parseAccept(accept);
  const markdown = qualityFor(entries, "text/markdown");
  if (markdown <= 0) return false;
  return markdown >= qualityFor(entries, "text/html");
}

const PAGE_TYPES = ["text/html", "text/markdown"];

// True when the client can accept one of the page representations, or when it
// expresses no preference at all. Used to return 406 for unsupported types.
export function acceptsPage(accept) {
  if (!accept || !accept.trim()) return true;
  const entries = parseAccept(accept);
  if (entries.length === 0) return true;
  return entries.some(
    (entry) =>
      entry.q > 0 &&
      (entry.type === "*/*" ||
        entry.type === "text/*" ||
        PAGE_TYPES.includes(entry.type)),
  );
}

export const NOT_ACCEPTABLE_BODY =
  "406 Not Acceptable: this URL serves text/html by default and text/markdown for Accept: text/markdown. See https://ilya.as/llms.txt for what is available.\n";

// Add a value to a Vary header without dropping or duplicating existing ones.
export function appendVary(current, value) {
  const wanted = value.toLowerCase();
  const parts = String(current || "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  if (!parts.some((part) => part.toLowerCase() === wanted)) parts.push(value);
  return parts.join(", ");
}

// Markdown body for a 404. Includes a docs/sitemap/llms.txt link as agents need
// a way to recover, and explains the error in more than 20 characters.
export function markdown404(pathname) {
  const safePath = String(pathname || "/")
    .replace(/[`<>\u0000-\u001f]/g, "")
    .slice(0, 300);
  return `# 404 Not Found

The path \`${safePath}\` does not exist on ilya.as.

Useful starting points:

- [Home](https://ilya.as/)
- [Writing archive](https://ilya.as/blog/)
- [Sitemap](https://ilya.as/sitemap.xml): every indexable URL on this site
- [llms.txt](https://ilya.as/llms.txt): what this site is and when to use it

If a link on this site sent you here, it is broken. Email kapadiiy@mail.uc.edu and it will be fixed.
`;
}
