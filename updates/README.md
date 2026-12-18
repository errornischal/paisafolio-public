# Update screenshots

Shown to admins in Settings > Update history, next to that version's notes from
`CHANGELOG.md`.

- One folder per version: `updates/6.16.0/1.webp`, `2.webp`, …
- List them in `updates/index.json` under the version (without the `v`), each with a caption:
  `"6.16.0": [{"src": "6.16.0/1.webp", "caption": "What it shows"}]`
- WebP, at most 780 px wide, quality about 72 (aim for under 60 KB each).
- Use demo or test data only, never a real account: this folder is public on the site and in the public repo.
