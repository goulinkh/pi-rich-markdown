# pi-rich-markdown

Terminal-native Markdown for [pi](https://github.com/earendil-works/pi).
Answers render with their structure, not their syntax:

- **Tables** without boxes: a bold header, a thin rule under each column,
  cells that wrap inside their column without splitting words, numbers
  aligned right. Terminals too narrow for columns get one card per row.
- **Code blocks** as a tinted panel with pi's syntax highlighting, a quiet
  language label and no ``` fences. Long lines wrap with a `↪` mark and
  keep every character. A theme without a panel colour gets a thin rule
  above and below the code instead of a tint.
- **Headings** without `#` markers; levels 1 and 2 get a rule underneath.
- **Callouts**: GitHub's `> [!NOTE]`, `TIP`, `IMPORTANT`, `WARNING` and
  `CAUTION` get a coloured bar and title.
- **Lists** with round bullets and check boxes for task items.
- **Mermaid diagrams** and **display math** (`$$ … $$`) drawn as images on
  terminals with Kitty graphics (Kitty, Ghostty, Rex, WezTerm), coloured
  from your pi theme. Elsewhere they stay text. Diagram text uses your
  terminal's font when it can be found (Rex, or `PI_RICH_MARKDOWN_FONT`
  naming an installed font), and the bundled Maple Mono otherwise, so
  diagrams have text over SSH and on machines without fonts.
