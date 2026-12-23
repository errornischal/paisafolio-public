# Paisafolio design

One system for every screen. Read this before changing anything visible.

## Direction

- **Product.** One person's whole net worth in Nepal: bank and wallet cash, NEPSE,
  crypto, gold by the tola, land, and money lent to or borrowed from people.
- **Character.** Steady, clear, a little warm.
- **World.** The Himalaya at first light. It is already in the logo: a rising line
  over a snow peak.
- **Moment.** Net worth is a **ridge**. On Home the real net-worth line is the
  nearest ridge of a landscape, under a sky that follows the local time of day. It
  is the one rich, colourful thing on the screen; everything else stays quiet.
- **Signature.** The small **peak** mark (the logo's summit): the active tab, the
  end of a finished goal, an empty screen. Nowhere else.

The scene also appears, without data, on the splash, lock, sign-in and welcome
screens. Goals are climbed: progress moves along a slope to a summit.

## Colour

Tokens live in `css/base.css`. Never write a raw colour in a component.

- Surfaces, borders and text are neutral, very slightly cool. No tinted panels.
- One accent, amber (`--accent-fill` for fills with `--accent-ink` text on it,
  `--accent` for amber text and icons). It marks the main action, the current tab
  and the net-worth line. A selected chip or segment is a raised neutral surface,
  not an amber fill. One amber button per view.
- `--green` and `--red` only mean up or down, in or out. A plain amount is
  `--text`, not green.
- Categories have fixed colours: `--c-liquidity`, `--c-crypto`, `--c-stock`,
  `--c-commodity`, `--c-property`, `--c-other` (checked for colour-blind
  separation). They colour a small mark next to text, never the text.
- Text contrast is at least 4.5:1 in both themes.

## Type

Anek Latin (Ek Type, drawn with its Devanagari sister), one variable file. Poppins,
Inter, Plex, Space Grotesk and JetBrains Mono stay available in Settings, so never
hard-code a family: use `var(--font)` and `var(--font-num)`.

| Use | Token | Size / line | Weight |
| --- | --- | --- | --- |
| Tab labels, calendar cells | `--t-11` | 11/14 | 500 |
| Meta, captions | `--t-12` | 12/16 | 400 to 500 |
| Labels, secondary | `--t-13` | 13/18 | 400 to 500 |
| Rows, body, buttons | `--t-15` | 15/20 | 400 to 600 |
| Section title | `--t-17` | 17/22 | 600 |
| Page title, big figures | `--t-24` | 24/28 | 600 |
| Hero figure | fitted | 44 to 72 | 600 |

- Sentence case everywhere. No uppercase labels, no wide tracking, no weight above
  600.
- Amounts use `.num` (tabular figures). Amounts in lists align right.
- Large figures may use `font-stretch` 110 to 120%; tab labels 90%.

## Space and shape

- 4px grid. Page gutter `--gutter`: 16 phone, 24 tablet, 32 desktop.
- 28 to 32 between sections, 12 between a section title and its content, 16 to 20
  inside a panel.
- Section titles sit on the page, above their panel, not inside a box of their own.
- Not everything is a card. A list is one panel with hairlines between rows, not
  one card per row. No card inside a card.
- Radius: controls 12, panels 18, sheets 26, chips and segments full.
- Depth: dark uses surface steps and a hairline, light uses a hairline and a soft
  neutral shadow. No glows, no coloured shadows, no glass on content.
- Touch targets are at least 44px.

## Motion

- Tokens: `--ease-out`, `--ease-sheet`, `--d1` 120ms press, `--d2` 180ms state,
  `--d3` 260ms page, `--d4` 420ms sheet and chart morph.
- Only `transform`, `opacity` and `clip-path` move. Name properties; never
  `transition: all`.
- Press is `scale(.97)`. Hover styles sit in `@media (hover:hover) and (pointer:fine)`.
- One entrance per container. Lists do not trickle in.
- Charts draw once when first seen, and morph when the range changes.
- Drags follow the finger 1:1 and settle with the release speed.
- Every movement has a still version for `prefers-reduced-motion` and for the
  app's own Reduce motion switch (`body.no-anim`).

## Charts

- Lines 2 to 2.5px, bars at most 24px wide with 4px rounded ends on a flat base,
  2px gaps between touching fills, hairline grid, muted labels.
- One main chart per page. Label the end or the peak, not every point.
- Every chart can be read with a finger or pointer: a hairline, a dot and the value.
- Scenery is never drawn in the plot area in a way that could be read as data.

## Copy

- Plain words, short labels, no exclamation marks, no full stop on a label.
- A change says what it compares to. An empty screen says what will appear and
  offers the one action that fills it.

## Navigation (owner's decision)

All seven pages stay one tap away: seven tabs at the bottom on phones and tablets,
seven rows in the sidebar from 960px. The header keeps Folio, search, hide balance,
theme and account. No hidden menu.

## Folio's face

A soft star with two eyes (`js/face.js`), the same in the header, at the screen edge and in the
chat. It blinks, looks where you touch, rolls while it thinks, hops when an answer is ready and
peeks from the edge when tucked away. Moves are short and started on demand; none with motion off.

## Compact scale (owner, 23 Dec 2026)

- Type is in `rem`: 11.5 small, 13 body, 14.5 heading, 19.5 title. The admin's text size moves `--ts`.
- Spaces and control heights are `--s3` to `--s48`, multiplied by `--d` (density). No raw px for either.
- No `:has()` in the css: it restyled the whole page on every frame. Toggle a class instead.
- A generic class in one area file (`.day`) hits other pages. Scope it to its container.

## The admin's look (js/look.js, js/studio.js, api/_look.js)

- A published look is css over the tokens: `--d` space, `--ts` text, `--num` big figures, `--r` corners, `--mo` motion, colours.
- Accent lines on charts and the ridge use `--accent-line`; it follows the admin's accent in both themes.
- So new css uses the tokens. A raw px size, corner or hex colour is something the admin cannot change.
- A new section, button or page that could be hidden gets a key in `LOOK_HIDE`, `HIDE` in api/_look.js and `ST_PARTS`.
