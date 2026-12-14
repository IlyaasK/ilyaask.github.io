// Agent-friendly content negotiation, running at the Netlify edge.
//
//   GET / with Accept: text/markdown  -> the Markdown homepage (also /index.md)
//   GET /anything-missing            -> 404, with a Markdown body when the
//                                       client prefers text/markdown
//
// HTML stays the default for browsers and for clients that send */*.

// Shared code lives outside netlify/edge-functions: every file in that
// directory is deployed as its own edge function.
import { HOMEPAGE_MARKDOWN } from "../edge-lib/homepage.mjs";
import {
  MARKDOWN_CONTENT_TYPE,
  appendVary,
  markdown404,
  prefersMarkdown,
} from "../edge-lib/negotiate.mjs";

const DESCRIBED_BY = '</llms.txt>; rel="describedby"';

export default async (request, context) => {
  const url = new URL(request.url);
  const isHead = request.method === "HEAD";
  const wantsMarkdown = prefersMarkdown(request.headers.get("accept") || "");

  // Homepage: serve the Markdown representation when it was explicitly asked
  // for. The static HTML in index.html remains the default. The Markdown is
  // bundled here (and also published as /index.md) because Netlify's edge
  // runtime has no API for reading another static path from this function.
  if (url.pathname === "/" && wantsMarkdown) {
    return new Response(isHead ? null : HOMEPAGE_MARKDOWN, {
      status: 200,
      headers: {
        "content-type": MARKDOWN_CONTENT_TYPE,
        "cache-control": "public, max-age=0, must-revalidate",
        vary: "Accept",
        link: DESCRIBED_BY,
      },
    });
  }

  const response = await context.next();

  // Every 404 and the homepage can vary by Accept, so advertise it even when
  // serving HTML (otherwise a cache may hand Markdown to a browser or HTML to
  // an agent).
  if (url.pathname === "/" || response.status === 404) {
    if (response.status === 404 && wantsMarkdown) {
      return new Response(isHead ? null : markdown404(url.pathname), {
        status: 404,
        headers: {
          "content-type": MARKDOWN_CONTENT_TYPE,
          "cache-control": "no-store",
          vary: "Accept",
          link: DESCRIBED_BY,
        },
      });
    }

    const headers = new Headers(response.headers);
    headers.set("vary", appendVary(headers.get("vary"), "Accept"));
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }

  return response;
};
