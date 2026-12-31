# The brand guide

NC Motors' live brand guide: a page of its own at `/branding/`, opened in a new tab from "Branding", at the foot of the
sidebar (owner, 25 Dec 2026: "a Branding link at the bottom of the sidenav … a live brand guideline, interactive, and
comprehensive"). It is in Romanian and holds the logo of 31 Dec 2026, the colours, the letters and the photo mockups. The
guide is about the company; how the app looks is in [`DESIGN.md`](DESIGN.md).

It is plain files in `public/branding/`, like the storefront in `public/service/`: no build and no library, so every host that
serves the app serves it. On Cloudflare it is behind the shop's password, with the app. It has no data of the shop's; what
somebody types or uploads there (a poster's text, a photo to cut) stays in their browser.

## What it does

Nine chapters, thirty pages. Every colour, icon and text style is copied with a click; every logo, pattern and photo is
downloaded from where it is shown; the kit is one `.zip` made in the browser. "/" searches the pages and the things to do.

| Chapter | To play with |
|---|---|
| Fundament | Two keys with a nut to drag; ready messages for the client |
| Logo | The viewer, its parts lit one by one, the free space, the smallest size, eight mistakes to repair |
| Tipografie | A field to type in, copied styles, the label left in the car after a service, a check for ş/ţ and quotes |
| Culoare | HEX, RGB, CMYK or CSS; a hundred nuts for the proportions; contrast; screen against print |
| Deschiderea | The shape taken from the C, three patterns, twelve icons, a photo cut (also one of your own) |
| Imagini, Aplicații | What to photograph, three looks of a photo, the 28 mockups, a poster maker, the logo's animation |

## Changing it

| To change | Where |
|---|---|
| The current logo | `LOGOS.actual` in `brand.js`: the settings copied from the NC logo studio. The guide, its files and its kit are drawn from them; `icon.svg` and the photos are not, nor the copies: `src/components/shell/logo.jsx` (the sidebar), `src/app/icon.svg` (the browser's tab) and `public/service/brand/` (the public page) |
| Colours, messages, icons, the list of photos | `brand.js` |
| A photo | The `.webp` in `images/` and its line in `PHOTOS` (title, size, what it shows, author). Where it stands: `data-photos` in `index.html`, a comma for a new row |
| Texts, chapters, pages | `index.html`: a `<section>` is a chapter, an `<article>` a page; the menu and the search are made from them |
| What a card does | `widgets.js`, `canvas.js` (what ends as a picture), `motion.js` (the animation); `app.js` has the menu, the search, the photos and the kit |

- **The logo is upright, its C is a wrench, the N's first stroke leans by 8.5° and its last one is shorter; MOTORS is in Montserrat Bold, spaced
  wide** (owner, 31 Dec 2026). MOTORS is an outline in `logo.js`: another font in the studio does not reach the guide by its settings. It is chosen once for the whole guide (Logo principal: Actual, or settings pasted from the studio) and kept on
  the device.
- **It never has a border** (owner, 31 Dec 2026: "never put borders on the logo"). On orange it is peach (`#FFD9BF`), on
  black, on white and on paper it is orange; MOTORS is asphalt on light grounds, white on black and on orange. White alone and asphalt alone are for one-colour prints.
- **The photos still show the logo of 24 Dec**, slanted and with a plain C: the owner wanted only the logo and its variations
  redone. The card in Logo principal says so; change that text with the photos.
- **`geometry.js` is the studio's own file**, copied as it is: the same settings give the same outlines in both. Do not edit it here.
- **The photos are mockups** (the logo set on Unsplash photos, and 3D objects). Their authors are in `PHOTOS` and `MODELS_3D` and
  are shown at the end of the page; the 3D models ask for it (CC BY 4.0). The fonts are under the SIL Open Font License,
  which goes with them.
- `src/domain/branding.test.js` checks that everything the guide names is there and that the app and the public page have the guide's logo.
  `UI_CHECK_ONLY="Branding" node scripts/ui-check.mjs` opens the built page and uses it.
