import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { JSDOM } from "jsdom";
import { applyTheme, normalizeTheme, overrideThemeColor, THEME_COLORS } from "../src/lib/theme.ts";
import { siteTheme } from "../src/theme/siteTheme.ts";

const indexHtml = readFileSync(
  new URL("../index.html", import.meta.url),
  "utf8"
);

test("app shell prevents referrer leakage for 302 video playback", () => {
  assert.match(
    indexHtml,
    /<meta\s+name="referrer"\s+content="no-referrer"\s*\/?>/
  );
});

test("saved and live themes keep favicons under the versioned asset path", async (t) => {
  const base = "/_frontend/test/1.0.0/";
  const dom = new JSDOM(indexHtml.replaceAll('href="/', `href="${base}`), {
    url: "http://localhost/video/1",
    runScripts: "dangerously",
    beforeParse(window) {
      window.localStorage.setItem("video-site:theme", "light");
      window.Storage.prototype.setItem = () => { throw new Error("Storage quota exceeded"); };
    },
  });
  t.after(() => dom.window.close());
  const doc = dom.window.document;
  assert.equal(doc.documentElement.dataset.theme, "light");
  assert.equal(dom.window.localStorage.getItem("video-site:theme"), "light");
  assert.equal(doc.querySelector('meta[name="theme-color"]')?.getAttribute("content"), THEME_COLORS.light);

  const icons = Array.from(doc.querySelectorAll<HTMLLinkElement>('link[rel="icon"]'));
  const paths = () => icons.map((icon) => new URL(icon.href).pathname);
  const light = paths();
  assert.equal(icons.length, 2);
  assert.deepEqual(light, icons.map((icon) => base + icon.dataset.light));
  doc.documentElement.dataset.theme = "dark";
  await Promise.resolve();
  const dark = paths();
  for (const path of [...light, ...dark]) {
    assert.ok(path.startsWith(base) && path.length > base.length);
    assert.ok(existsSync(new URL("../public/" + path.slice(base.length), import.meta.url)), path);
  }
  assert.ok(dark.every((path, i) => path !== light[i]));
  doc.documentElement.dataset.theme = "light";
  await Promise.resolve();
  assert.deepEqual(paths(), light);
});

test("retired light palettes restore as light before the app mounts", () => {
  for (const saved of ["pink", "sky"]) {
    const dom = new JSDOM(indexHtml, {
      url: "http://localhost/",
      runScripts: "dangerously",
      beforeParse(window) {
        window.localStorage.setItem("video-site:theme", saved);
      },
    });
    try {
      assert.equal(dom.window.document.documentElement.dataset.theme, "light");
    } finally {
      dom.window.close();
    }
  }
});

test("browser chrome colors match each theme's page background token", () => {
  const tokens = readFileSync(new URL("../src/styles/tokens.css", import.meta.url), "utf8");
  for (const theme of ["dark", "light"] as const) {
    const block = tokens.slice(tokens.indexOf(`:root[data-theme="${theme}"]`));
    const pageBackground = /--bg-page:\s*([^;]+);/.exec(block)?.[1].trim();
    assert.equal(THEME_COLORS[theme], pageBackground);
  }
});

test("normalizeTheme migrates retired light palettes just like index.html", () => {
  assert.equal(normalizeTheme("dark"), "dark");
  assert.equal(normalizeTheme("light"), "light");
  assert.equal(normalizeTheme("pink"), "light");
  assert.equal(normalizeTheme("sky"), "light");
  assert.equal(normalizeTheme("unknown"), null);
});

