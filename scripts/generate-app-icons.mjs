// Rebuild transparent and opaque brand/PWA icons from public/icon.png without redrawing it.
// Run `node scripts/generate-app-icons.mjs`; ffmpeg must be installed.
// Keep "any" (transparent) and "maskable" (opaque manifest background_color) icons as
// separate images: Chrome uses "maskable" for Android adaptive launcher icons and native
// splash screens, where matching background_color hides the icon frame seamlessly, while
// transparent "any" and in-app brand assets float cleanly on both dark and light surfaces.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = fileURLToPath(new URL("../", import.meta.url));
const publicDir = join(rootDir, "public");
const assetsDir = join(rootDir, "src", "assets");
const sourcePath = join(publicDir, "icon.png");
const manifestPath = join(publicDir, "manifest.webmanifest");
const size = 512;
const count = size * size;

const sourceFile = readFileSync(sourcePath);
if (sourceFile.readUInt32BE(16) !== size || sourceFile.readUInt32BE(20) !== size) {
  throw new Error("The source logo must be 512x512");
}

const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
const manifestBgHex = String(manifest.background_color || "").trim();
if (!/^#[0-9a-fA-F]{6}$/.test(manifestBgHex)) {
  throw new Error(`Invalid manifest background_color: ${manifestBgHex}`);
}
const opaqueBgRgb = [
  Number.parseInt(manifestBgHex.slice(1, 3), 16),
  Number.parseInt(manifestBgHex.slice(3, 5), 16),
  Number.parseInt(manifestBgHex.slice(5, 7), 16),
];

function ffmpeg(args) {
  return execFileSync("ffmpeg", ["-v", "error", ...args], {
    maxBuffer: count * 8,
  });
}

const source = ffmpeg([
  "-i", sourcePath, "-f", "rawvideo", "-pix_fmt", "rgba", "-",
]);

// Sample the original charcoal background above the mark and the pure red outline color.
const sampleOffset = (32 * size + size / 2) * 4;
const srcBgR = source[sampleOffset];
const srcBgG = source[sampleOffset + 1];
const srcBgB = source[sampleOffset + 2];

let redSumR = 0;
let redSumG = 0;
let redSumB = 0;
let redCount = 0;
for (let index = 0; index < count; index++) {
  const r = source[index * 4];
  const g = source[index * 4 + 1];
  const b = source[index * 4 + 2];
  if (r - Math.max(g, b) > 180) {
    redSumR += r;
    redSumG += g;
    redSumB += b;
    redCount += 1;
  }
}
if (redCount === 0) {
  throw new Error("Could not sample red outline color from public/icon.png");
}
const redR = Math.round(redSumR / redCount);
const redG = Math.round(redSumG / redCount);
const redB = Math.round(redSumB / redCount);

// Red strokes form closed outlines around both digits and the interior loop of "9".
const isRedBarrier = new Uint8Array(count);
for (let index = 0; index < count; index++) {
  const r = source[index * 4];
  const g = source[index * 4 + 1];
  const b = source[index * 4 + 2];
  if (r > 100 && r - Math.max(g, b) > 55) {
    isRedBarrier[index] = 1;
  }
}

function visitNeighbors(index, visit) {
  const x = index % size;
  const y = Math.floor(index / size);
  if (x > 0) visit(index - 1);
  if (x < size - 1) visit(index + 1);
  if (y > 0) visit(index - size);
  if (y < size - 1) visit(index + size);
}

// Flood-fill the exterior background from canvas edges, stopping at the red outline.
const isBgRegion = new Uint8Array(count);
const queue = new Int32Array(count);
let head = 0;
let tail = 0;
function markBg(index) {
  if (!isBgRegion[index] && !isRedBarrier[index]) {
    isBgRegion[index] = 1;
    queue[tail++] = index;
  }
}
for (let position = 0; position < size; position++) {
  markBg(position);
  markBg((size - 1) * size + position);
  markBg(position * size);
  markBg(position * size + size - 1);
}
while (head < tail) visitNeighbors(queue[head++], markBg);

