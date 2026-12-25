import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { checkLayout, checkText, parseCopy } from "./check-svg.mjs";

const frame = [0, 0, 400, 200];
const row = { text: "A • B", box: [35, 18, 90, 43], ink: [36, 20, 89, 39], within: [30, 12, 95, 48] };
const second = { text: "2.5×", box: [35, 41, 90, 66], ink: [36, 45, 89, 63] };

test("only explicit, nonempty copy and container selectors are accepted", () => {
  assert.deepEqual(parseCopy(["A", { text: "B", within: "#b" }]), [{ text: "A" }, { text: "B", within: "#b" }]);
  for (const invalid of [[], [""], [null], ["  "], [{ text: "A", withn: "#a" }], [{ text: "B", within: "" }]]) {
    assert.throws(() => parseCopy(invalid));
  }
});

test("keep repeated labels, punctuation, ordering and non-BMP characters intact", () => {
  const values = ["Base", "Base", "1.0× – 3.2×", "A → B ≠ C", "𐐀"];
  const ranges = "20-7e d7 2013 2192 2260 10400";
  const expected = parseCopy(values);
  checkText(expected, values, ranges);
  for (const bad of [values.slice(1), [...values, "Base"], values.toReversed(), values.with(2, "1.0x – 3.2×"),
    values.with(3, "A â†’ B ≠ C")]) {
    assert.throws(() => checkText(expected, bad, ranges), /copy/i);
  }
  assert.throws(() => checkText(expected, values, ranges.replace("2192", "")), /U\+2192/);
  assert.throws(() => checkText(expected, values, ranges.replace("10400", "")), /U\+10400/);
});

test("a label can fit the canvas but overflow its own card on either side", () => {
  assert.deepEqual(checkLayout([row], frame), []);
  for (const box of [[28,18,90,43], [35,18,96,43]]) {
    assert.throws(() => checkLayout([{ ...row, box }], frame), /container.*A • B/);
  }
  assert.throws(() => checkLayout([{ ...second, box: [35,41,401,66] }], frame), /canvas/);
});

test("distinguish adjacent lines, overlapping font boxes and overprinted text", () => {
  const adjacent = { ...second, box: [35, 43, 90, 66] };
  assert.deepEqual(checkLayout([row, adjacent], frame), []);
  assert.equal(checkLayout([row, second], frame).length, 1);
  assert.throws(() => checkLayout([row, { ...second, box: [35,30,90,55], ink: [36,34,89,52] }], frame), /overlap.*A • B.*2.5×/);
});

const fontPath = process.env.SVG_TEST_FONT;
test("measure the delivered SVG in Chromium", { skip: !fontPath && "set SVG_TEST_FONT to a licensed WOFF2 with basic Latin" }, async t => {
  const dir = mkdtempSync(join(tmpdir(), "check-svg-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "poster.svg");
  const copy = join(dir, "copy.json");
  const checker = fileURLToPath(new URL("check-svg.mjs", import.meta.url));
  const font = readFileSync(fontPath).toString("base64");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="240" viewBox="0 0 420 240">
    <desc>Label centered</desc>
    <style>@font-face{font-family:Test;src:url("data:font/woff2;base64,${font}") format("woff2")}
      text{font:20px Test,sans-serif}</style>
    <rect id="card" x="120" y="20" width="180" height="200" fill="white"/>
    <g id="row"><text x="210" y="150" text-anchor="middle">Label</text></g>
  </svg>`;
  writeFileSync(copy, JSON.stringify([{ text: "Label", within: "#card" }]));
  const cases = [
    ["ordinary prose", "Label centered", "A local() call centered", null],
    ["font override", "src:url", 'src:local("Test"),url', /embedded WOFF2/],
    ["final viewport", "</style>", "@media(max-width:500px){text{font-size:100px}}</style>", /container/],
    ["reused group", "</svg>", '<use href="#row" x="110"/></svg>', /reused text/i],
    ["invisible group", '<g id="row"', '<g opacity="0"', /hidden/],
    ["invisible fill", "<text ", '<text fill-opacity="0" ', /hidden/],
    ["changed case", "text{font:", "text{text-transform:uppercase;font:", /transformed/i],
  ];
  for (const [name, before, after, failure] of cases) {
    await t.test(name, () => {
      writeFileSync(file, svg.replace(before, after));
      const { status, stderr, stdout } = spawnSync(process.execPath, [checker, file, copy, "chromium"],
        { encoding: "utf8", timeout: 35000 });
      assert.equal(status, failure ? 1 : 0, stderr + stdout);
      assert.match(failure ? stderr : stdout, failure ?? /1 label.*0 to review/);
    });
  }
});
