# Fonts

The three typefaces of the interface, embedded into `index.html` by `build.mjs` (as base64 data), so
the page never loads a font from anywhere. Each file is an unmodified Latin subset from the
[Fontsource](https://fontsource.org) npm package named below; each folder holds the font's licence,
the SIL Open Font License 1.1, as `OFL.txt`.

| Folder | Typeface | Package | Used for |
|---|---|---|---|
| `young-serif/` | Young Serif, regular | `@fontsource/young-serif` 5.3.0 | headings |
| `atkinson-hyperlegible-next/` | Atkinson Hyperlegible Next, regular and bold | `@fontsource/atkinson-hyperlegible-next` 5.3.0 | body text |
| `atkinson-hyperlegible-mono/` | Atkinson Hyperlegible Mono, medium | `@fontsource/atkinson-hyperlegible-mono` 5.3.0 | numbers and keys |
