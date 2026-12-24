# Which browsers Piecework runs in

| Browser | Oldest version that works | Released | What sets the limit | How we know |
|---|---|---|---|---|
| Chrome (computer) | **88** | January 2021 | `aspect-ratio` in CSS | tested: 88 works, 87 is refused |
| Edge | **88** | January 2021 | same engine as Chrome 88 | tested from 90; 88 by its engine |
| Firefox (computer) | **98** | March 2022 | the `<dialog>` element | tested: 98 works, 97 does not |
| Safari (Mac) | **15.4** | March 2022 | the `<dialog>` element | tested in its engine, WebKit: 15.4 works, 15.0 does not |
| iPhone, iPad, *any* browser | **iOS / iPadOS 15.4** | March 2022 | they all use Safari's engine | same test, with touch and phone sizes |
| Chrome for Android | **88** | January 2021 | as Chrome | by its engine |
| Firefox for Android | **98** | March 2022 | as Firefox | by its engine |
| Opera | **74** | February 2021 | Chromium 88 inside | by its engine |
| Samsung Internet | **15** | August 2021 | Chromium 90 inside; 14 has 87 | by its engine |

Release dates and engine versions: [MDN browser compatibility data](https://github.com/mdn/browser-compat-data)
8.1.14. Internet Explorer never worked and cannot.

An older browser shows "This browser is too old for Piecework" with the versions above, instead of an empty
table. That was tested down to Chrome 84, Firefox 82 and WebKit 14.0.

The rest is the same for all: JavaScript on, and storage allowed for the page (without it, for example in some
private windows, the game plays but forgets everything when it is closed). The web host, the single file and the
Docker edition need the same browsers, and plain `http://` addresses on a home network are fine.

## What was tested (December 2026)

One playthrough of 33 checks (`test/browsers.mjs`): first visit, dragging, turning, zooming, hints, trays, sorting
by colour, saving and reloading, uploading, backup, music, two tabs, Kids mode by touch, a phone-sized screen, and
that dialogs, thumbnails and switches can really be seen. **All of these passed every check:**

| | Versions |
|---|---|
| Google Chrome | 88, 159 |
| Microsoft Edge | 90, 159 |
| Chromium | 88, 89, 101, 102, 104, 112, 140, 153 |
| Firefox | 98, 99, 102, 111, 141, 155 |
| WebKit | 15.4, 16.0, 16.4, 26.0, 26.6 |

The suites for syncing between devices, sessions, variety and the single file opened from disk also pass in
Firefox 155 and WebKit 26.6, not only in Chromium.

## What these tests cannot tell

- **WebKit is Safari's engine, not Safari.** Sound on a real iPhone, how long iOS keeps saved puzzles, and the
  feel of touch are not covered. Playwright's version numbers for WebKit also run a little ahead of Safari's.
- **No real phone or tablet** was used; touch and screen sizes were simulated.
- **Music in Firefox** started in versions 98 and 99. Newer ones refuse to start any sound without a sound device,
  which the test computer does not have, so there it was only composed and checked.
- Speed on old devices was not measured.

If one thing is worth trying by hand, it is Kids mode on a real iPad.

## What was found on the way

All of these were in the game before and are fixed:

- **Firefox:** with anything on the page selected (Ctrl+A is enough), no piece could be picked up. The browser
  thought the player was dragging text.
- **Safari 15:** Settings, Saved puzzles, Help and every question collapsed to a thin line.
- **Chrome and Safari of 2022 and earlier:** the picture gallery showed names without pictures.
- **Before Chrome 111, Firefox 113, Safari 16.2:** switches, progress bars and pressed buttons were invisible.

## Keeping it that way

`build.mjs` adds plain stand-ins for `color-mix()` and `dvh`, which would otherwise raise the limits to Chrome 111,
Firefox 113 and Safari 16.2. To test again:

```bash
npm run serve
```

```bash
npm run test:browsers
```

The second one needs `npx playwright install firefox webkit` once. For older versions, with Docker:

```bash
tools/old-browsers.sh chrome:88.0 1.21.1 1.18.1
```

`chrome:` and `edge:` numbers are browser versions. The others are releases of Playwright, each with the browsers
of its day: 1.21.1 has Firefox 98, 1.18.1 the oldest WebKit that works. If a new feature raises a limit, change
the table above, the one in the README and the message in `src/markup.html`.
