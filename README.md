# Consolas website

The files served at [consolas.app](https://consolas.app): plain pages, no script, no form.

- `public/` is what is served. It is built in the app's repository with `npm run build:site` and copied here with
  `npm run export:site -- <this folder>`. Don't edit it here: a change made here is lost at the next copy.
- `wrangler.jsonc` deploys `public/` as static assets of the Cloudflare Worker `consolas-site`. Cloudflare's Workers
  Builds deploys every push to `main`.

The pages here are edited in the app repository; this one only receives them.