- **Nerd Font icons**: the model can write `:nf-md-check_circle:` and you
  see the icon. See [Icons](#icons).
- **Marks and labels**: `✓`, `✗`, arrows and status icons take your theme's
  colours, and a label such as `**Cause:**` or `## Next steps` gets an icon.
  The model is told nothing about either. See
  [Marks and labels](#marks-and-labels).
- **Links that survive wrapping**: every URL on screen is a terminal
  hyperlink, including in tool output, code and dialogs such as `/btw`. A
  long URL that wraps opens in full from any of its rows. See
  [Links](#links).

Run `/md-preview` to see a sample document. It is added to the transcript
only and never sent to the model.

## Install

```sh
pi install git:github.com/goulinkh/pi-rich-markdown
```

For Mermaid images, turn off pi's built-in Unicode diagrams. Otherwise pi
replaces Mermaid blocks before this extension sees them:

```json
{ "markdown": { "mermaid": "off" } }
```

## Icons

On terminals that can draw [Nerd Font](https://www.nerdfonts.com/cheat-sheet)
glyphs, the model is told it may use icons, written as shortcodes with the
official cheat-sheet names: `:nf-md-check_circle:`, `:nf-dev-rust:`,
`:nf-oct-git_branch:`.

- **Display only.** The message keeps the shortcode; only the terminal shows
  the glyph. The session, the model's context and other terminals see
  readable text. Code spans, code blocks and `\:nf-…:` stay literal.
- **Never in files.** The model is told to use icons in chat replies only,
  and a tool call that would add shortcodes to a file, command, commit
  message or any other tool input is blocked with a reason. Existing
  shortcodes in a file may stay, and quoted mentions (`` `:nf-md-check:` ``,
  or inside Markdown code) are allowed. To write the literal text anyway,
  the model repeats the blocked call unchanged.
- **Only real glyphs.** Unknown names, and icons newer than your font, stay
  as text instead of an empty box.
- **Outlined by default.** When an icon set has an outlined variant, it is
  drawn instead of the filled one: Material Design `_outline`, Font Awesome
  `_o`, and Octicons without `_fill`. Set `PI_RICH_MARKDOWN_ICON_STYLE` to
  `filled` for the opposite, or `as-written` to draw exactly what the model
  wrote.
- **Kept with its word.** An icon and the word next to it wrap together, so
  a row never ends on an icon whose word starts the next one.

Icons are on for Rex, Ghostty, Kitty and WezTerm (they bundle a Nerd Font
fallback) and for any terminal font whose name contains "Nerd" or "NF".
`PI_RICH_MARKDOWN_ICONS=1` or `0` overrides the detection. The name table
is Nerd Fonts 3.5.1; `node scripts/update-icons.mjs` refreshes it.

To check what your terminal's font can draw, print three of the glyphs:

```sh
printf '\363\260\227\241 \356\236\250 \357\220\230\n'
```

You should see a ticked circle, the Rust logo and a git branch. Boxes or
question marks mean the font has no Nerd Font glyphs: install one from
[nerdfonts.com](https://www.nerdfonts.com/font-downloads) and select it in
the terminal.

## Marks and labels

Some decoration needs nothing from the model. It writes what it would write
anyway and the terminal adds the rest, so none of this is in the prompt or
in the session.

- **Status colours.** Icons for success, warning and failure (`check`,
  `alert`, `close_circle` and their variants, in any icon set) take your
  theme's success, warning and error colours. So do `✓` and `✗`. Arrows
  (`→ ← ↔ ⇒`) take the accent colour, and the `├──` and `└──` lines of a
  file tree are dimmed. Code and link text keep their own colours.
- **Label icons.** Bold text that ends in a colon (`**Cause:**`, `**Fix**:`)
  and a heading that is one label (`## Next steps`) get an icon in front
  when the label is a known word: summary, cause, fix, plan, next steps,
  risks, result and about sixty more, listed in `src/icons/labels.mjs`.
  Other bold text and longer headings stay as written. The list is English
  only. Label icons need [icons](#icons) to be on, and
  `PI_RICH_MARKDOWN_LABEL_ICONS=0` turns them off.

## What the model is told

In pi's terminal interface the extension adds a short `rendering` section to
the system prompt: which Mermaid diagram types render, that `$$ … $$` is
typeset, that tables and callouts render, and the icon shortcode syntax. It
only names what the terminal can draw, so it is about 670 characters with
images and icons and about 140 with neither. The text is the same on every
turn, so it stays in the prompt cache. Print, JSON and RPC runs do not get
it.

`PI_RICH_MARKDOWN_PROMPT=0` leaves the section out. Everything still
renders, but the model no longer knows it can use diagrams, math or icons.

## Copying as Markdown

In fullscreen mode (`tuiMode: "fullscreen"`, pi's default), pi owns mouse
selection and copies the text it drew: a table as aligned columns, a code
panel with its padding, a diagram or formula as blank lines. This extension
copies the Markdown behind the selection instead:

- A selection across several blocks copies their source: `**bold**`,
  `| tables |`, fenced code, ```` ```mermaid ```` diagrams, `$$` math,
  `> [!TIP]` callouts.
- One whole block copies its source.
- Lines inside a code panel copy as the code itself, unwrapped and without
  the fence, ready to paste into a shell.
- A selection inside one table cell copies that cell's value, unwrapped and
  without its Markdown (a `` `password` `` pastes without backticks); a few
  characters of it copy as selected. A selection across cells, like part of
  a diagram or formula, copies the whole block.
- Part of a paragraph (a double-clicked word) copies as pi copies it.
- Tool output and other text outside Markdown copies as before.
- Icons stay on screen: drawn `:nf-…:` shortcodes are left out of the copy.

`PI_RICH_MARKDOWN_COPY=0` turns this off. In regular mode the terminal
does the selecting and only knows the characters on screen; use `/copy` or
`Ctrl+X` there for the last answer's Markdown.

## Links

pi makes Markdown links clickable (OSC 8 hyperlinks), and its wrapping
re-opens a hyperlink on each row it continues on. Every other URL is plain
text: bash and tool output, the `$ command` line, `inline code`, code
blocks, and text that dialogs wrap themselves. In fullscreen mode pi opens
only hyperlinks when you click, and terminals that find URLs in text look
at one row at a time. So a plain URL that wraps opens nothing, or a
truncated address.

This extension turns those URLs into hyperlinks before the text wraps, and
gives each wrapped row of a code block the whole URL. As a last pass on the
fullscreen screen, it links any URL that is still plain. A URL that a dialog
hard-wrapped across rows, filling each row to the box border, is joined back
into one link. Sentence punctuation after a URL is left out, and URLs
shortened with `...` stay unlinked because the address is incomplete.

Nothing changes on terminals pi does not consider hyperlink-capable.

## Image memory

Terminals keep every image decoded in memory for as long as it is on screen
or in the scrollback, and pi never deletes the images it sends. A long
session with screenshots can reach hundreds of megabytes; Rex freezes a pane
once it passes 64 MiB.

This extension routes every image through one store, pi's own included
(`read` on a PNG, pasted screenshots):

- Images are drawn at the pixel size of the cells they cover, not their
  full resolution.
- Opaque images are sent as compressed raw RGB instead of PNG: three bytes
  per pixel in the terminal instead of four.
- Redraws and resizes replace an image instead of adding another one.
- The total stays under a budget. When a new image would go over, the
  oldest images are deleted and turn blank in the scrollback.

In fullscreen mode every image is also registered with pi, so pi keeps it
inside the transcript: cropped where the transcript ends instead of drawn
over the editor, and re-placed rather than re-sent on each repaint.
Dialogs such as `/btw` draw over images: while one is open, an image it
covers is cut around it.

| Environment variable | Default | Meaning |
|---|---:|---|
| `PI_RICH_MARKDOWN_IMAGE_BUDGET_MB` | 32 | Total decoded image memory |
| `PI_RICH_MARKDOWN_IMAGE_MAX_MB` | 16 | Largest single image; bigger ones are drawn at a lower resolution |
| `PI_RICH_MARKDOWN_IMAGE_DENSITY` | 1 | Pixels per reported cell pixel |

## How it works

pi has no API for replacing its Markdown renderer; its Markdown transformer
hook can only rewrite the text before pi draws it. Extensions share pi's
`@earendil-works/pi-tui` module, so this extension replaces
`Markdown.prototype.renderToken`, `Markdown.prototype.renderInlineTokens`
(icons, marks, labels, links in code), `Text.prototype.render` (links in
tool output),
`Image.prototype.render`,
`TuiAltScreen.prototype.getActiveSelectionText` (copying) and pi's
`compositeOverlays` (dialogs over images, links on screen) directly.
That reaches every Markdown surface: assistant and user messages, thinking,
summaries.

Each block renderer falls back to pi's own rendering when it cannot draw a
block, and the extension keeps pi's renderer entirely if the methods it
needs are missing. It relies on pi internals and is tested against pi
1.5.0; a pi update can change them.

## Troubleshooting

`/md-preview` draws a sample of each feature, which is the quickest way
to see what is and is not working.

| You see | Cause | Fix |
|---|---|---|
| `:nf-md-check:` as text | Icons are off for this terminal, or your font does not have that icon | Run the [glyph check](#icons). If it passes, set `PI_RICH_MARKDOWN_ICONS=1` |
| Boxes or question marks where icons should be | Icons are on but the font has no Nerd Font glyphs | Install a Nerd Font, or set `PI_RICH_MARKDOWN_ICONS=0` |
| An icon on a label you did not want one on | The label is in the word list | `PI_RICH_MARKDOWN_LABEL_ICONS=0` |
| A Mermaid block drawn with box characters | pi's built-in diagrams replaced it first | Set `"markdown": { "mermaid": "off" }` (see [Install](#install)) |
| A Mermaid block or `$$` math shown as code | The terminal has no Kitty graphics, or the diagram type is not one of the six that render | Use Kitty, Ghostty, Rex or WezTerm; the types are flowchart, sequence, state, class, ER and XY chart |
| Rules above and below code instead of a tinted panel | The theme has no panel colour, as with the `system` theme when the terminal reports no colours | Pick a theme with `/theme`, such as `dark` |
| An image that turned blank in the scrollback | It was the oldest when a new image went over the memory budget | Raise `PI_RICH_MARKDOWN_IMAGE_BUDGET_MB` (see [Image memory](#image-memory)) |
| The model draws no diagrams and uses no icons | It is not told about them outside pi's terminal interface, or when `PI_RICH_MARKDOWN_PROMPT=0` | Unset the variable |

## Licenses

The code is MIT. The bundled Maple Mono fonts in `src/fonts` are © The
Maple Mono Project Authors under the SIL Open Font License 1.1
(`src/fonts/OFL.txt`).

## Development

```sh
npm install
npm test                 # runs against the globally installed pi
npm run preview -- 100   # print the preview document at 100 columns
pi -e ./src/index.ts     # try the working copy without installing it
```