// Also punch out enclosed background counters (e.g. the loop inside "9") whose
// average RGB matches the sampled charcoal background rather than the lighter digit fill.
const visited = new Uint8Array(count);
for (let index = 0; index < count; index++) {
  if (isBgRegion[index] || isRedBarrier[index] || visited[index]) continue;
  let compHead = 0;
  let compTail = 0;
  visited[index] = 1;
  queue[compTail++] = index;
  const members = [index];
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  while (compHead < compTail) {
    const current = queue[compHead++];
    sumR += source[current * 4];
    sumG += source[current * 4 + 1];
    sumB += source[current * 4 + 2];
    visitNeighbors(current, (neighbor) => {
      if (!isBgRegion[neighbor] && !isRedBarrier[neighbor] && !visited[neighbor]) {
        visited[neighbor] = 1;
        queue[compTail++] = neighbor;
        members.push(neighbor);
      }
    });
  }
  const n = members.length;
  const dist = Math.hypot(
    sumR / n - srcBgR,
    sumG / n - srcBgG,
    sumB / n - srcBgB
  );
  if (n > 1000 && dist < 5) {
    for (const member of members) isBgRegion[member] = 1;
  }
}

// Locate boundary pixels within 3px of the bg/outline edge for smooth color-unmixed alpha.
const nearBg = new Uint8Array(count);
const nearFg = new Uint8Array(count);
const bleedZone = new Uint8Array(count);
for (let index = 0; index < count; index++) {
  const x = index % size;
  const y = Math.floor(index / size);
  if (isBgRegion[index]) {
    for (let dy = -4; dy <= 4; dy++) {
      const ny = y + dy;
      if (ny < 0 || ny >= size) continue;
      for (let dx = -4; dx <= 4; dx++) {
        const nx = x + dx;
        if (nx < 0 || nx >= size) continue;
        if (isRedBarrier[ny * size + nx]) {
          bleedZone[index] = 1;
          if (Math.abs(dx) <= 3 && Math.abs(dy) <= 3) nearFg[index] = 1;
        }
      }
    }
  } else if (isRedBarrier[index]) {
    for (let dy = -3; dy <= 3; dy++) {
      const ny = y + dy;
      if (ny < 0 || ny >= size) continue;
      for (let dx = -3; dx <= 3; dx++) {
        const nx = x + dx;
        if (nx < 0 || nx >= size) continue;
        if (isBgRegion[ny * size + nx]) nearBg[index] = 1;
      }
    }
  }
}

const cutout = Buffer.from(source);
const denomR = redR - srcBgR;
const denomG = redG - srcBgG;
const denomB = redB - srcBgB;
const denomLen2 = denomR * denomR + denomG * denomG + denomB * denomB;

for (let index = 0; index < count; index++) {
  const offset = index * 4;
  if (isBgRegion[index] && !nearFg[index]) {
    if (bleedZone[index]) {
      // Bleed outline red into adjacent alpha=0 pixels to prevent dark fringes during resampling.
      cutout[offset] = redR;
      cutout[offset + 1] = redG;
      cutout[offset + 2] = redB;
      cutout[offset + 3] = 0;
    } else {
      cutout[offset] = 0;
      cutout[offset + 1] = 0;
      cutout[offset + 2] = 0;
      cutout[offset + 3] = 0;
    }
    continue;
  }
  if (nearFg[index] || nearBg[index]) {
    const dr = source[offset] - srcBgR;
    const dg = source[offset + 1] - srcBgG;
    const db = source[offset + 2] - srcBgB;
    const tProj = (dr * denomR + dg * denomG + db * denomB) / denomLen2;
    if (isBgRegion[index]) {
      if (tProj <= 0.02) {
        cutout[offset] = redR;
        cutout[offset + 1] = redG;
        cutout[offset + 2] = redB;
        cutout[offset + 3] = 0;
      } else {
        const alpha = Math.max(0, Math.min(1, tProj));
        cutout[offset] = redR;
        cutout[offset + 1] = redG;
        cutout[offset + 2] = redB;
        cutout[offset + 3] = Math.round(alpha * 255);
      }
    } else if (nearBg[index] && tProj < 0.98) {
      const alpha = Math.max(0, Math.min(1, tProj));
      cutout[offset] = redR;
      cutout[offset + 1] = redG;
      cutout[offset + 2] = redB;
      cutout[offset + 3] = Math.round(alpha * 255);
    } else {
      cutout[offset + 3] = 255;
    }
  } else {
    cutout[offset + 3] = 255;
  }
}

