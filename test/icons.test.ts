// Nerd Font icon shortcodes: lookup, terminal rendering, and the guard that
// keeps them out of files and other tool input.
import { describe, test, before, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { iconize, iconLookup, iconNames, iconsAvailable, iconStyleFromEnv, iconTone, iconTones, styledNames, stripIcons } from "../src/icons/nerd-fonts.mjs";
import { labelIcon, labelIconName, labelWords } from "../src/icons/labels.mjs";
import { installInlineRenderer } from "../src/markdown/inline.mjs";
import { createIconGuard, iconShortcodes, shortcodesAdded, markdownCodeRanges } from "../src/icons/guard.mjs";
import { fontCoverage } from "../src/graphics/terminal-font.mjs";
import { installMarkdownRenderer } from "../src/markdown/install.mjs";
import { KittyImageStore, limitsFromEnv } from "../src/graphics/kitty-images.mjs";
import { renderingSection } from "../src/prompt.mjs";
import { BUNDLED_FONT } from "../src/markdown/diagram-font.mjs";

const CHECK = "\u{F012C}"; // nf-md-check
const RUST = "\ue7a8"; // nf-dev-rust
const lookup = iconLookup();

test("shortcodes resolve to official code points; unknown names stay as written", () => {
  assert.equal(iconNames().get("md-check"), 0xf012c);
  assert.equal(iconize("done :nf-md-check: in :nf-dev-rust:", lookup), `done ${CHECK} in ${RUST}`);
  assert.equal(iconize(":nf-md-sparkles: :nf-md-check", lookup), ":nf-md-sparkles: :nf-md-check");
});

test("icons are available on terminals with a bundled Nerd Font, or with a Nerd Font", () => {
  const none = () => undefined;
  assert.equal(iconsAvailable({ env: { TERM_PROGRAM: "rex" }, family: none }), true);
  assert.equal(iconsAvailable({ env: { TERM_PROGRAM: "ghostty" }, family: none }), true);
  assert.equal(iconsAvailable({ env: { TERM: "xterm-kitty" }, family: none }), true);
  assert.equal(iconsAvailable({ env: { TERM_PROGRAM: "Apple_Terminal" }, family: none }), false);
  assert.equal(iconsAvailable({ env: {}, family: () => "JetBrainsMono Nerd Font" }), true);
  assert.equal(iconsAvailable({ env: {}, family: () => "Maple Mono NF" }), true);
  assert.equal(iconsAvailable({ env: { TERM_PROGRAM: "rex", PI_RICH_MARKDOWN_ICONS: "0" }, family: none }), false);
  assert.equal(iconsAvailable({ env: { PI_RICH_MARKDOWN_ICONS: "1" }, family: none }), true);
});

test("outline style swaps in each set's outlined variant, when one exists", () => {
  const glyph = (name: string) => String.fromCodePoint(iconNames().get(name));
  const outline = iconLookup({ style: "outline" });
  assert.equal(outline("md-check_circle"), glyph("md-check_circle_outline"));
  assert.equal(outline("md-check_circle_outline"), glyph("md-check_circle_outline"));
  assert.equal(outline("fa-heart"), glyph("fa-heart_o"));
  assert.equal(outline("oct-check_circle_fill"), glyph("oct-check_circle"));
  assert.equal(outline("md-language_typescript"), glyph("md-language_typescript"), "no outline variant: as written");
  assert.equal(outline("md-no_such_icon"), undefined, "an unknown name never resolves through a variant");
  const filled = iconLookup({ style: "filled" });
  assert.equal(filled("md-alert_outline"), glyph("md-alert"));
  assert.equal(filled("fa-star_o"), glyph("fa-star"));
  assert.equal(filled("oct-alert"), glyph("oct-alert_fill"));
  assert.equal(iconLookup({ style: "as-written" })("md-alert"), glyph("md-alert"));
  assert.deepEqual(styledNames("cod-check", "outline"), ["cod-check"]);
});

test("the icon style defaults to outline", () => {
  assert.equal(iconStyleFromEnv({}), "outline");
  assert.equal(iconStyleFromEnv({ PI_RICH_MARKDOWN_ICON_STYLE: "Filled" }), "filled");
  assert.equal(iconStyleFromEnv({ PI_RICH_MARKDOWN_ICON_STYLE: "as-written" }), "as-written");
  assert.equal(iconStyleFromEnv({ PI_RICH_MARKDOWN_ICON_STYLE: "bold" }), "outline");
});

test("only icons the terminal's fonts contain resolve", () => {
  const plain = BUNDLED_FONT.fontFiles[0]; // Maple Mono without Nerd Font glyphs
  const covered = fontCoverage(plain);
  assert.ok(covered.has(0x41) && !covered.has(0xf012c));
  assert.equal(iconLookup({ files: [plain] })("md-check"), undefined);
});

// Rendering with pi's real Markdown component.
const pi = join(execFileSync("npm", ["root", "-g"], { encoding: "utf8" }).trim(), "@earendil-works/pi-coding-agent");
const tui = await import(pathToFileURL(join(pi, "node_modules/@earendil-works/pi-tui/dist/index.js")).href);
const themes = await import(pathToFileURL(join(pi, "dist/modes/interactive/theme/theme.js")).href);
let iconsOn = true;
let labelsOn = true;
let faintDim = false;
// pi's system theme draws "dim" as faint text, which ends by turning bold off too.
const faint = new Proxy({}, {
  get: (_target, key) => (key === "fg"
    ? (color: string, text: string) => (color === "dim" ? `\x1b[2m${text}\x1b[22;39m` : themes.theme.fg(color, text))
    : themes.theme[key]),
});
const activeTheme = () => (faintDim ? faint : themes.theme);
const forLabel = (text: string) => (labelsOn ? labelIcon(text, lookup) : undefined);
const styled = (text: string, width = 60) => new tui.Markdown(text, 0, 0, themes.getMarkdownTheme()).render(width);
const render = (text: string, width = 60) => styled(text, width).map((l: string) => tui.stripTerminalSequences(l).trimEnd());

describe("rendering", () => {
  const restore: Array<() => void> = [];
  before(() => {
    themes.initTheme("dark");
    tui.setCapabilities({ images: null, trueColor: true, hyperlinks: false });
    const limits = limitsFromEnv({});
    restore.push(installMarkdownRenderer({ tui, limits, store: new KittyImageStore(limits), getTheme: () => themes.theme, labelIcon: forLabel }));
    restore.push(installInlineRenderer({ tui, getLookup: () => (iconsOn ? lookup : undefined), getTheme: activeTheme, labelIcon: forLabel }));
  });
  after(() => restore.reverse().forEach((r) => r()));

  test("icons render in prose, headings, emphasis, lists and links", () => {
    const out = render("## :nf-md-check: Done\n\n- **:nf-dev-rust: Rust** and *:nf-md-check: ok*\n- [:nf-md-check: docs](https://example.com/:nf-md-check:)").join("\n");
    assert.match(out, new RegExp(`${CHECK} Done`));
    assert.match(out, new RegExp(`${RUST} Rust`));
    assert.match(out, new RegExp(`${CHECK} ok`));
    assert.match(out, new RegExp(`${CHECK} docs`));
    assert.doesNotMatch(out, /:nf-md-check:\s*(Done|ok|docs)/);
  });

  test("code spans, code blocks and escapes keep the literal shortcode", () => {
    const out = render("Use `:nf-md-check:` or \\:nf-md-check: here.\n\n```\n:nf-md-check: in a block\n```").join("\n");
    assert.match(out, /`?:nf-md-check:`? or :nf-md-check: here/);
    assert.match(out, /:nf-md-check: in a block/);
    assert.ok(!out.includes(CHECK));
  });

  test("tables measure the icon, not the shortcode", () => {
    const lines = render("| A | B |\n|---|---|\n| :nf-md-check: | x |\n| no | y |");
    const col = (needle: string) => {
      const line = lines.find((l: string) => l.includes(needle)) ?? "";
      return tui.visibleWidth(line.slice(0, line.indexOf(needle)));
    };
    assert.equal(col("x"), col("y"));
  });

  test("without icon support shortcodes render as written", () => {
    iconsOn = false;
    try {
      assert.match(render("ok :nf-md-check:").join("\n"), /ok :nf-md-check:/);
      assert.deepEqual(render("**Cause:** x"), ["Cause: x"]);
    } finally {
      iconsOn = true;
    }
  });

  test("an icon wraps with the word it marks, and is drawn with a plain space", () => {
    assert.deepEqual(render("aaaa bbbb cccc :nf-md-check: Done dddd", 17), ["aaaa bbbb cccc", `${CHECK} Done dddd`]);
    assert.deepEqual(render("aaaa bbbb cccc Done :nf-md-check:", 20), ["aaaa bbbb cccc", `Done ${CHECK}`]);
    const everywhere = styled("# :nf-md-check: a\n\n- :nf-md-check: b\n\n> :nf-md-check: c\n\n> [!TIP]\n> :nf-md-check: d\n\n| :nf-md-check: e |\n|---|\n| **Fix:** :nf-md-check: f |").join("\n");
    assert.equal((everywhere.match(new RegExp(CHECK, "g")) ?? []).length, 6);
    assert.ok(!everywhere.includes("\u00a0"));
  });

  test("a table column is as wide as an icon with its word", () => {
    // Two columns too many for both to fit: each keeps its longest word, here the icon with "passing".
    const lines = render("| State | Notes |\n|---|---|\n| :nf-md-check: passing | configuration options to reload |", 25);
    assert.ok(lines.some((l: string) => l.startsWith(`${CHECK} passing `)), lines.join("\n"));
  });

  test("status icons take the theme's success, warning and error colours", () => {
    const out = styled("a :nf-md-check_circle_outline: b :nf-oct-alert: c :nf-fa-times_circle_o: d :nf-dev-rust: e").join("\n");
    const fg = (color: string, name: string) => themes.theme.fg(color, lookup(name));
    assert.ok(out.includes(`a ${fg("success", "md-check_circle_outline")} b ${fg("warning", "oct-alert")} c ${fg("error", "fa-times_circle_o")} d ${RUST} e`), JSON.stringify(out));
  });

  test("marks take a colour in prose and leave the style around them alone", () => {
    const fg = (color: string, text: string) => themes.theme.fg(color, text);
    const out = styled("build → test ✓ lint ✗\n\n`a → b` and [x → y](https://example.com)\n\nsrc\n├── a.ts\n└── b.ts\n\n### Build → ship\n\n- deploy → *verify ✓*").join("\n");
    assert.ok(out.includes(`build ${fg("accent", "→")} test ${fg("success", "✓")} lint ${fg("error", "✗")}`), JSON.stringify(out));
    assert.ok(out.includes(`deploy ${fg("accent", "→")} `) && out.includes(`verify ${fg("success", "✓")}`), "nested text is coloured once");
    assert.ok(out.includes("a → b"), "code stays as written");
    assert.ok(out.includes("x → y"), "a link keeps its own colour");
    assert.ok(out.includes(`${fg("dim", "├──")} a.ts`) && out.includes(`${fg("dim", "└──")} b.ts`));
    const heading = themes.theme.fg("mdHeading", themes.theme.bold("\u0000")).split("\u0000")[0];
    assert.ok(out.includes(`${fg("accent", "→")}${heading} ship`), "the heading style resumes after the mark");
  });

  test("bold text stays bold after a mark drawn faint", () => {
    faintDim = true;
    try {
      const out = styled("**tree ├── leaf** after").join("\n");
      assert.ok(out.includes("\x1b[2m├──\x1b[22;39m\x1b[1m leaf"), JSON.stringify(out));
    } finally {
      faintDim = false;
    }
  });

  test("a bold label ending in a colon gets an icon from its word", () => {
    const icon = (word: string) => labelIcon(word, lookup);
    assert.ok(icon("cause") && icon("fix") && icon("next"));
    assert.deepEqual(render("**Cause:** empty rows\n\n- **Fix**: backfill them\n\nMigration stopped. **Next:** a dry run."), [
      `${icon("cause")} Cause: empty rows`, "", `• ${icon("fix")} Fix: backfill them`, "", `Migration stopped. ${icon("next")} Next: a dry run.`,
    ]);
  });

  test("a heading that is one known label gets its icon", () => {
    const out = render("## Next steps\n\ntext\n\n### Plan:\n\ntext");
    assert.equal(out[0], `${labelIcon("next steps", lookup)} Next steps`);
    assert.equal(out[1], "─".repeat(12), "the rule covers the icon");
    assert.ok(out.includes(`${labelIcon("plan", lookup)} Plan:`));
  });

  test("other bold text and headings stay as written", () => {
    const text = "**Fix** the test, see **Cause** above.\n\n**Fixture:** x\n\n**Fix it:** y\n\n## Planning the fix\n\n`**Fix:**`";
    assert.doesNotMatch(render(text).join("\n"), /[\ue000-\uf8ff\u{f0000}-\u{ffffd}]/u);
    assert.deepEqual(render("**:nf-dev-rust: Cause:** own icon"), [`${RUST} Cause: own icon`]);
  });

  test("label icons can be turned off", () => {
    labelsOn = false;
    try {
      assert.deepEqual(render("## Plan\n\n**Cause:** x :nf-md-check:"), ["Plan", "────", "", `Cause: x ${CHECK}`]);
    } finally {
      labelsOn = true;
    }
  });
});

test("status icons are found by name, whatever the set or variant", () => {
  assert.equal(iconTone("md-check_circle_outline"), "success");
  assert.equal(iconTone("fa-check_circle_o"), "success");
  assert.equal(iconTone("oct-x_circle_fill"), "error");
  assert.equal(iconTone("cod-warning"), "warning");
  assert.equal(iconTone("md-checkbook"), undefined);
  assert.equal(iconTone("dev-rust"), undefined);
  const stems = new Set([...iconNames().keys()].map((name) => name.slice(name.indexOf("-") + 1)));
  for (const stem of iconTones().keys()) assert.ok(stems.has(stem), `${stem} is not an icon in any set`);
});

test("labels are known words on their own, and every label icon exists", () => {
  assert.equal(labelIconName("Cause:"), "md-flash");
  assert.equal(labelIconName("  next   STEPS : "), "md-arrow_right_circle");
  assert.equal(labelIconName("Causes"), undefined);
  assert.equal(labelIconName("The cause"), undefined);
  assert.ok(labelWords().size > 40);
  for (const [word, name] of labelWords()) assert.ok(iconNames().has(name), `${word}: nf-${name} is not an icon`);
});

// The guard.
test("quoted mentions and Markdown code are literal, not icons", () => {
  assert.deepEqual(iconShortcodes("a :nf-md-check: b `:nf-dev-rust:` ':nf-oct-x:' \":nf-oct-x:\""), ["md-check"]);
  const md = "Write `:nf-md-check:` like:\n\n```\n- :nf-md-check: done\n```\n\n- :nf-dev-rust: real";
  assert.deepEqual(iconShortcodes(md, { markdown: true }), ["dev-rust"]);
});

test("writing or editing in new shortcodes is caught; keeping existing ones is not", () => {
  const readFile = (path: string) => (path === "old.md" ? "- :nf-md-check: done\n" : undefined);
  assert.deepEqual(shortcodesAdded("write", { path: "README.md", content: "# :nf-md-rocket: App" }, { readFile }), ["md-rocket"]);
  assert.deepEqual(shortcodesAdded("write", { path: "old.md", content: "- :nf-md-check: done\n- more\n" }, { readFile }), []);
  assert.deepEqual(shortcodesAdded("edit", { path: "a.ts", edits: [{ oldText: "x", newText: "log(':nf-md-check: ok')" }] }), ["md-check"]);
  assert.deepEqual(shortcodesAdded("edit", { path: "old.md", edits: [{ oldText: "- :nf-md-check: done", newText: "- :nf-md-check: done!" }] }), []);
  assert.deepEqual(shortcodesAdded("edit", { path: "a.md", edits: JSON.stringify([{ oldText: "a", newText: ":nf-dev-rust: b" }]) }), ["dev-rust"]);
});

test("commands and other tools are checked; searches are not", () => {
  assert.deepEqual(shortcodesAdded("bash", { command: "git commit -m \":nf-md-check: Fix\"" }), ["md-check"]);
  assert.deepEqual(shortcodesAdded("bash", { command: "rg ':nf-md-check:' src" }), []);
  assert.deepEqual(shortcodesAdded("grep", { pattern: ":nf-md-check: done" }), []);
  assert.deepEqual(shortcodesAdded("wiki_insights", { insights: [{ text: ":nf-md-check: shipped" }] }), ["md-check"]);
});

test("the guard blocks once with a reason, then lets an identical retry through", () => {
  const dir = mkdtempSync(join(tmpdir(), "icons-"));
  writeFileSync(join(dir, "kept.md"), "- :nf-md-check: done\n");
  const guard = createIconGuard();
  const ctx = { cwd: dir };
  const call = { toolName: "write", input: { path: "notes.md", content: ":nf-md-check: hi" } };
  const blocked = guard(call, ctx);
  assert.equal(blocked?.block, true);
  assert.match(blocked.reason, /:nf-md-check:.*only render in this chat/);
  assert.equal(guard({ ...call, input: { ...call.input } }, ctx), undefined);
  assert.equal(guard(call, ctx)?.block, true, "confirmation is used up");
  assert.equal(guard({ toolName: "write", input: { path: "kept.md", content: "- :nf-md-check: done\n- x\n" } }, ctx), undefined);
});

test("the prompt mentions icons only when the terminal can draw them", () => {
  assert.doesNotMatch(renderingSection({ images: true }), /nf-/);
  const text = renderingSection({ images: true, icons: true });
  assert.match(text, /:nf-md-check_circle:/);
  assert.match(text, /never in files/);
  assert.ok(text.length < 900, `short: ${text.length} chars`);
});

describe("copying", () => {
  const lookup = (name: string) => (name === "md-check" || name === "md-alert" ? "\u{F012C}" : undefined);
  test("drawn icons leave copied Markdown, with their spacing", () => {
    assert.equal(stripIcons(":nf-md-check: passing, :nf-md-alert: flaky", lookup), "passing, flaky");
    assert.equal(stripIcons("Done :nf-md-check:", lookup), "Done");
    assert.equal(stripIcons("a :nf-md-check: b", lookup), "a b");
    assert.equal(stripIcons("| :nf-md-check: ok |", lookup), "| ok |");
  });
  test("unknown names and code stay as written", () => {
    assert.equal(stripIcons("say :nf-md-nope: here", lookup), "say :nf-md-nope: here");
    const text = "Use `:nf-md-check:` like :nf-md-check: this";
    assert.equal(stripIcons(text, lookup, markdownCodeRanges(text)), "Use `:nf-md-check:` like this");
  });
});
