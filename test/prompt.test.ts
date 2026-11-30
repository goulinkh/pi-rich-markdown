import { test } from "node:test";
import assert from "node:assert/strict";
import { CALLOUT_EXAMPLES, ICON_EXAMPLES, MERMAID_TYPES, promptEnabled, renderingSection } from "../src/prompt.mjs";
import { mermaidSvg } from "../src/markdown/images.mjs";
import { CALLOUTS } from "../src/markdown/text-blocks.mjs";
import { iconNames } from "../src/icons/nerd-fonts.mjs";

test("with Kitty images the section offers diagrams and math", () => {
  const text = renderingSection({ images: true });
  assert.match(text, /sequenceDiagram/);
  assert.match(text, /\$\$/);
  assert.ok(text.length < 600, `short: ${text.length} chars`);
});

test("without images it only mentions what renders as text", () => {
  const text = renderingSection({ images: false });
  assert.doesNotMatch(text, /Mermaid|\$\$|diagram/i);
  assert.match(text, /callouts/);
});

// The prompt may only offer what the renderer draws.
const DIAGRAMS: Record<string, string> = {
  flowchart: "flowchart LR\n  A --> B",
  sequenceDiagram: "sequenceDiagram\n  A->>B: hi",
  "stateDiagram-v2": "stateDiagram-v2\n  [*] --> Idle\n  Idle --> [*]",
  classDiagram: "classDiagram\n  Animal <|-- Dog",
  erDiagram: "erDiagram\n  USER ||--o{ ORDER : places",
  "xychart-beta": "xychart-beta\n  x-axis [a, b, c]\n  y-axis 0 --> 10\n  bar [1, 5, 9]",
};

test("every diagram type the prompt offers is drawn, and another type is not", () => {
  const theme = { colors: {} };
  assert.deepEqual(MERMAID_TYPES, Object.keys(DIAGRAMS), "a sample for each type offered");
  for (const type of MERMAID_TYPES) {
    assert.ok(renderingSection({ images: true }).includes(type), type);
    assert.match(mermaidSvg(DIAGRAMS[type], theme).svg, /<svg[\s\S]*<text/, type);
  }
  assert.throws(() => mermaidSvg("pie\n  \"a\" : 1", theme), "other types show as code");
});

test("every callout and icon the prompt gives as an example is drawn", () => {
  const text = renderingSection({ images: true, icons: true });
  for (const kind of CALLOUT_EXAMPLES) {
    assert.ok(text.includes(`[!${kind}]`) && CALLOUTS[kind as keyof typeof CALLOUTS], kind);
  }
  for (const name of ICON_EXAMPLES) {
    assert.ok(text.includes(`:nf-${name}:`) && iconNames().has(name), name);
  }
});

test("PI_RICH_MARKDOWN_PROMPT=0 turns the section off", () => {
  assert.equal(promptEnabled({}), true);
  assert.equal(promptEnabled({ PI_RICH_MARKDOWN_PROMPT: "1" }), true);
  assert.equal(promptEnabled({ PI_RICH_MARKDOWN_PROMPT: "0" }), false);
  assert.equal(promptEnabled({ PI_RICH_MARKDOWN_PROMPT: " Off " }), false);
});
