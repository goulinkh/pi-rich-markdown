// Inline decorations, in the terminal only.
//
// - :nf-…: shortcodes are drawn as Nerd Font glyphs, and status icons (a
//   check, an alert, a cross) take the theme's success, warning or error
//   colour.
// - The marks answers already use take a colour: ✓ and ✗, arrows, and the
//   connectors of a tree written in prose.
// - A bold label that ends in a colon (**Cause:**) gets an icon from its word.
//
// Wraps Markdown.prototype.renderInlineTokens, so only prose text tokens
// change: code spans, code blocks, link targets and escaped text
// (\:nf-md-check:) keep the literal text. Every inline caller goes through it
// (paragraphs, headings, list items, table cells, callouts), and widths are
// measured after the change, so tables stay aligned. The message itself is
// never changed.

import { iconize, iconTone } from "../icons/nerd-fonts.mjs";
import { GLUE } from "./style.mjs";

const PATCHED = Symbol.for("pi-rich-markdown.inline");
// pi renders nested tokens (the text of a link, of bold) with another call:
// what one call decorated is marked, so the next leaves it alone.
const DONE = Symbol("pi-rich-markdown.inline-done");
const CONTAINERS = new Set(["text", "strong", "em", "del", "link", "paragraph"]);
const MARKS = /([✓✔])|([✗✘])|([→←↔⇒])|[├└]─*|│/g;
const BOLD = "\x1b[1m";

/**
 * `getLookup()` returns `(name) => glyph | undefined`, or undefined to draw
 * shortcodes as written. `getTheme()` returns pi's Theme, or undefined to draw
 * without colours. `labelIcon(text)` returns the glyph for a label, if any.
 * Returns a function that restores pi's renderer.
 */
export function installInlineRenderer({ tui, getLookup = () => undefined, getTheme = () => undefined, labelIcon }) {
  const proto = tui.Markdown.prototype;
  if (typeof proto.renderInlineTokens !== "function") throw new Error("pi's Markdown component changed (missing renderInlineTokens); icons stay as text");
  if (proto.renderInlineTokens[PATCHED]) {
    Object.assign(proto.renderInlineTokens[PATCHED], { getLookup, getTheme, labelIcon });
    return proto.renderInlineTokens[PATCHED].restore;
  }
  const original = proto.renderInlineTokens;
  const state = { getLookup, getTheme, labelIcon, restore: () => { proto.renderInlineTokens = original; } };
  function renderInlineTokens(tokens, styleContext) {
    const lookup = state.getLookup();
    const theme = state.getTheme();
    if (!Array.isArray(tokens) || (!lookup && !theme)) return original.call(this, tokens, styleContext);
    const style = {
      lookup,
      theme,
      labelIcon: lookup && state.labelIcon,
      // What the surrounding text looks like, to return to after a colour.
      restore: (styleContext ?? this.getDefaultInlineStyleContext?.())?.stylePrefix ?? "",
    };
    return original.call(this, decorate(tokens, style), styleContext);
  }
  renderInlineTokens[PATCHED] = state;
  proto.renderInlineTokens = renderInlineTokens;
  return state.restore;
}

/** Copies of the tokens with decorations applied; unchanged tokens are reused, never mutated. */
export function decorate(tokens, style) {
  let changed = false;
  const out = tokens.map((token, i) => {
    const next = decorateToken(token, tokens[i + 1], style);
    if (next !== token) changed = true;
    return next;
  });
  return changed ? out : tokens;
}

function decorateToken(token, following, style) {
  if (!token || token[DONE] || !CONTAINERS.has(token.type)) return token;
  if (token.tokens?.length) {
    let inner = style;
    // After a colour the rest of a link would lose the link's: no colours inside.
    if (token.type === "link") inner = { ...style, theme: undefined, inLink: true };
    // A theme can draw a colour as faint text, which ends by turning bold off too.
    else if (token.type === "strong") inner = { ...style, restore: style.restore + BOLD };
    let tokens = decorate(token.tokens, inner);
    const icon = token.type === "strong" ? labelFor(token, following, style) : undefined;
    if (icon) tokens = [{ type: "text", raw: "", text: icon + GLUE }, ...tokens];
    return tokens === token.tokens ? token : { ...token, tokens, [DONE]: true };
  }
  if (token.type !== "text" || typeof token.text !== "string") return token;
  const text = decorateText(token.text, style);
  return text === token.text && !style.inLink ? token : { ...token, text, [DONE]: true };
}

function decorateText(text, { lookup, theme, restore }) {
  const paint = theme && ((color, mark) => theme.fg(color, mark) + restore);
  let out = text;
  if (lookup) {
    out = iconize(out, lookup, {
      glue: GLUE,
      paint: (glyph, name) => {
        const tone = paint && iconTone(name);
        return tone ? paint(tone, glyph) : glyph;
      },
    });
  }
  if (paint) out = out.replace(MARKS, (mark, yes, no, arrow) => paint(yes ? "success" : no ? "error" : arrow ? "accent" : "dim", mark));
  return out;
}

/** The icon for `**Label:**` or `**Label**:`, when the label is a known word and nothing else. */
function labelFor(token, following, style) {
  if (!style.labelIcon || token.tokens.length !== 1) return undefined;
  const [only] = token.tokens;
  if (only.type !== "text" || only.tokens?.length || typeof only.text !== "string") return undefined;
  const colon = /:\s*$/.test(only.text)
    || (following?.type === "text" && !following.tokens?.length && following.text?.startsWith(":"));
  return colon ? style.labelIcon(only.text) : undefined;
}
