# Consolas website

The files served at [consolas.app](https://consolas.app): plain pages, no script, no form, nothing loaded from
anywhere else.

| Folder | What |
|---|---|
| `src/` | The pages (`pages/*.html`, each with a short header), the layout around them, and the static files: styles, favicon, `robots.txt` and `_headers` |
| `src/fonts/` | DM Sans, the app's typeface, and Fredoka, for the name "consolas" only, with their licences. Served from here, copied as they are |
| `src/images/` | Pictures, copied as they are: the sign-in screen's emoji wallpaper, from the app's `mobile/assets/emoji-wallpaper@2x.png` |
| `legal/` | The public text of the Member Terms, Privacy notice and Community Standards |
| `well-known.json` | The passkey files' values: the Android release certificate's fingerprint and the Apple team id, once they exist |
| `public/` | What is served, made by `npm run build`. Don't edit it by hand |
| `scripts/` | The build, and its check |

## Changing the site

```
npm run build
npm run verify
```

Then commit and push to `main`. Cloudflare's Workers Builds deploys every push to `main` to the `consolas-site`
Worker (`wrangler.jsonc`), usually within a minute. Node 22.18 or later runs the scripts; nothing needs installing.

`npm run verify` fails if `public/` isn't what the build makes, if any page runs a script, has a form or loads
anything from another address, or if `legal/` holds anything but the public text.

## The legal pages

They are written in the app's repository, beside the lawyer's notes and where the app publishes them from. Don't edit
`legal/` here. When a draft changes there, run its `npm run export:legal -- <this folder>`, which writes the public
text here without the draft's status line or the notes for the lawyer. Then build, check and push here.
