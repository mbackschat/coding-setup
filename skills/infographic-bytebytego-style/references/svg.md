# Standalone SVG infographics

Use the [shared content map and visual grammar](../SKILL.md#1-establish-the-content-map). Preserve the reader’s question, hierarchy, exact copy and relationships when adapting an existing brief. Redraw the diagram as native vectors. Keep the approved raster and existing publication links unchanged unless replacement is requested.

## Choose a source

| Change pattern | Appropriate source and check |
|---|---|
| A one-off editable graphic | Author a standalone SVG with meaningful group IDs. Keep the approved copy in the brief. |
| Changing measurements | Read named fields from the authoritative report. Validate units, scope, baseline and comparison direction. Derive bars, ratios and callouts together. Change a value in scratch and verify that every affected mark moves. |
| A workflow with exact labels | Read the approved copy by role or region. Bind repeated labels to their own groups. Check each region and every directed connection. Moving a label to another lane must be detectable even when the words stay in order. |

For example, a 20 ms candidate against a 50 ms baseline takes 40% of its bar length on a common zero-based scale. A speedup label reads `2.5×`. Changing only the candidate to 25 ms should produce a half-length bar and `2×`. A changed unit or a reversed comparison needs a decision about the wording before rendering.

For a repeatable graphic, keep the generator, inputs and required assets local to the project. Follow its language and dependency conventions. Provide an explicit refresh and a read-only freshness check. Render a complete candidate before replacing an accepted file. Reject ambiguous input, missing glyphs and overflow without damaging the last good version. Keep refreshes deterministic and free of timestamps unrelated to the data. A change to the meaning of a metric or the topology needs a fresh review.

## Draw for the browser

- Set intrinsic dimensions and a matching `viewBox`. Use an opaque canvas unless transparency is requested. Add a useful `<title>` and `<desc>`. Group related parts, reuse local symbols and route edges around labels.
- Keep visible words selectable as `<text>`. Use an embeddable licensed font, include the required license and embed a WOFF2 subset as a data URL. Keep ordinary punctuation, digits and likely future units in the subset. Verify the actual character map at each used face. Loading a font alone cannot establish glyph coverage.
- Escape XML once. For previews that can decode bytes before parsing, write non-ASCII symbols as numeric character references, e.g. `A &#8226; B` and `2&#215;`. Match the decoded text to independent copy, including signs, arrows, decimal separators and qualifiers.
- Measure at the actual weight and size, reserving padding, icons and adjacent columns. If summing glyph advances, disable automatic kerning and ligatures in both measurement and CSS. Use a shaping engine where the script requires it. Give wide labels more room or break a line deliberately. Keep native glyph proportions and avoid `textLength`, horizontal scaling and local font overrides.
- Keep the file independent of external styles, fonts, images, JavaScript and network requests. Inspect the result as an image as well as a document. Host sanitization can remove embedded styles.

## Verify the drawing

Use the [acceptance checklist](quality-checks.md) on the final bytes. Check text from the rendered SVG against the approved copy, then inspect meaning visually. A label in the right sequence can still belong to the wrong node. Test a deliberately too-wide label, an unsupported symbol and a stale source on scratch copies when establishing a generator.

### Reusable browser check

Use [check-svg.mjs](../scripts/check-svg.mjs) for fixed-size posters. Give the root integer pixel dimensions, declare one embedded WOFF2 face in a top-level `@font-face` rule and use one horizontal `<text>` element per line. A variable font works. Write the intended capitalization directly. Reserve `<use>` for symbols without text.

Run from a directory where Node.js can resolve Playwright or `playwright-core`, with the selected browsers and Fontconfig’s `fc-query` installed. Substitute the actual skill directory below. The helper uses offline browser contexts and writes no project files. The delivered SVG needs none of these tools.

```sh
node /path/to/infographic-bytebytego-style/scripts/check-svg.mjs poster.svg copy.json chromium firefox webkit
```

Supply `copy.json` as a UTF-8 JSON array in `<text>` document order. Derive it from the approved brief or data, independently of the generated SVG. Preserve repetitions. For a fitted label, give a CSS selector matching exactly one enclosing `<rect>`. Use that option for narrow cards, callouts and changing quantities.

```json
["Validation time", {"text": "2.5× faster", "within": "#speed-card"}, "Measured on one workload"]
```

Omitting the engine names requests all three. Name a subset to test available engines and report omitted ones. A nonzero exit means a failed check or missing prerequisite. The helper compares copy, tests legacy decoding, reads the embedded font’s character map and switches the fallback family in two temporary image previews. A visible change indicates an unexpected dependence on system fonts.

The helper measures the canvas, named rectangles and estimated ink overlap at the declared viewport. It checks common hidden styles. It cannot infer unmarked containers, detect every obscured label or verify a connector’s meaning. Inspect flagged pairs of lines and differences between standalone and embedded renders even on a zero exit. Font line boxes can touch where the letters are visibly separate.

Run the engines together to compare character positions. Investigate visible shifts and clipping, allowing for subpixel rounding.

For other layouts, multiple faces, complex scripts or unavailable tools, use equivalent project checks. After fonts load, inspect glyph coverage and measure rendered label bounds against their intended containers. Compare character positions across engines at the same CSS size. Switching a fallback family to monospace should leave a fully covered poster visually unchanged. Never silently skip a required check or install dependencies without permission.

### Visual review

Inspect full size, the intended delivery width and a narrow preview. Check icons, line breaks, margins, arrowheads, clipping, reading order and the actual host when relevant. Recheck labels at each layout breakpoint if the design adapts to viewport size. Compare direct and embedded views in Chromium, Firefox and WebKit where available. Distinguish testing Safari itself from testing another WebKit host. Record unavailable checks and any need to open the full-size drawing for fine detail. Follow the [regeneration record](regeneration-record.md) when applicable.