// Compute tight optical bounding box of the visible mark so every icon is centered accurately.
let minX = size;
let maxX = 0;
let minY = size;
let maxY = 0;
for (let y = 0; y < size; y++) {
  for (let x = 0; x < size; x++) {
    if (cutout[(y * size + x) * 4 + 3] > 16) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
}
const pad = 2;
const cropX = Math.max(0, minX - pad);
const cropY = Math.max(0, minY - pad);
const cropW = Math.min(size - cropX, maxX - minX + 1 + pad * 2);
const cropH = Math.min(size - cropY, maxY - minY + 1 + pad * 2);

const workDir = mkdtempSync(join(tmpdir(), "91-app-icons-"));
const cutoutPath = join(workDir, "mark.rgba");
const opaqueBgPath = join(workDir, "opaque-bg.rgba");

function renderTransparentIcon(canvasSize, markWidth, outputPath) {
  const markHeight = Math.round((markWidth * cropH) / cropW);
  const padX = Math.round((canvasSize - markWidth) / 2);
  const padY = Math.round((canvasSize - markHeight) / 2);
  ffmpeg([
    "-f", "rawvideo", "-pixel_format", "rgba", "-video_size", `${size}x${size}`,
    "-i", cutoutPath,
    "-vf",
    [
      `crop=${cropW}:${cropH}:${cropX}:${cropY}`,
      "premultiply=inplace=1",
      `scale=${markWidth}:${markHeight}:flags=lanczos`,
      "unpremultiply=inplace=1",
      `pad=${canvasSize}:${canvasSize}:${padX}:${padY}:color=0x00000000`,
    ].join(","),
    "-frames:v", "1", "-update", "1", "-pix_fmt", "rgba",
    "-compression_level", "9", "-y", outputPath,
  ]);
}

function renderOpaqueIcon(canvasSize, markWidth, outputPath) {
  const markHeight = Math.round((markWidth * cropH) / cropW);
  ffmpeg([
    "-f", "rawvideo", "-pixel_format", "rgba", "-video_size", `${size}x${size}`,
    "-i", opaqueBgPath,
    "-f", "rawvideo", "-pixel_format", "rgba", "-video_size", `${size}x${size}`,
    "-i", cutoutPath,
    "-filter_complex",
    [
      `[0:v]scale=${canvasSize}:${canvasSize}:flags=neighbor[bg]`,
      `[1:v]crop=${cropW}:${cropH}:${cropX}:${cropY},premultiply=inplace=1,scale=${markWidth}:${markHeight}:flags=lanczos,unpremultiply=inplace=1[mark]`,
      "[bg][mark]overlay=(W-w)/2:(H-h)/2:format=rgb",
    ].join(";"),
    "-frames:v", "1", "-update", "1", "-pix_fmt", "rgb24",
    "-compression_level", "9", "-y", outputPath,
  ]);
}

try {
  const opaqueBg = Buffer.alloc(count * 4);
  for (let index = 0; index < count; index++) {
    opaqueBg[index * 4] = opaqueBgRgb[0];
    opaqueBg[index * 4 + 1] = opaqueBgRgb[1];
    opaqueBg[index * 4 + 2] = opaqueBgRgb[2];
    opaqueBg[index * 4 + 3] = 255;
  }
  writeFileSync(cutoutPath, cutout);
  writeFileSync(opaqueBgPath, opaqueBg);

  // Transparent "any" PWA icons, favicon, and in-app brand logo.
  renderTransparentIcon(512, 468, join(publicDir, "app-icon-512-v5.png"));
  renderTransparentIcon(192, 176, join(publicDir, "app-icon-192-v5.png"));
  renderTransparentIcon(160, 150, join(assetsDir, "brand-icon.png"));

  // Opaque Android maskable icon: keeps the entire mark bounding box inside the 80% safe circle
  // (radius ~204.8px on 512px) and matches manifest background_color to eliminate splash framing.
  renderOpaqueIcon(512, 304, join(publicDir, "app-icon-512-maskable-v5.png"));

  // Opaque iOS home-screen touch icon matching the same dark theme backdrop.
  renderOpaqueIcon(180, 140, join(publicDir, "apple-touch-icon-v5.png"));
} finally {
  rmSync(workDir, { recursive: true, force: true });
}

console.log(`Generated transparent and ${manifestBgHex} icons from public/icon.png`);
