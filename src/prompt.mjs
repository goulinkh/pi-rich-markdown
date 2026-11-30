// Tells the model what this terminal can render. Fixed text per terminal
// kind, so the section stays in the prompt cache.
//
// What the text names is exported, and the tests draw each of them: the
// prompt cannot promise something the renderer does not do.

import { isOff } from "./env.mjs";

export const MERMAID_TYPES = ["flowchart", "sequenceDiagram", "stateDiagram-v2", "classDiagram", "erDiagram", "xychart-beta"];
export const CALLOUT_EXAMPLES = ["NOTE", "TIP", "WARNING"];
export const ICON_EXAMPLES = ["md-check_circle", "dev-rust", "oct-git_branch"];

const DIAGRAMS = [
  `- Mermaid renders as diagrams: ${MERMAID_TYPES.join(", ")} (other types show as code).`,
  "- $$ … $$ renders as typeset math.",
];

const CALLOUTS = `- Tables, task lists and callouts (> ${CALLOUT_EXAMPLES.map((kind) => `[!${kind}]`).join(", ")}…) render cleanly.`;

const ICONS = `- Nerd Font icons: write :nf-<set>-<name>: with official cheat-sheet names (e.g. ${ICON_EXAMPLES.map((name) => `:nf-${name}:`).join(", ")}), sparingly, for status markers and to tag languages and tools. Chat replies only: never in files, code, commit messages or other tool input.`;

/** PI_RICH_MARKDOWN_PROMPT=0 keeps the rendering and tells the model nothing. */
export const promptEnabled = (env = process.env) => !isOff(env.PI_RICH_MARKDOWN_PROMPT);

/**
 * The <rendering> prompt section; diagrams and math only when images work,
 * icons only when the terminal can draw Nerd Font glyphs.
 */
export function renderingSection({ images, icons = false }) {
  return [
    "This terminal renders Markdown richly.",
    ...(images ? DIAGRAMS : []),
    CALLOUTS,
    ...(icons ? [ICONS] : []),
    images
      ? "Use a diagram when it is clearer than prose; never draw ASCII-art diagrams. Keep tables narrow."
      : "Keep tables narrow.",
  ].join("\n");
}