test("overrideThemeColor survives applyTheme and restores the active theme color", () => {
  const dom = new JSDOM(indexHtml, { url: "http://localhost/" });
  const prevDocument = globalThis.document;
  const prevLocalStorage = globalThis.localStorage;
  Object.defineProperty(globalThis, "document", { value: dom.window.document, configurable: true });
  Object.defineProperty(globalThis, "localStorage", { value: dom.window.localStorage, configurable: true });
  try {
    applyTheme("dark");
    const restore = overrideThemeColor("#000000");
    assert.equal(
      dom.window.document.querySelector('meta[name="theme-color"]')?.getAttribute("content"),
      "#000000"
    );
    applyTheme("light");
    assert.equal(dom.window.document.documentElement.getAttribute("data-theme"), "light");
    assert.equal(
      dom.window.document.querySelector('meta[name="theme-color"]')?.getAttribute("content"),
      "#000000"
    );
    restore();
    assert.equal(
      dom.window.document.querySelector('meta[name="theme-color"]')?.getAttribute("content"),
      THEME_COLORS.light
    );
  } finally {
    Object.defineProperty(globalThis, "document", { value: prevDocument, configurable: true });
    Object.defineProperty(globalThis, "localStorage", { value: prevLocalStorage, configurable: true });
    dom.window.close();
  }
});

test("siteTheme tokens stay aligned with tokens.css across light and dark themes", () => {
  const tokensCss = readFileSync(new URL("../src/styles/tokens.css", import.meta.url), "utf8");
  const darkBlock = tokensCss.slice(
    tokensCss.indexOf(':root[data-theme="dark"]'),
    tokensCss.indexOf(':root[data-theme="light"]')
  );
  const lightBlock = tokensCss.slice(tokensCss.indexOf(':root[data-theme="light"]'));
  const readToken = (block: string, name: string) =>
    new RegExp(`${name}:\\s*([^;]+);`).exec(block)?.[1].trim();

  const sharedPairs: ReadonlyArray<[string, keyof typeof siteTheme.tokens]> = [
    ["--bg-page", "--color-background-body"],
    ["--bg-surface", "--color-background-surface"],
    ["--bg-overlay", "--color-overlay"],
    ["--accent", "--color-accent"],
    ["--accent-soft", "--color-accent-muted"],
    ["--success-soft", "--color-success-muted"],
    ["--warning-soft", "--color-warning-muted"],
    ["--danger-soft", "--color-error-muted"],
    ["--info-soft", "--color-info-muted"],
  ];

  const parseLightDark = (value: unknown): [string, string] => {
    if (Array.isArray(value) && value.length === 2) return [String(value[0]), String(value[1])];
    const str = String(value);
    const inner = /^light-dark\((.+)\)$/.exec(str)?.[1];
    assert.ok(inner, `expected light-dark(...) token value, got ${str}`);
    let depth = 0;
    let splitAt = -1;
    for (let i = 0; i < inner.length; i += 1) {
      if (inner[i] === "(") depth += 1;
      else if (inner[i] === ")") depth -= 1;
      else if (inner[i] === "," && depth === 0) {
        splitAt = i;
        break;
      }
    }
    assert.notEqual(splitAt, -1, `could not split light-dark token: ${str}`);
    return [inner.slice(0, splitAt).trim(), inner.slice(splitAt + 1).trim()];
  };

  for (const [cssVar, astryxVar] of sharedPairs) {
    const [lightVal, darkVal] = parseLightDark(siteTheme.tokens[astryxVar]);
    assert.equal(lightVal, readToken(lightBlock, cssVar), `light drift: ${cssVar} vs ${astryxVar}`);
    assert.equal(darkVal, readToken(darkBlock, cssVar), `dark drift: ${cssVar} vs ${astryxVar}`);
  }
});

test("siteTheme keeps Badge line-height normal for CJK vertical centering", () => {
  assert.equal(siteTheme.components?.badge?.base?.lineHeight, "normal");
  const siteThemeCss = readFileSync(new URL("../src/theme/siteTheme.css", import.meta.url), "utf8");
  assert.match(siteThemeCss, /\.astryx-badge\s*\{[^}]*line-height:\s*normal;/);
  assert.match(siteThemeCss, /\.astryx-badge\[data-variant="neutral"\]\s*\{/);
});
