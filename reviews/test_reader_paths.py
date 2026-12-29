"""Check the rendered Tea Companion reader paths with the Python standard library.

Run after 'quarto render' with 'python reviews/test_reader_paths.py'.
The optional argument is a different rendered site directory. This test covers
HTML fallbacks and link targets. Exercise menus and the worksheet in a browser too.
"""
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit
import json
import sys


LANGUAGES = ("", "zh-hant-hk/", "zh-hans/")
MUG = ("your-first-mug", "你的第一杯", "你的第一杯")
LABEL = ("how-to-read-a-tea-label", "怎樣讀一張茶標籤", "怎样读一张茶标签")
FIX = ("symptom-dial-map", "症狀-旋鈕對照表", "症状-旋钮对照表")
BREWING = "modules/module-01/03-brewing.html"
GAMES = (
    BREWING + "#two-cup-lab",
    "tea-labels.html#label-detective",
    "modules/module-05/03-trust-games.html#decision-rules-game",
    "tea-reading-studies.html#study-detective",
    "modules/module-03/01-trade-history.html#tea-time-machine",
    "modules/module-03/04-regional-scripts.html#set-the-tea-table",
)
SYMPTOMS = {"cup-bitter", "cup-weak", "cup-cloudy", "cup-second"}


class Page(HTMLParser):
    def __init__(self, site, path):
        super().__init__()
        self.path = path
        self.ids = Counter()
        self.links = set()
        self.contents = set()
        self.h1 = 0
        self.actions = []
        self.details = set()
        self.assets = set()
        self.feed((site / path).read_text(encoding="utf-8"))
        self.close()

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if attrs.get("id"):
            self.ids[attrs["id"]] += 1
        if tag == "details":
            self.details.add(attrs.get("id"))
        if tag == "h1":
            self.h1 += 1
        if tag == "a" and attrs.get("id", "").startswith("toc-"):
            self.contents.add(unquote(attrs.get("href", "")).lstrip("#"))
        if tag == "a" and "href" in attrs:
            url = urlsplit(urljoin("/" + self.path, attrs["href"]))
            if url.netloc or url.scheme:
                return
            path = unquote(url.path).lstrip("/")
            if not path or path.endswith("/"):
                path += "index.html"
            target = path + ("#" + unquote(url.fragment) if url.fragment else "")
            self.links.add(target)
            if "tea-choice" in attrs.get("class", "").split():
                self.actions.append(target)
        if tag in {"link", "script", "img"}:
            ref = attrs.get("src") or attrs.get("href")
            if ref:
                self.assets.add(urlsplit(urljoin("/" + self.path, ref)).path.lstrip("/"))


def check(site):
    pages = {p.relative_to(site).as_posix(): Page(site, p.relative_to(site).as_posix())
             for p in site.rglob("*.html") if "site_libs" not in p.parts}
    errors = []

    def expect(condition, message):
        if not condition:
            errors.append(message)

    expect("index.html" in pages, "No rendered home page. Run quarto render first.")
    for key, page in pages.items():
        root = next((lang for lang in LANGUAGES[1:] if key.startswith(lang)), "")
        path = key[len(root):]
        expect(page.h1 == 1, f"{key} needs one visible page heading")
        expect(all(n == 1 for n in page.ids.values()), f"{key} has duplicate HTML IDs")
        for lang in LANGUAGES:
            destination = lang + path
            expect(destination in pages and destination in page.links,
                   f"{key} needs a language link to {destination}")
        for file in ("assets/tea-guide.css", "assets/tea-section-ids.js", "assets/tea-guide.js"):
            expect(file in page.assets and (site / file).is_file(), f"{key} needs {file}")
        for target in page.links:
            dest, _, fragment = target.partition("#")
            if dest.endswith(".html"):
                expect(dest in pages, f"{key} links to missing {dest}")
                if dest in pages and fragment:
                    expect(pages[dest].ids[fragment] == 1, f"{key} needs a unique target at {target}")

        if path in ("index.html", "tea-troubleshoot.html"):
            expect(SYMPTOMS <= page.details, f"{key} needs four native symptom choices")
        if path == "index.html":
            i = LANGUAGES.index(root)
            expect(page.actions == [root + "tea-basics.html#" + MUG[i], root + "tea-labels.html#" + LABEL[i]],
                   f"{key} needs first-cup and tea-label shortcuts")
            expect({"fix-my-tea", "tea-games", "compare-cups"} <= page.details, f"{key} needs the three foldouts")
            for link in (*GAMES, "tea-museum.html", "modules/index.html", "tea-troubleshoot.html#" + FIX[i],
                         BREWING + "#tea-tasting-sheet"):
                expect(root + link in page.links, f"{key} needs {link}")
        if path == BREWING:
            for anchor in ("try-it-two-cups-one-change", "tea-tasting-sheet", "two-cup-lab"):
                expect(page.ids[anchor] == 1, f"{key} needs a unique {anchor}")
        if path == "modules/module-03/03-plantation-aftershock.html":
            handoff = ("handoff", "交給下一節", "交给下一节")[LANGUAGES.index(root)]
            expect({handoff, "references"} <= page.contents, f"{key} needs the last two sections in its contents")

    index = site / "assets/tea-section-ids.js"
    if index.is_file():
        data = index.read_text(encoding="utf-8").partition("window.teaSectionIds = ")[2]
        for path, rows in json.loads(data.strip().removesuffix(";")).items():
            for row in rows:
                expect(len(row) == 3, f"Missing translation in {path} for {row}")
                for lang, fragment in zip(LANGUAGES, row):
                    page = pages.get(lang + path)
                    expect(page and page.ids[fragment] == 1, f"Missing {lang}{path}#{fragment}")
            for edition in zip(*rows):
                expect(len(set(edition)) == len(rows), f"Conflicting section links in {path}")

    if errors:
        raise SystemExit("\n".join(errors))
    print(f"Reader paths passed on {len(pages)} rendered pages.")


if __name__ == "__main__":
    check(Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[1] / "_site")
