// Nerd Font icons written as :nf-<set>-<name>: shortcodes.
//
// Models cannot reliably recall private-use code points, but they know the
// official cheat-sheet names (nf-md-check_circle, nf-dev-rust…). Messages keep
// the shortcode; only the terminal display swaps it for the glyph, so the
// session, the model's context and other terminals see readable text.

import { readFileSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { findFontFiles, fontCoverage, terminalFontFamily } from "../graphics/terminal-font.mjs";

/** `:nf-md-check_circle:` → name "md-check_circle". */
export const SHORTCODE = /:nf-([a-z]+-[a-z0-9_]+):/g;

/** Terminals that ship Symbols Nerd Font as a built-in fallback. */
const BUNDLED = new Set(["rex", "ghostty", "wezterm"]);

let names;

/** Icon name (without "nf-") → code point, from the official glyph list. */
export function iconNames() {
  if (!names) {
    const { icons } = JSON.parse(readFileSync(new URL("./nerd-font-names.json", import.meta.url), "utf8"));
    names = new Map(Object.entries(icons).map(([name, hex]) => [name, Number.parseInt(hex, 16)]));
  }
  return names;
}

/**
 * Whether this terminal can draw Nerd Font icons. PI_RICH_MARKDOWN_ICONS=1/0
 * decides; otherwise yes for terminals with a built-in Nerd Font fallback or
 * a terminal font that is a Nerd Font.
 */
export function iconsAvailable({ env = process.env, family = () => terminalFontFamily({ env }) } = {}) {
  const forced = env.PI_RICH_MARKDOWN_ICONS?.trim().toLowerCase();
  if (forced) return !["0", "off", "false", "no"].includes(forced);
  if (BUNDLED.has(env.TERM_PROGRAM?.toLowerCase()) || env.TERM === "xterm-kitty" || env.KITTY_WINDOW_ID) return true;
  return /nerd|\bNF\b/i.test(family() ?? "");
}

/**
 * Font files whose glyphs the terminal can draw icons from: the terminal
 * font and Rex's bundled fallback. Empty when unknown (other terminals keep
 * their fonts out of reach).
 */
export function iconFontFiles({ env = process.env, apps = ["/Applications", join(homedir(), "Applications")] } = {}) {
  const family = terminalFontFamily({ env });
  // Every weight of a family carries the same icons; one file is enough.
  const faces = family ? findFontFiles(family) : [];
  const files = faces.length ? [faces.find((f) => /regular/i.test(f)) ?? faces[0]] : [];
  if (env.TERM_PROGRAM?.toLowerCase() === "rex") files.push(...rexSymbolFonts(apps));
  return files;
}

function rexSymbolFonts(apps) {
  const list = (dir) => {
    try {
      return readdirSync(dir);
    } catch {
      return [];
    }
  };
  return apps.flatMap((dir) => list(dir).filter((app) => /^Rex\b.*\.app$/.test(app)).flatMap((app) => {
    const resources = join(dir, app, "Contents/Resources");
    return list(resources).filter((b) => b.endsWith(".bundle")).flatMap((bundle) => {
      const inner = join(resources, bundle, "Contents/Resources");
      return list(inner).filter((f) => /^SymbolsNerdFont.*\.(ttf|otf)$/i.test(f)).map((f) => join(inner, f));
    });
  }));
}

export const ICON_STYLES = ["outline", "filled", "as-written"];

/** PI_RICH_MARKDOWN_ICON_STYLE: outline (default), filled or as-written. */
export function iconStyleFromEnv(env = process.env) {
  const style = env.PI_RICH_MARKDOWN_ICON_STYLE?.trim().toLowerCase();
  return ICON_STYLES.includes(style) ? style : "outline";
}

/**
 * The names to try for `name` in `style`, best first. Each icon set marks
 * its variants differently: Material Design adds `_outline` to the filled
 * base name, Font Awesome adds `_o`, Octicons are outlined by default and
 * add `_fill`.
 */
export function styledNames(name, style) {
  if (style === "outline") {
    if (name.startsWith("md-") && !name.endsWith("_outline")) return [`${name}_outline`, name];
    if ((name.startsWith("fa-") || name.startsWith("fae-")) && !name.endsWith("_o")) return [`${name}_o`, name];
    if (name.startsWith("oct-") && name.endsWith("_fill")) return [name.slice(0, -5), name];
  } else if (style === "filled") {
    if (name.startsWith("md-") && name.endsWith("_outline")) return [name.slice(0, -8), name];
    if ((name.startsWith("fa-") || name.startsWith("fae-")) && name.endsWith("_o")) return [name.slice(0, -2), name];
    if (name.startsWith("oct-") && !name.endsWith("_fill")) return [`${name}_fill`, name];
  }
  return [name];
}

/**
 * `(name) => glyph | undefined`. With font files, only icons those fonts
 * contain resolve: an icon newer than the font stays readable text instead
 * of an empty box. `style` swaps in the outlined or filled variant of an
 * icon when the set has one the fonts can draw.
 */
export function iconLookup({ files = [], style = "as-written" } = {}) {
  const covered = new Set();
  for (const file of files) for (const cp of fontCoverage(file)) covered.add(cp);
  const all = iconNames();
  const drawable = (name) => {
    const cp = all.get(name);
    return cp !== undefined && (covered.size === 0 || covered.has(cp)) ? cp : undefined;
  };
  return (name) => {
    if (!all.has(name)) return undefined;
    for (const candidate of styledNames(name, style)) {
      const cp = drawable(candidate);
      if (cp !== undefined) return String.fromCodePoint(cp);
    }
    return undefined;
  };
}

/**
 * Markdown without the shortcodes `lookup` draws as icons, for text that
 * leaves the terminal (a copied selection). Code and unknown names stay.
 */
export function stripIcons(text, lookup, codeRanges = []) {
  if (!text.includes(":nf-")) return text;
  const inCode = (i) => codeRanges.some(([s, e]) => i >= s && i < e);
  return text.replace(/( ?):nf-([a-z]+-[a-z0-9_]+):( ?)/g, (match, before, name, after, at) => {
    if (inCode(at + before.length) || !lookup(name)) return match;
    return before && after ? " " : "";
  });
}

const SPACED_SHORTCODE = new RegExp(`( ?)${SHORTCODE.source}( ?)`, "g");

/**
 * Replace every known shortcode in plain text; unknown names stay as written.
 * `paint(glyph, name)` styles the drawn icon. `glue` replaces the space that
 * joins an icon to the word it marks: the next word, or the previous one
 * when the icon ends the phrase.
 */
export function iconize(text, lookup, { paint = (glyph) => glyph, glue = "" } = {}) {
  if (!text.includes(":nf-")) return text;
  return text.replace(SPACED_SHORTCODE, (match, before, name, after) => {
    const glyph = lookup(name);
    if (!glyph) return match;
    const icon = paint(glyph, name);
    if (!glue) return before + icon + after;
    return after ? before + icon + glue : (before && glue) + icon;
  });
}

/** Status icons by theme colour, named without their set or variant (md-check_circle_outline is "check_circle"). */
const TONES = {
  success: [
    "check", "check_all", "check_bold", "check_circle", "check_decagram", "check_square", "checkbox_marked",
    "checkbox_marked_circle", "circle_check", "square_check", "pass", "pass_filled", "verified", "shield_check",
    "thumb_up", "thumbsup",
  ],
  error: [
    "close", "close_box", "close_circle", "close_octagon", "close_thick", "x", "x_circle", "xmark", "circle_xmark",
    "times", "times_circle", "error", "cancel", "ban", "blocked", "no_entry", "alert_octagon", "shield_x",
    "thumb_down", "thumbsdown",
  ],
  warning: [
    "alert", "alert_box", "alert_circle", "alert_decagram", "alert_rhombus", "warning", "exclamation_triangle",
    "triangle_exclamation", "exclamation_circle", "circle_exclamation", "shield_alert",
  ],
};
const TONE_OF = new Map(Object.entries(TONES).flatMap(([tone, stems]) => stems.map((stem) => [stem, tone])));

/** Every status icon stem with its theme colour, for tests. */
export const iconTones = () => new Map(TONE_OF);

/** The theme colour a status icon is drawn in ("success", "error", "warning"), or undefined. */
export function iconTone(name) {
  return TONE_OF.get(name.slice(name.indexOf("-") + 1).replace(/_(?:outline|o|fill)$/, ""));
}
