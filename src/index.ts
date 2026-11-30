import { readFileSync } from "node:fs";
import type { ExtensionAPI, ExtensionUIContext } from "@earendil-works/pi-coding-agent";
import { getMarkdownTheme } from "@earendil-works/pi-coding-agent";
import * as tui from "@earendil-works/pi-tui";
import { limitsFromEnv, sharedImageStore } from "./graphics/kitty-images.mjs";
import { piImageRegistrar } from "./graphics/pi-registry.mjs";
import { installOverlayImageClip } from "./graphics/overlays.mjs";
import { installCodeSpanLinks, installTextLinks } from "./links/linkify.mjs";
import { installScreenLinks } from "./links/screen-links.mjs";
import { installImageBudget } from "./graphics/pi-images.mjs";
import { cellDimensionsSource } from "./graphics/cells.mjs";
import { installMarkdownRenderer } from "./markdown/install.mjs";
import { promptEnabled, renderingSection } from "./prompt.mjs";
import { isOff } from "./env.mjs";
import { iconFontFiles, iconLookup, iconsAvailable, iconStyleFromEnv, stripIcons } from "./icons/nerd-fonts.mjs";
import { labelIcon } from "./icons/labels.mjs";
import { installInlineRenderer } from "./markdown/inline.mjs";
import { createIconGuard, markdownCodeRanges } from "./icons/guard.mjs";
import { installMarkdownCopy } from "./copy/markdown-copy.mjs";

const PREVIEW = "rich-markdown-preview";
const CELLS = Symbol.for("pi-rich-markdown.cell-dimensions");

/**
 * pi-rich-markdown: terminal-native Markdown for pi.
 *
 * - Replaces how pi draws Markdown blocks (tables, code, headings, quotes,
 *   callouts, lists, Mermaid, display math), falling back to pi's renderer
 *   whenever a block cannot be drawn.
 * - Routes every image, pi's and ours, through one store that keeps decoded
 *   image memory under budget (Rex freezes a pane past 64 MiB).
 * - Draws :nf-…: shortcodes as Nerd Font icons on screen, and keeps them out
 *   of files, code and other tool input.
 * - Colours status icons and marks (✓ ✗ →), and gives known labels
 *   ("## Plan", "**Cause:**") an icon, without any syntax of its own.
 * - Copies fullscreen selections as the Markdown source of the blocks they cover.
 * - Makes every printed URL a hyperlink, so wrapped URLs stay clickable.
 */
export default function richMarkdown(pi: ExtensionAPI) {
  const limits = limitsFromEnv();
  const store = sharedImageStore({ budgetBytes: limits.budgetBytes, maxImageBytes: limits.maxImageBytes });
  // One source per process: /reload must not add another resize listener.
  const shared = globalThis as { [CELLS]?: () => { widthPx: number; heightPx: number } };
  const getCellDimensions = (shared[CELLS] ??= cellDimensionsSource(tui));
  installImageBudget({ tui, store, limits, getCellDimensions });
  // Fullscreen pi crops and re-places only images it knows: register ours, and
  // re-register deleted ones so pi sends their data again instead of a bare
  // placement. Assigned on every load: the store outlives /reload.
  const register = piImageRegistrar(tui);
  store.onTransmit = register;
  store.onDelete = register;
  // Overlays (/btw, selectors) draw over images instead of under them.
  try {
    installOverlayImageClip({ tui });
  } catch (error) {
    pi.on("session_start", (_event, ctx) => ctx.ui.notify(String(error), "warning"));
  }

  let ui: ExtensionUIContext | undefined;
  let warned = false;

  const icons = iconsAvailable();
  let lookup: ((name: string) => string | undefined) | undefined;
  const getLookup = () => {
    if (!icons) return undefined;
    if (!lookup) {
      const style = iconStyleFromEnv();
      try {
        lookup = iconLookup({ files: iconFontFiles(), style });
      } catch {
        lookup = iconLookup({ style });
      }
    }
    return lookup;
  };
  // Icons the terminal adds to known labels; the model writes plain words.
  const labels = icons && !isOff(process.env.PI_RICH_MARKDOWN_LABEL_ICONS);
  const iconForLabel = (text: string) => {
    const lookup = labels ? getLookup() : undefined;
    return lookup ? labelIcon(text, lookup) : undefined;
  };

  try {
    installMarkdownRenderer({
      tui,
      store,
      limits,
      getCellDimensions,
      getTheme: () => ui?.theme,
      labelIcon: iconForLabel,
      onError: (error: unknown) => {
        if (warned) return;
        warned = true;
        ui?.notify(`rich-markdown: a block fell back to pi's renderer (${String(error)})`, "warning");
      },
    });
  } catch (error) {
    pi.on("session_start", (_event, ctx) => ctx.ui.notify(String(error), "warning"));
  }

  pi.on("session_start", (_event, ctx) => {
    if (ctx.mode === "tui") ui = ctx.ui;
  });

  try {
    installInlineRenderer({ tui, getLookup, getTheme: () => ui?.theme, labelIcon: iconForLabel });
  } catch (error) {
    pi.on("session_start", (_event, ctx) => ctx.ui.notify(String(error), "warning"));
  }
  if (icons) pi.on("tool_call", createIconGuard());

  // Plain URLs (tool output, code) become hyperlinks, so a wrapped URL opens
  // whole from any of its rows; Markdown links already are.
  const hyperlinks = () => !!tui.getCapabilities().hyperlinks;
  try {
    installTextLinks({ tui, isEnabled: hyperlinks });
    installCodeSpanLinks({ tui, isEnabled: hyperlinks });
    // Dialogs that wrap text themselves (/btw) print plain URLs in pieces.
    installScreenLinks({ tui, isEnabled: hyperlinks });
  } catch (error) {
    pi.on("session_start", (_event, ctx) => ctx.ui.notify(String(error), "warning"));
  }

  // Fullscreen selections copy as the Markdown source of the blocks they cover.
  if (!isOff(process.env.PI_RICH_MARKDOWN_COPY)) {
    try {
      installMarkdownCopy({
        tui,
        // Icons are drawn on screen only: copies drop the shortcodes.
        transform: (text: string) => {
          const lookup = getLookup();
          return lookup ? stripIcons(text, lookup, markdownCodeRanges(text)) : text;
        },
        onError: (error: unknown) => ui?.notify(`rich-markdown: copied plain text (${String(error)})`, "warning"),
      });
    } catch (error) {
      pi.on("session_start", (_event, ctx) => ctx.ui.notify(String(error), "warning"));
    }
  }

  // Only the interactive TUI renders any of this; print/JSON/RPC output does not.
  pi.on("before_agent_start", (event, ctx) => {
    if (ctx.mode !== "tui" || !promptEnabled()) return;
    event.systemPromptOptions.sections.rendering = renderingSection({
      images: tui.getCapabilities().images === "kitty",
      icons,
    });
  });

  pi.registerEntryRenderer(PREVIEW, (entry) => {
    const text = typeof entry.data === "string" ? entry.data : "";
    return new tui.Markdown(text, 1, 1, getMarkdownTheme());
  });

  pi.registerCommand("md-preview", {
    description: "Show a sample document rendered by rich-markdown (not sent to the model)",
    handler: async () => {
      pi.appendEntry(PREVIEW, readFileSync(new URL("./preview.md", import.meta.url), "utf8"));
    },
  });
}
