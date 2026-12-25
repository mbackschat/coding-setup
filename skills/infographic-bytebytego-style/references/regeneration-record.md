# Local regeneration record

For a series or evolving architecture, maintain `INFOGRAPHICS.md` in the project/output root unless the user declines it. Honor a named destination. For a one-off image the record is optional unless requested. This is a local source document, not a hosted review or artifact.

Use one paragraph per physical line, ordinary Markdown links to sources and outputs, and one item per bullet or table row. Read an existing record before editing and retain unrelated material.

## Three ownership layers

### Stable communication and design

Record the audience, the unique question and takeaway of each poster, chosen layout/orientation, focal mechanism, context-only repeated entities, canonical colors/icons/labels and durable exclusions. Use a compact table linking each accepted output and its source. Record explicit user constraints such as filenames, brand or exact dimensions.

### Dated factual input

Record the as-of date, source links and section/page locators. Maintain a compact claim map with evidence status and material scope:

| Claim or group | Source and locator | Source/as-of date | Evidence status | Scope or qualifier |
|---|---|---|---|---|
| The factual statement used in the image | A linked document and its relevant section | The applicable dates | A status from the [content-map contract](../SKILL.md#1-establish-the-content-map) | Product, edition, deployment, illustrative context or other material limit |

Distinguish supplied research from independently checked sources. Do not silently refresh dated claims during regeneration. Identify illustrative, future, proposed and unverified content so later generators cannot promote it to fact.

### Generation and acceptance history

For every output, record its local link, dimensions, date, bytes and hash, the text and relationship checks, material corrections, accepted deviations and remaining limits.

| Format | Additional evidence to retain |
|---|---|
| Generated PNG | Complete creation prompt, finalized copy, material correction prompts and reference images. Identify generation versus editing. Record the tool, model and seed only when exposed. |
| AVIF | Accepted source PNG, export profile, exact helper invocation and measured DSSIM. |
| SVG | Link the approved copy, data source, editable drawing or local generator, font source and license. Note the refresh and check commands, any derived quantities, browser versions, widths, direct and embedded results, and how warnings were resolved. Keep checks reproducible without a path into another project or a specific home directory. |

When overwriting outputs, update the current-file links, hashes and measurements. Preserve useful earlier prompt/history entries without presenting obsolete measurements as current. If the user requests a comparison, record concrete differences under the same acceptance gates.

## Reproduction contract

For a generated raster, retain the accepted PNG for pixel fidelity. Explain that repeating a prompt can change the pixels.

Describe how to refresh from the recorded prompts and references or the [SVG source](svg.md), then repeat the [acceptance checks](quality-checks.md). For AVIF, record the chosen [export profile](../SKILL.md#5-export-the-avif-sibling). Use `--force` only for deliberate replacement.

Update the narrowest layer that owns a change: a corrected factual date does not require rewriting the communication goal, and an export change does not change the image's evidence status.
