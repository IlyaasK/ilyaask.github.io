import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import handler from "../netlify/edge-functions/agent-friendly.ts";
import { HOMEPAGE_MARKDOWN } from "../netlify/edge-lib/homepage.mjs";
import {
  MARKDOWN_CONTENT_TYPE,
  NOT_ACCEPTABLE_BODY,
  acceptsPage,
  appendVary,
  markdown404,
  parseAccept,
  prefersMarkdown,
  qualityFor,
} from "../netlify/edge-lib/negotiate.mjs";

const homeHtml = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const homeMarkdown = readFileSync(new URL("../index.md", import.meta.url), "utf8");

function contextFor(pathname, { missing = false } = {}) {
  return {
    async next() {
      if (!missing && pathname === "/") {
        return new Response(homeHtml, {
          status: 200,
          headers: {
            "content-type": "text/html; charset=utf-8",
            vary: "Accept-Encoding",
          },
        });
      }
      if (missing) {
        return new Response("<!doctype html><h1>Not found</h1>", {
          status: 404,
          headers: {
            "content-type": "text/html; charset=utf-8",
            vary: "Accept-Encoding",
          },
        });
      }
      return new Response("page", {
        status: 200,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    },
  };
}

function request(path, accept, method = "GET") {
  const headers = accept === undefined ? {} : { accept };
  return new Request(`https://ilya.as${path}`, { method, headers });
}

test("parseAccept reads media types and q values", () => {
  assert.deepEqual(parseAccept("text/markdown, text/html;q=0.8"), [
    { type: "text/markdown", q: 1 },
    { type: "text/html", q: 0.8 },
  ]);
  assert.deepEqual(parseAccept(""), []);
});

test("qualityFor only counts explicit matches", () => {
  const entries = parseAccept("text/html;q=0.9, */*;q=0.5");
  assert.equal(qualityFor(entries, "text/html"), 0.9);
  assert.equal(qualityFor(entries, "text/markdown"), 0);
});

test("prefersMarkdown negotiates only when Markdown is at least as preferred", () => {
  assert.equal(prefersMarkdown("text/markdown"), true);
  assert.equal(prefersMarkdown("text/markdown; charset=utf-8"), true);
  assert.equal(prefersMarkdown("text/markdown, text/html;q=0.8"), true);
  assert.equal(prefersMarkdown("text/markdown;q=0.5, text/html;q=0.9"), false);
  assert.equal(prefersMarkdown("text/html"), false);
  assert.equal(prefersMarkdown("*/*"), false);
  assert.equal(prefersMarkdown(""), false);
});

test("acceptsPage rejects types the page cannot represent", () => {
  assert.equal(acceptsPage(""), true);
  assert.equal(acceptsPage("*/*"), true);
  assert.equal(acceptsPage("text/*"), true);
  assert.equal(acceptsPage("text/html"), true);
  assert.equal(acceptsPage("text/markdown"), true);
  assert.equal(acceptsPage("text/markdown, text/html;q=0.8"), true);
  assert.equal(acceptsPage("application/json"), false);
  assert.equal(acceptsPage("image/png"), false);
  assert.equal(acceptsPage("text/plain"), false);
  assert.equal(acceptsPage("text/html;q=0"), false);
  assert.ok(NOT_ACCEPTABLE_BODY.length > 20);
});

test("appendVary adds Accept without dropping or duplicating values", () => {
  assert.equal(appendVary("Accept-Encoding", "Accept"), "Accept-Encoding, Accept");
  assert.equal(appendVary("accept-encoding, accept", "Accept"), "accept-encoding, accept");
  assert.equal(appendVary(undefined, "Accept"), "Accept");
});

test("markdown404 explains the error and links to the sitemap and llms.txt", () => {
  const body = markdown404("/__probe");
  assert.ok(body.length > 20);
  assert.match(body, /404/);
  assert.match(body, /__probe/);
  assert.match(body, /https:\/\/ilya\.as\/sitemap\.xml/);
  assert.match(body, /https:\/\/ilya\.as\/llms\.txt/);
});

test("homepage returns Markdown with Vary: Accept when asked", async () => {
  const context = contextFor("/");
  const response = await handler(request("/", "text/markdown"), context);

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), MARKDOWN_CONTENT_TYPE);
  assert.match(response.headers.get("vary"), /(^|,\s*)Accept(,|$)/i);
  assert.match(await response.text(), /^# Ilyaas Kapadia/);
});

test("the bundled homepage Markdown matches the published /index.md", () => {
  assert.equal(HOMEPAGE_MARKDOWN, homeMarkdown);
});

test("homepage stays HTML for browsers and wildcards, but advertises Vary: Accept", async () => {
  for (const accept of ["text/html", "*/*", undefined]) {
    const response = await handler(request("/", accept), contextFor("/"));

    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /^text\/html/);
    assert.match(response.headers.get("vary"), /(^|,\s*)Accept(,|$)/i);
  }
});

test("homepage honours a stronger HTML preference", async () => {
  const response = await handler(
    request("/", "text/markdown;q=0.5, text/html;q=0.9"),
    contextFor("/"),
  );

  assert.match(response.headers.get("content-type"), /^text\/html/);
});

test("homepage returns 406 for unsupported Accept types", async () => {
  const response = await handler(request("/", "application/json"), contextFor("/"));

  assert.equal(response.status, 406);
  assert.equal(response.headers.get("content-type"), "text/plain; charset=utf-8");
  assert.match(response.headers.get("vary"), /(^|,\s*)Accept(,|$)/i);
  assert.match(await response.text(), /406 Not Acceptable/);
});

test("404 stays a 404 even for unsupported Accept types", async () => {
  const response = await handler(
    request("/missing", "application/json"),
    contextFor("/missing", { missing: true }),
  );

  assert.equal(response.status, 404);
  assert.match(response.headers.get("content-type"), /^text\/html/);
});

test("404 returns a Markdown body when the client prefers Markdown", async () => {
  const response = await handler(
    request("/does-not-exist", "text/markdown"),
    contextFor("/does-not-exist", { missing: true }),
  );

  assert.equal(response.status, 404);
  assert.equal(response.headers.get("content-type"), MARKDOWN_CONTENT_TYPE);
  assert.match(response.headers.get("vary"), /(^|,\s*)Accept(,|$)/i);
  const body = await response.text();
  assert.match(body, /does-not-exist/);
  assert.match(body, /sitemap\.xml/);
});

test("404 keeps the HTML body for browsers", async () => {
  const response = await handler(
    request("/does-not-exist", "text/html"),
    contextFor("/does-not-exist", { missing: true }),
  );

  assert.equal(response.status, 404);
  assert.match(response.headers.get("content-type"), /^text\/html/);
  assert.match(response.headers.get("vary"), /(^|,\s*)Accept(,|$)/i);
  assert.match(await response.text(), /Not found/);
});

test("HEAD requests do not return a body", async () => {
  const response = await handler(
    request("/does-not-exist", "text/markdown", "HEAD"),
    contextFor("/does-not-exist", { missing: true }),
  );

  assert.equal(response.status, 404);
  assert.equal(await response.text(), "");
});
