import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export function parseCopy(values) {
  if (!Array.isArray(values) || !values.length) throw Error("Expected an ordered, nonempty copy array");
  return values.map((entry, i) => {
    if (typeof entry === "string") entry = { text: entry };
    if (typeof entry?.text !== "string" || !entry.text.trim()
        || Object.keys(entry).some(k => k !== "text" && k !== "within")
        || ("within" in entry && (typeof entry.within !== "string" || !entry.within.trim()))) {
      throw Error(`Invalid copy entry ${i + 1}`);
    }
    return entry;
  });
}

// A loaded face can still fall back for individual symbols. Read the actual
// embedded character map, independently of the generator's advance table.
function charset(font) {
  const dir = mkdtempSync(join(tmpdir(), "svg-font-"));
  try {
    const file = join(dir, "face.woff2");
    writeFileSync(file, Buffer.from(font, "base64"));
    return execFileSync("fc-query", ["--format", "%{charset}\\n", file], { encoding: "utf8", timeout: 10000 });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export function checkText(expected, actual, chars) {
  if (actual.length !== expected.length) throw Error(`Copy count: expected ${expected.length}, got ${actual.length}`);
  for (const [i, label] of actual.entries()) {
    if (label !== expected[i].text) throw Error(`Copy ${i + 1}: expected “${expected[i].text}”, got “${label}”`);
  }
  const ranges = chars.trim().split(/\s+/).map(item => item.split("-").map(n => parseInt(n, 16)));
  for (const char of new Set(actual.join(""))) {
    const cp = char.codePointAt(0);
    if (!ranges.some(([low, high = low]) => low <= cp && cp <= high)) {
      throw Error(`Missing glyph “${char}” U+${cp.toString(16).toUpperCase().padStart(4, "0")}`);
    }
  }
}

const fits = ([l, t, r, b], [x, y, right, bottom]) => x <= l && y <= t && right >= r && bottom >= b;
const intersects = ([l, t, r, b], [x, y, right, bottom]) => l < right && r > x && t < bottom && b > y;

export function checkLayout(rows, canvas) {
  const review = [];
  for (const [i, row] of rows.entries()) {
    const { text, box, ink, within } = row;
    if (!fits(box, canvas)) throw Error(`Outside canvas: “${text}”`);
    if (within && !fits(box, within)) throw Error(`Outside container: “${text}”`);
    for (const other of rows.slice(i + 1)) {
      if (!intersects(box, other.box)) continue;
      const pair = `“${text}” / “${other.text}”`;
      if (intersects(ink, other.ink)) throw Error(`Estimated ink boxes overlap: ${pair}`);
      review.push(`Inspect line boxes: ${pair}`);
    }
  }
  return review;
}

// Runs in the browser in a standalone SVG document. Measure in CSS pixels
// after group translations and viewBox scaling, including text-anchor shifts.
function measure({ copy, legacy }) {
  const root = document.documentElement;
  if (root.localName !== "svg" || document.querySelector("parsererror")) throw Error("Invalid SVG document");
  if (document.querySelector("script, image, foreignObject, textPath, tspan, [textLength], [lengthAdjust]")) {
    throw Error("Expected native, unstretched, one-line text and vector elements");
  }
  for (const use of document.querySelectorAll("use")) {
    const href = use.href.baseVal;
    const target = href.startsWith("#") && document.getElementById(href.slice(1));
    if (!target) throw Error("Expected a local symbol");
    if (target.localName === "text" || target.querySelector("text")) throw Error("Reused text is outside this check's profile");
  }
  const labels = doc => [...doc.querySelectorAll("text, title, desc")].map(e => e.textContent);
  const old = new DOMParser().parseFromString(legacy, "image/svg+xml");
  if (JSON.stringify(labels(document)) !== JSON.stringify(labels(old))) {
    throw Error("Legacy decoding changes labels. Encode non-ASCII symbols as numeric XML references.");
  }

  // A page promise can hang in script-disabled Firefox. Force layout after
  // the load event, then inspect the loaded face synchronously.
  root.getBBox();
  const rules = [...document.styleSheets].flatMap(sheet => [...sheet.cssRules])
    .filter(rule => rule.type === CSSRule.FONT_FACE_RULE);
  const source = rules.length === 1 && rules[0].style.getPropertyValue("src");
  const embedded = source && source.match(/^url\(\s*["']?data:font\/woff2;base64,([A-Za-z0-9+/=]+)["']?\s*\)(?:\s+format\(["']?woff2["']?\))?$/i);
  if (!embedded) throw Error("Expected one embedded WOFF2 without local font overrides");
  const [face] = document.fonts;
  if (document.fonts.size !== 1 || face.status !== "loaded") throw Error("Expected one loaded embedded font");
  const family = name => name.trim().replace(/^["']|["']$/g, "");
  const rect = element => {
    const { left, top, right, bottom } = element.getBoundingClientRect();
    return [left, top, right, bottom];
  };
  const ctx = document.createElementNS("http://www.w3.org/1999/xhtml", "canvas").getContext("2d");
  const rows = [...document.querySelectorAll("text")].map((e, i) => {
    const text = e.textContent;
    const style = getComputedStyle(e);
    if (style.textTransform !== "none") throw Error(`Transformed label: “${text}”`);
    for (let node = e; node; node = node.parentElement) {
      if (Number(getComputedStyle(node).opacity) === 0) throw Error(`Empty or hidden label: “${text}”`);
    }
    const box = rect(e);
    if (!e.getNumberOfChars() || box[2] <= box[0] || box[3] <= box[1] || style.visibility !== "visible"
        || Number(style.fillOpacity) === 0 || style.fill === "none") throw Error(`Empty or hidden label: “${text}”`);
    if (family(style.fontFamily.split(",")[0]) !== family(face.family)) throw Error(`Wrong font: “${text}”`);
    const m = e.getScreenCTM();
    if (m.b || m.c || m.a <= 0 || Math.abs(m.a - m.d) > 0.0001) throw Error(`Rotated or stretched label: “${text}”`);
    const positions = Array.from({ length: e.getNumberOfChars() }, (_, j) => {
      const p = e.getStartPositionOfChar(j).matrixTransform(m);
      return [p.x, p.y];
    });
    const [x, y] = positions[0];
    ctx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    ctx.fontKerning = style.fontKerning;
    const ink = ctx.measureText(text);
    const bounds = [x - m.a * ink.actualBoundingBoxLeft, y - m.d * ink.actualBoundingBoxAscent,
      x + m.a * ink.actualBoundingBoxRight, y + m.d * ink.actualBoundingBoxDescent];
    const selector = copy[i]?.within;
    const boxes = selector ? document.querySelectorAll(selector) : [];
    if (selector && (boxes.length !== 1 || boxes[0].localName !== "rect")) {
      throw Error(`Expected one rectangle for “${text}” using ${selector}`);
    }
    return { text, box, ink: bounds, positions, within: selector ? rect(boxes[0]) : null };
  });
  return { rows, canvas: rect(root), font: embedded[1] };
}

// Fontconfig sees every glyph in the file. The browser can still substitute a
// system face for a glyph excluded by CSS, e.g. through unicode-range.
function fallbackVariants() {
  const family = getComputedStyle(document.querySelector("text")).fontFamily.split(",")[0];
  return ["serif", "monospace"].map(fallback => {
    const clone = document.documentElement.cloneNode(true);
    for (const text of clone.querySelectorAll("text")) {
      text.style.setProperty("font-family", `${family}, ${fallback}`, "important");
    }
    return new XMLSerializer().serializeToString(clone);
  });
}

async function checkBrowser(engine, svg, copy) {
  const browser = await engine.launch({ headless: true, timeout: 15000 });
  // Page evaluation can wait indefinitely on a font promise. Closing the
  // browser cancels the pending work as well as bounding the caller's wait.
  let expired = false;
  const timer = setTimeout(() => {
    expired = true;
    browser.close().catch(() => {});
  }, 20000);
  try {
    const context = await browser.newContext({ offline: true, javaScriptEnabled: false });
    context.setDefaultTimeout(10000);
    const page = await context.newPage();
    const uri = bytes => "data:image/svg+xml;base64," + Buffer.from(bytes).toString("base64");
    await page.goto(uri(svg));
    // Media queries can change text size when the viewport first fits the poster.
    const [width, height] = await page.evaluate(() => ["width", "height"].map(name =>
      Number(document.documentElement.getAttribute(name)?.trim().replace(/px$/, ""))));
    if (![width, height].every(n => Number.isInteger(n) && n > 0) || width * height > 25000000) {
      throw Error("Use a bounded, integer-sized viewport for the screenshot comparison");
    }
    await page.setViewportSize({ width, height });
    const legacy = new TextDecoder("windows-1252").decode(svg);
    const { rows, canvas, font } = await page.evaluate(measure, { copy, legacy });
    if (canvas[0] || canvas[1] || canvas[2] !== width || canvas[3] !== height) throw Error("Expected fixed SVG dimensions");
    checkText(copy, rows.map(row => row.text), charset(font));
    const review = checkLayout(rows, canvas);
    const direct = await page.screenshot();
    const embed = await context.newPage();
    await embed.setViewportSize({ width, height });
    async function preview(source) {
      const html = `<!doctype html><body style="margin:0"><img style="display:block" src="${uri(source)}">`;
      await embed.goto("data:text/html;base64," + Buffer.from(html).toString("base64"));
      if (!await embed.evaluate(() => document.images[0]?.naturalWidth)) throw Error("Embedded image failed to load");
      return embed.screenshot();
    }
    const original = await preview(svg);
    if (!direct.equals(original)) review.push("Inspect direct and embedded previews for rendering differences");
    for (const variant of await page.evaluate(fallbackVariants)) {
      if (!original.equals(await preview(variant))) throw Error("Changing the font fallback changed the embedded preview");
    }
    console.log(`${engine.name()} ${browser.version()} | ${width}×${height} | ${rows.length} label${rows.length === 1 ? "" : "s"} | ${review.length} to review`);
    for (const note of review) console.log(`  ${note}`);
    return rows.flatMap(row => row.positions);
  } catch (error) {
    if (expired) throw Error("Browser check exceeded 20 seconds");
    throw error;
  } finally {
    clearTimeout(timer);
    await browser.close();
  }
}

function playwright() {
  const local = createRequire(resolve("package.json"));
  for (const name of ["playwright", "playwright-core"]) {
    try { return local(name); } catch (error) {
      if (error.code !== "MODULE_NOT_FOUND") throw error;
    }
  }
  throw Error("Run from a directory with Playwright or playwright-core and installed browsers");
}

async function main([image, manifest, ...engines]) {
  const supported = ["chromium", "firefox", "webkit"];
  if (!image || !manifest || engines.some(name => !supported.includes(name))) {
    throw Error("Usage: node check-svg.mjs poster.svg copy.json [chromium firefox webkit]");
  }
  const svg = readFileSync(image);
  const copy = parseCopy(JSON.parse(readFileSync(manifest, "utf8")));
  const pw = playwright();
  const results = [];
  for (const name of engines.length ? new Set(engines) : supported) {
    try {
      results.push(await checkBrowser(pw[name], svg, copy));
    } catch (error) {
      console.error(`${name}: ${error.message.split("\n")[0].slice(0, 360)}`);
      process.exitCode = 1;
    }
  }
  if (results.length > 1) {
    if (results.some(r => r.length !== results[0].length)) throw Error("Character counts differ across browsers");
    let maximum = 0;
    for (let i = 0; i < results[0].length; i++) {
      for (const axis of [0, 1]) {
        const pos = results.map(r => r[i][axis]);
        maximum = Math.max(maximum, Math.max(...pos) - Math.min(...pos));
      }
    }
    console.log(`Largest character position difference: ${maximum.toFixed(3)} CSS px`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  main(process.argv.slice(2)).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
