#!/usr/bin/env python3
"""Regenerate sitemap.xml from the HTML pages in this repository.

Rules (matching how Netlify serves the site):

- /index.html          -> https://ilya.as/
- /dir/index.html      -> https://ilya.as/dir/
- /post.html           -> https://ilya.as/post   (Pretty URLs)
- /brotato/game.html   -> https://ilya.as/brotato/game

404 pages, the shared template, and the unlisted /date page are excluded.
Paths are lowercased because Netlify 301-redirects mixed-case URLs to the
lowercase form. lastmod is the date of the last git commit that touched the
file, falling back to today for brand-new files.

Usage: python3 generate_sitemap.py
"""

from __future__ import annotations

import datetime
import os
import subprocess
import xml.etree.ElementTree as ET
from xml.sax.saxutils import escape

ROOT = os.path.dirname(os.path.abspath(__file__))
BASE_URL = "https://ilya.as"
OUTPUT = os.path.join(ROOT, "sitemap.xml")

# Files that are not indexable pages.
EXCLUDED_NAMES = {"404.html", "template.html"}
# The /date page is unlisted (it is also excluded from the blog index).
EXCLUDED_PATHS = {"date"}


def git_lastmod(relpath: str) -> str:
    try:
        result = subprocess.run(
            ["git", "log", "-1", "--format=%cs", "--", relpath],
            cwd=ROOT,
            capture_output=True,
            text=True,
            check=True,
        )
        value = result.stdout.strip()
        if value:
            return value
    except (OSError, subprocess.CalledProcessError):
        pass
    return datetime.date.today().isoformat()


def page_url(relpath: str) -> str | None:
    parts = relpath.split(os.sep)
    name = parts[-1]
    if name in EXCLUDED_NAMES:
        return None
    if relpath in EXCLUDED_PATHS:
        return None
    if name == "index.html":
        directory = "/".join(parts[:-1])
        return BASE_URL + ("/" + directory + "/" if directory else "/")
    if name.endswith(".html"):
        return BASE_URL + "/" + "/".join(parts)[:-5]
    return None


def main() -> None:
    urls: dict[str, str] = {}
    for dirpath, dirnames, filenames in os.walk(ROOT):
        dirnames[:] = sorted(d for d in dirnames if d != ".git")
        for filename in sorted(filenames):
            if not filename.endswith(".html"):
                continue
            full = os.path.join(dirpath, filename)
            relpath = os.path.relpath(full, ROOT)
            url = page_url(relpath)
            if not url:
                continue
            url = url.lower()
            if url in urls:
                print(f"warning: {url} is produced by both {urls[url]} and {relpath}")
                continue
            urls[url] = relpath

    namespace = "http://www.sitemaps.org/schemas/sitemap/0.9"
    ET.register_namespace("", namespace)
    urlset = ET.Element(f"{{{namespace}}}urlset")
    for url in sorted(urls):
        entry = ET.SubElement(urlset, f"{{{namespace}}}url")
        ET.SubElement(entry, f"{{{namespace}}}loc").text = escape(url)
        ET.SubElement(entry, f"{{{namespace}}}lastmod").text = git_lastmod(urls[url])

    tree = ET.ElementTree(urlset)
    ET.indent(tree, space="  ")
    tree.write(OUTPUT, encoding="utf-8", xml_declaration=True)
    print(f"wrote {OUTPUT} with {len(urls)} URLs")


if __name__ == "__main__":
    main()
