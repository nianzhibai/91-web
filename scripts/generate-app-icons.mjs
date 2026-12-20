// Run with `node scripts/generate-app-icons.mjs` and an FFmpeg build with librsvg.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { tsImport } from "tsx/esm/api";
import postcss from "postcss";

const root = fileURLToPath(new URL("../", import.meta.url));
const publicDir = join(root, "public");
const { BrandMark } = await tsImport("../src/components/BrandMark.tsx", import.meta.url);
const manifest = JSON.parse(readFileSync(join(publicDir, "manifest.webmanifest"), "utf8"));
const tokens = postcss.parse(readFileSync(join(root, "src/styles/tokens.css"), "utf8"));
const standardRatio = 0.94;

function brandColors(theme) {
  const colors = new Map();
  tokens.walkRules((rule) => {
    if (!rule.selectors.includes(`:root[data-theme="${theme}"]`)) return;
    rule.walkDecls((decl) => colors.set(decl.prop, decl.value));
  });
  return { accent: colors.get("--brand"), ink: colors.get("--text-strong") };
}

const dark = brandColors("dark");
const light = brandColors("light");
const background = manifest.background_color;
for (const color of [...Object.values(dark), ...Object.values(light), background]) {
  if (!/^#[0-9a-f]{6}$/i.test(color)) throw new Error(`Invalid icon color: ${color}`);
}

function renderMark(size, ratio, colors) {
  const width = size * ratio;
  const inset = (size - width) / 2;
  return renderToStaticMarkup(createElement(BrandMark, {
    ...colors,
    x: inset, y: inset, width, height: width,
  }));
}

// Separate URLs let the tab follow the site theme independently of the browser.
for (const [file, palette] of [["favicon.svg", dark], ["favicon-light.svg", light]]) {
  const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  ${renderMark(100, standardRatio, palette)}
</svg>
`;
  writeFileSync(join(publicDir, file), favicon);
}

function renderIcon(output, size, ratio, { opaque = false, palette = dark } = {}) {
  const mark = renderMark(size, ratio, palette);
  const backdrop = opaque ? `<rect width="100%" height="100%" fill="${background}"/>` : "";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">${backdrop}${mark}</svg>`;
  const png = execFileSync("ffmpeg", [
    "-v", "error", "-f", "image2pipe", "-frame_size", String(Buffer.byteLength(svg)), "-c:v", "librsvg", "-i", "pipe:0",
    "-frames:v", "1", "-pix_fmt", opaque ? "rgb24" : "rgba",
    "-compression_level", "9", "-c:v", "png", "-f", "image2pipe", "pipe:1",
  ], { input: svg });
  writeFileSync(output, png);
}

for (const icon of manifest.icons) {
  const size = Number.parseInt(icon.sizes, 10);
  const output = join(publicDir, icon.src);
  if (icon.purpose === "maskable") {
    // At 65% width, the mark's four corners fit inside the 80% safe circle.
    renderIcon(output, size, 0.65, { opaque: true });
  } else {
    renderIcon(output, size, standardRatio);
  }
}

const index = readFileSync(join(root, "index.html"), "utf8");
const tab = /<link rel="icon" type="image\/png" sizes="(\d+)x\d+"[^>]*data-light="([^"]+)"/.exec(index);
if (!tab) throw new Error("Missing light PNG favicon in index.html");
renderIcon(join(publicDir, tab[2]), Number(tab[1]), standardRatio, { palette: light });
const touch = /<link rel="apple-touch-icon" sizes="(\d+)x\d+" href="\/([^"]+)"/.exec(index);
if (!touch) throw new Error("Missing apple-touch-icon in index.html");
renderIcon(join(publicDir, touch[2]), Number(touch[1]), 0.78, { opaque: true });
renderIcon(join(publicDir, "icon.png"), 512, 0.78, { opaque: true });
renderIcon(join(root, "src/assets/brand-icon.png"), 160, standardRatio);
