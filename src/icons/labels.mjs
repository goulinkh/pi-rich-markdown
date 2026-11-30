// Icons for the labels answers are organised around: "## Plan", "**Cause:**".
//
// The model writes the plain word and only the terminal adds the icon, so
// there is no syntax to teach, nothing to keep out of files and nothing to
// strip from copied text. A label gets an icon only when it is one of these
// words on its own: a whole heading, or bold text that ends in a colon.

/** Icon name (without "nf-") → the labels it marks. */
const LABELS = {
  "md-text_box": ["summary", "overview", "tl;dr", "tldr"],
  "md-magnify": ["finding", "findings"],
  "md-flash": ["cause", "root cause"],
  "md-bug": ["problem", "issue", "bug"],
  "md-wrench": ["fix", "solution"],
  "md-flag_checkered": ["result", "results", "outcome"],
  "md-eye": ["evidence", "review"],
  "md-bullseye_arrow": ["impact", "effect"],
  "md-alert": ["risk", "risks", "caveat", "caveats", "limits", "limitations"],
  "md-note_text": ["note", "notes", "context", "background"],
  "md-help_circle": ["why", "question", "questions"],
  "md-cog": ["how", "how it works"],
  "md-clipboard_list": ["plan", "steps"],
  "md-arrow_right_circle": ["next", "next step", "next steps"],
  "md-list_status": ["status"],
  "md-directions_fork": ["decision"],
  "md-format_list_bulleted": ["options", "alternatives"],
  "md-star": ["recommendation"],
  "md-currency_usd": ["cost"],
  "md-gavel": ["verdict", "rule"],
  "md-code_tags": ["example", "examples"],
  "md-test_tube": ["test", "tests", "testing"],
  "md-check_circle": ["checked", "verified", "verification"],
  "md-replay": ["reproduce", "how to reproduce", "reproduction"],
  "md-undo": ["undo", "rollback"],
  "md-checkbox_marked": ["check"],
  "md-hand_pointing_right": ["action"],
  "md-play": ["run", "usage"],
  "md-lock_open": ["unblock"],
  "md-dots_horizontal": ["remaining"],
  "md-shield": ["guard"],
  "md-open_in_new": ["see", "see also", "references"],
  "md-pencil": ["changes"],
  "md-file": ["file", "files"],
};

const BY_WORD = new Map(Object.entries(LABELS).flatMap(([icon, words]) => words.map((word) => [word, icon])));
const LONGEST = Math.max(...[...BY_WORD.keys()].map((word) => word.length));

/** Every label word with its icon name, for tests and documentation. */
export const labelWords = () => new Map(BY_WORD);

/** The icon name for a label ("Next steps:" → "md-arrow_right_circle"), or undefined. */
export function labelIconName(text) {
  if (typeof text !== "string" || text.length > LONGEST + 4) return undefined;
  return BY_WORD.get(text.replace(/[:\s]+$/, "").trim().replace(/\s+/g, " ").toLowerCase());
}

/** The glyph for a label, drawn through `lookup` (so the font and icon style apply). */
export function labelIcon(text, lookup) {
  const name = labelIconName(text);
  return name ? lookup(name) : undefined;
}
