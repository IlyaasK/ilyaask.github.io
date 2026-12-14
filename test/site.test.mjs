// End-to-end check of the static site through the agent-friendly edge
// function, using a small Netlify-like server (pretty URLs, content types and
// 404.html). No external services or credentials are needed.

import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync, statSync } from "node:fs";
import path from "node:path";
import test, { after, before } from "node:test";

import handler from "../netlify/edge-functions/agent-friendly.ts";

const ROOT = path.resolve(new URL("..", import.meta.url).pathname);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".css": "text/css",
  ".png": "image/png",
  ".pdf": "application/pdf",
  ".json": "application/json",
};

function resolvePath(pathname) {
  const clean = decodeURIComponent(pathname);
  const candidates = [];
  if (clean === "/") {
    candidates.push("index.html");
  } else {
    const rel = clean.replace(/^\/+/, "").replace(/\/+$/, "");
    candidates.push(rel, `${rel}.html`, `${rel}/index.html`);
  }
  for (const candidate of candidates) {
    const full = path.resolve(ROOT, candidate);
    if (full.startsWith(ROOT + path.sep) && existsSync(full) && statSync(full).isFile()) {
      return { path: full, status: 200 };
    }
  }
  return { path: path.join(ROOT, "404.html"), status: 404 };
}

async function fileResponse(pathname) {
  const { path: file, status } = resolvePath(pathname);
  const body = await readFile(file);
  return new Response(body, {
    status,
    headers: {
      "content-type": MIME[path.extname(file)] || "application/octet-stream",
      vary: "Accept-Encoding",
    },
  });
}

function contextFor(url) {
  return {
    next: () => fileResponse(new URL(url).pathname),
    rewrite: (target) => fileResponse(target),
  };
}

let server;
let base;

before(async () => {
  server = createServer(async (req, res) => {
    const url = `http://127.0.0.1${req.url}`;
    const request = new Request(url, { method: req.method, headers: req.headers });
    const response = await handler(request, contextFor(url));
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => server.close());

const get = (pathname, accept) =>
  fetch(base + pathname, { headers: accept ? { accept } : {} });

test("homepage negotiates Markdown with Vary: Accept", async () => {
  const response = await get("/", "text/markdown");
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "text/markdown; charset=utf-8");
  assert.match(response.headers.get("vary"), /Accept/);
  assert.match(await response.text(), /^# Ilyaas Kapadia/);
});

test("homepage stays HTML for browsers and advertises Vary: Accept", async () => {
  const response = await get("/", "text/html");
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /^text\/html/);
  assert.match(response.headers.get("vary"), /Accept/);
  const html = await response.text();
  assert.match(html, /<h1>Ilyaas Kapadia<\/h1>/);
});

test("unsupported Accept types get 406 on the homepage", async () => {
  const response = await get("/", "application/json");
  assert.equal(response.status, 406);
  assert.equal(response.headers.get("content-type"), "text/plain; charset=utf-8");
  assert.match(response.headers.get("vary"), /Accept/);
});

test("homepage HTML has sequential headings and complete metadata", async () => {
  const html = await (await get("/", "text/html")).text();

  const levels = [...html.matchAll(/<h([1-6])[\s>]/g)].map((match) => Number(match[1]));
  assert.equal(levels[0], 1);
  for (let i = 1; i < levels.length; i += 1) {
    assert.ok(levels[i] <= levels[i - 1] + 1, `heading jump ${levels[i - 1]} -> ${levels[i]}`);
  }

  assert.match(html, /<html lang="en">/);
  assert.match(html, /<link rel="canonical" href="https:\/\/ilya\.as\/">/);
  assert.match(html, /<meta property="og:type" content="website">/);
  assert.match(html, /<meta property="og:image" content="https:\/\/ilya\.as\/images\/og-card\.png">/);
  assert.match(html, /<link rel="alternate" type="text\/markdown" href="https:\/\/ilya\.as\/index\.md">/);

  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(
    (match) => JSON.parse(match[1]),
  );
  assert.ok(blocks.length >= 2, "JSON-LD blocks are present");
  const types = blocks.map((node) => node["@type"]);
  assert.ok(types.includes("Person"));
  assert.ok(types.includes("Organization"));

  const organization = blocks.find((node) => node["@type"] === "Organization");
  assert.ok(organization.contactPoint.email);
  assert.ok(organization.contactPoint.contactType);
  assert.equal(organization.address["@type"], "PostalAddress");
});

test("missing pages return 404 with a Markdown body for agents", async () => {
  const response = await get("/__ora-404-probe", "text/markdown");
  assert.equal(response.status, 404);
  assert.equal(response.headers.get("content-type"), "text/markdown; charset=utf-8");
  assert.match(response.headers.get("vary"), /Accept/);
  const body = await response.text();
  assert.ok(body.length > 20);
  assert.match(body, /sitemap\.xml/);
  assert.match(body, /llms\.txt/);
});

test("missing pages keep the HTML 404 for browsers", async () => {
  const response = await get("/__ora-404-probe", "text/html");
  assert.equal(response.status, 404);
  assert.match(response.headers.get("content-type"), /^text\/html/);
  assert.match(await response.text(), /404 - Page not found/);
});

test("/others/ starts with an h1 and carries Article JSON-LD", async () => {
  const response = await get("/others/");
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.equal([...html.matchAll(/<h([1-6])[\s>]/g)][0][1], "1");
  assert.match(html, /<h1 class="hero-brand">Others<\/h1>/);

  const block = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(block, "JSON-LD block is present");
  const data = JSON.parse(block[1]);
  assert.equal(data["@type"], "Article");
  assert.equal(data.author.name, "Ilyaas Kapadia");
  assert.equal(data.url, "https://ilya.as/others/");
});

test("llms.txt documents when to use the site", async () => {
  const response = await get("/llms.txt");
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /^text\/plain/);
  const body = await response.text();
  assert.match(body, /## When to use this/);
  assert.match(body, /How to call it:/);
});

test("sitemap.xml is valid XML with lastmod dates and the trust pages", async () => {
  const response = await get("/sitemap.xml");
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /^application\/xml/);
  const body = await response.text();
  assert.match(body, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
  for (const url of ["https://ilya.as/", "https://ilya.as/about", "https://ilya.as/contact", "https://ilya.as/privacy", "https://ilya.as/blog/"]) {
    assert.ok(body.includes(`<loc>${url}</loc>`), `${url} is listed`);
  }
  assert.equal((body.match(/<lastmod>/g) || []).length, (body.match(/<loc>/g) || []).length);
  assert.doesNotMatch(body, /ilya\.as\/(date|404|template)/);
});

test("robots.txt advertises the sitemap", async () => {
  const body = await (await get("/robots.txt")).text();
  assert.match(body, /Sitemap: https:\/\/ilya\.as\/sitemap\.xml/);
});

for (const page of ["/about", "/contact", "/privacy"]) {
  test(`${page} is a real trust page with at least 500 characters`, async () => {
    const response = await get(page);
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /^text\/html/);
    const text = (await response.text())
      .replace(/<script[\s\S]*?<\/script>/g, "")
      .replace(/<style[\s\S]*?<\/style>/g, "")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    assert.ok(text.length >= 500, `${page} has ${text.length} characters`);
  });
}

test("index.md is published for agents", async () => {
  const response = await get("/index.md");
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /^text\/markdown/);
  assert.match(await response.text(), /^# Ilyaas Kapadia/);
});
