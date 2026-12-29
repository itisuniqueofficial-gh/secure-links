# Secure Links

Secure Links is a static website, hosted on Cloudflare Pages, for viewing file details and accessing available download links for It Is Unique Official.

Live site:
- `https://sl.itisuniqueofficial.com`

## Features

- File detail pages powered by static JSON maps
- Download links for supported providers
- Automatic deployment from GitHub to Cloudflare Pages
- Responsive static frontend

## Project Structure

- `index.html` renders file information
- `tool.html` provides the link generator tool
- `lib.js` holds shared Base64, URL and provider validation; `script.js` (viewer), `tool.js` (generator) and `ui.js` (DOM helpers) are page logic
- `icons.svg` is a Font Awesome Free subset (CC BY 4.0); `styles.css` is the single stylesheet
- `tests/` contains unit tests (`npm test`) and post-build site checks
- `map-1.json` and `map-2.json` store file metadata
- `_layouts/default.html` is the one page shell (header, boxed `main`, footer, scripts); `_layouts/legal.html` adds the document heading for legal pages
- `_includes/` contains shared Jekyll fragments
- `_config.yml` configures the Jekyll build and the site identity
- `_headers` sets Cloudflare Pages response headers and caching

## Local Preview

1. Install Ruby 3.4 (or newer) and Bundler.
2. `bundle install`
3. `bundle exec jekyll serve`, then open the local URL shown.

Run the tests with `npm test`, and the checks on a built site with `bundle exec jekyll build && node tests/check-site.js _site`.

## Deployment

`GitHub repository -> Cloudflare Pages Git integration -> Cloudflare build -> Cloudflare Pages -> sl.itisuniqueofficial.com`

- Cloudflare Pages project: `secure-links`, connected to this repository, production branch `main`. Every push to `main` builds and deploys automatically; other branches and pull requests get preview deployments.
- Build command: `npm test && bundle exec jekyll build --strict_front_matter && node tests/check-site.js _site`. Output directory: `_site`. Root directory: repository root. Build image v3 (Ruby 3.4, Node 22). Environment variable: `JEKYLL_ENV=production`. No secrets are needed or stored.
- Because the unit tests and site checks are part of the build command, a failing test stops the deployment and the previous deployment keeps serving.
- `.github/workflows/ci.yml` runs the same tests on GitHub for pushes and pull requests. It does not deploy.
- Custom domain: `sl.itisuniqueofficial.com` (DNS `CNAME sl -> secure-links.pages.dev`, proxied). If the hostname changes, update `url` in `_config.yml` and the custom domain in the Pages project.
- Roll back from the Cloudflare dashboard (Workers & Pages > secure-links > Deployments > a previous deployment > Rollback), or revert the commit.
- Cloudflare Pages serves `/page.html` at `/page` and redirects the `.html` address, so the site links to extensionless addresses. The `*.pages.dev` address stays reachable (it cannot be switched off) but is sent with `X-Robots-Tag: noindex`.

## Link formats

New links are self-contained and encrypted:

`https://<site>/?d=TOKEN#k=KEY`

- Details (name, size, description, providers, custom URLs) are serialized to compact JSON, compressed (deflate-raw), and encrypted with AES-256-GCM through the Web Crypto API. `TOKEN` is `version | nonce | ciphertext+tag` in URL-safe Base64.
- Every link gets its own random 256-bit key and 96-bit nonce. The key is in the `#k=` fragment, which browsers do not send to the server. Nothing readable appears in the query string.
- Viewing authenticates the data before using it, caps decompressed size, and validates every field. Modified, truncated or wrongly keyed links are rejected with an error and show nothing.
- **Limit:** anyone with the complete link can decrypt it and see the download addresses (the page itself uses them as button targets). This is not a password or access control, and hiding a URL in the page does not hide it from browser developer tools.
- `https://<site>/?id=ID` links look up a record in `map-N.json`. A static site cannot create records by itself: the generator's "Short link with an ID" option makes a random ID and the entry to paste into `map-1.json` and commit. Map records are readable text in the public repository.
- Older links keep working: Base64 parameters (`?name=...&size=...`), plain `?v=2&...` links, and `?id=file1` / `?2&id=file1`.

Download buttons show provider names ("Download from MEGA", "Custom Download 1"), never the address. Custom destinations must be public `https://` URLs and are stored exactly as entered.

## Legal pages

Privacy Policy, Terms & Conditions, Disclaimer, Acceptable Use Policy, Copyright Policy and Contact are Markdown files in the repository root (`layout: legal`). Owner name, contact channel, analytics ID, governing law and the last-updated date live in `_config.yml`; the footer and related-page lists come from `_data/legal.yml`. These pages are indexable (`index, follow`, canonical, sitemap); the viewer, generator and 404 page stay `noindex, nofollow`.

The texts describe how the site works today (static hosting, client-side encryption, Google Analytics on the viewer page only, Cloudflare Pages hosting). They are operational disclosures, not legal advice: have them reviewed by a qualified lawyer (including against India's Digital Personal Data Protection Act, 2023 and its rules) and update them whenever the site's data practices change.

## Behavior notes

- Map files are served with `Cache-Control: max-age=300, must-revalidate` (see `_headers`), so edits appear within about five minutes. CSS, JS and the icon sprite are versioned with the build time and cached for a year. Map entries may also contain `"links": [{"label": "...", "url": "https://..."}]`.
- An empty or missing map shows a clear message.
- Analytics (home page only) is configured to send the page path only, never the query string or `#k=` key.
- Every page ships `<meta name="robots" content="noindex, nofollow">`. The meta tag is the indexing control for these pages (`_headers` additionally sends `X-Robots-Tag: noindex` for the `*.pages.dev` address). `robots.txt` allows crawling so the directive can be read.

## Data Format

The JSON map files use this structure:

```json
{
  "file-id": {
    "name": "Example File",
    "size": "1.2 GB",
    "desc": "Short description",
    "mg": "mega-file-id",
    "gd": "google-drive-file-id",
    "tg": "telegram-start-value"
  }
}
```

## Contact

Questions, abuse reports, privacy requests and copyright complaints go through the repository's issue tracker (see the Contact page on the site). Issues are public.

## License

This project is licensed under the MIT License.
