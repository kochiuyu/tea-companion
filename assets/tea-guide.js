/* Small enhancements for the multilingual guide. All reading paths work without JS. */
(() => {
  "use strict";

  const languages = ["en", "zh-Hant-HK", "zh-Hans"];
  const siteRoot = new URL("../", document.currentScript.src).pathname;
  let sections = [];
  // Only send readers to section IDs known to exist across all three editions.
  const sharedIds = new Set([
    "tea-games", "compare-cups", "fix-my-tea", "cup-bitter", "cup-weak",
    "cup-cloudy", "cup-second", "try-it-two-cups-one-change", "tea-tasting-sheet",
    "two-cup-lab", "label-detective", "decision-rules-game", "study-detective",
    "tea-time-machine", "set-the-tea-table", "type-map", "grades",
    "label-reading", "label-chinese-names", "label-japanese-names", "label-western-names",
    "tea-time-reading", "tea-table-reading"
  ]);

  function languageOf(url) {
    if (url.pathname.includes("/zh-hant-hk/")) return languages[1];
    if (url.pathname.includes("/zh-hans/")) return languages[2];
    return languages[0];
  }

  function currentSection() {
    try {
      return decodeURIComponent(location.hash.slice(1));
    } catch {
      return "";
    }
  }

  function translatedId(id, language) {
    if (sharedIds.has(id)) return id;
    // Glossary terms have stable IDs in all three languages. Footnote numbers do not.
    if (location.pathname.endsWith("/glossary.html") && document.getElementById(id)?.matches("td span[id]")) return id;
    const names = sections.find(group => group.includes(id));
    return names ? names[languages.indexOf(language)] : "";
  }

  // Quarto sizes its fixed navigation and folds long introductions during load.
  // Keep an incoming shortcut's heading clear if that layout change covered it.
  function revealShortcut(event) {
    if (event.persisted || !location.hash) return;
    const id = currentSection();
    if (!translatedId(id, languageOf(location))) return;
    const target = document.getElementById(id);
    if (!target) return;
    const heading = target.querySelector(":scope > h2, :scope > summary") || target;
    requestAnimationFrame(() => {
      if (currentSection() !== id) return;
      const top = heading.getBoundingClientRect().top;
      const bar = document.getElementById("quarto-header")?.offsetHeight || 0;
      if (top < bar + 4 && top > -window.innerHeight) {
        window.scrollBy({top: top - bar - 16, behavior: "instant"});
      }
    });
  }

  function setupLanguages() {
    // The museum publishes the same three links as an unwrapped paragraph.
    const selector = document.querySelector("[data-tea-museum]")
      ? "main > p > a[href$='tea-museum.html']"
      : "main .lang-switcher a[href]";
    const strip = [...document.querySelectorAll(selector)];
    const pages = new Map();
    for (const link of strip) {
      const url = new URL(link.href);
      if (url.origin === location.origin) pages.set(languageOf(url), url);
    }
    if (strip.length !== languages.length || pages.size !== languages.length) return;
    const path = pages.get("en").pathname.slice(siteRoot.length);
    const page = !path || path.endsWith("/") ? path + "index.html" : path;
    sections = window.teaSectionIds?.[page] || [];

    const toggle = [...document.querySelectorAll(".navbar .dropdown-toggle")]
      .find(el => /Language|語言|语言/.test(el.textContent));
    const menu = toggle?.closest(".dropdown")?.querySelectorAll(".dropdown-menu a[href]") || [];
    const current = languageOf(location);
    const links = [...strip, ...menu].map(link => {
      const lang = languageOf(new URL(link.href));
      link.lang = lang;
      link.hreflang = lang;
      if (lang === current) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
      return {link, lang};
    });

    function update(id) {
      for (const {link, lang} of links) {
        const url = new URL(pages.get(lang));
        url.hash = translatedId(id, lang);
        link.href = url.href;
      }
    }

    function followSection() {
      const id = currentSection();
      const item = document.getElementById(id);
      if (item?.matches("details") && sharedIds.has(id)) {
        const parent = item.parentElement.closest("details");
        if (parent) parent.open = true;
        item.open = true;
      }
      update(item ? id : "");
    }

    // A reader can open a symptom without changing the current URL.
    for (const item of document.querySelectorAll(".tea-start details[id], .tea-symptoms details[id]")) {
      item.addEventListener("toggle", () => {
        // When the native accordion switches rows, the closing toggle may fire last.
        if (item.parentElement.closest("details:not([open])")) return;
        const selected = item.matches(".tea-symptoms details")
          ? item.parentElement.querySelector("details[open]") || item.parentElement.closest("details[open]")
          : item.open ? item.querySelector("details[open]") || item : null;
        update(selected?.id || "");
      });
    }
    // A reader can also reach a heading by scrolling without following a link.
    // Use the section under the toolbar, without changing the URL or browser history.
    if (!document.querySelector(".tea-start")) {
      const blocks = [...document.querySelectorAll("main section.level2[id], main .tea-tasting[id]")].reverse();
      function readingPosition() {
        // An expanded phone menu adds its height to the top of the page.
        // Preserve the reading position from before it opened.
        if (window.scrollY < 64 || document.querySelector(
          ".navbar-collapse.show, .navbar-collapse.collapsing, .navbar .dropdown-menu.show"
        )) return;
        const anchor = document.getElementById(currentSection());
        if (anchor && !anchor.matches("section.level2")) {
          const box = anchor.getBoundingClientRect();
          if (box.bottom > 64 && box.top < window.innerHeight) return;
        }
        const line = Math.min(156, window.innerHeight / 3);
        const reading = blocks.find(block => {
          const box = block.getBoundingClientRect();
          const heading = block.querySelector(":scope > h2");
          const start = heading ? heading.getBoundingClientRect().top : box.top;
          return start <= line && box.bottom > line;
        });
        if (reading) update(reading.id);
      }
      window.addEventListener("scrollend", readingPosition);
      document.querySelector(".navbar-collapse")?.addEventListener("show.bs.collapse", readingPosition);
      toggle?.addEventListener("show.bs.dropdown", readingPosition);
    }
    window.addEventListener("hashchange", followSection);
    window.addEventListener("pageshow", revealShortcut);
    followSection();
  }

  function setupSheet(sheet) {
    const table = sheet.querySelector("table");
    const headings = table?.tHead?.rows[0]?.cells;
    const rows = table?.tBodies[0]?.rows;
    if (!headings || headings.length !== 3 || !rows || !rows.length) return;
    if ([...rows].some(row => row.cells.length !== 3)) return;
    const notes = [];
    for (const row of rows) {
      const prompt = row.cells[0].textContent.trim();
      const inputs = [];
      // The final question asks for one preference across the pair.
      const preference = row === rows[rows.length - 1];
      if (preference) {
        row.deleteCell(2);
        row.cells[1].colSpan = 2;
      }
      for (const column of preference ? [1] : [1, 2]) {
        const input = document.createElement("textarea");
        input.rows = 2;
        input.autocomplete = "off";
        input.setAttribute("aria-label", preference ? prompt : headings[column].textContent.trim() + " · " + prompt);
        row.cells[column].append(input);
        inputs.push(input);
      }
      notes.push({prompt, inputs, preference});
    }
    const download = document.createElement("button");
    download.type = "button";
    download.textContent = sheet.dataset.save;
    download.className = "tea-save";
    download.disabled = true;
    const update = () => {
      download.disabled = !notes.some(row => row.inputs.some(el => el.value.trim()));
    };
    sheet.addEventListener("input", update);
    window.addEventListener("pageshow", update);
    download.addEventListener("click", () => {
      const lines = [sheet.querySelector("strong").textContent.trim()];
      for (const {prompt, inputs, preference} of notes) {
        if (!inputs.some(input => input.value.trim())) continue;
        lines.push("", prompt);
        inputs.forEach((input, index) => {
          if (!input.value.trim()) return;
          const label = preference ? "" : headings[index + 1].textContent.trim() + " · ";
          lines.push(label + input.value.trim());
        });
      }
      // Generate a plain-text file locally. No account, upload or browser storage.
      const url = URL.createObjectURL(new Blob([lines.join("\n") + "\n"], {type: "text/plain;charset=utf-8"}));
      const link = document.createElement("a");
      link.href = url;
      link.download = "tea-companion-" + languageOf(location) + ".txt";
      sheet.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    });
    sheet.querySelector(".tea-tasting-note").hidden = false;
    sheet.append(download);
  }

  document.addEventListener("DOMContentLoaded", () => {
    setupLanguages();
    document.querySelectorAll(".tea-tasting").forEach(setupSheet);
  });
})();
