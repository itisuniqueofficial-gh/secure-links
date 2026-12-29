# Secure Links

Secure Links is a GitHub Pages site for viewing file details and accessing available download links for It Is Unique Official.

Live site:
- `https://sl.itisuniqueofficial.com`

## Features

- File detail pages powered by static JSON maps
- Download links for supported providers
- Simple GitHub Pages deployment
- Responsive static frontend

## Project Structure

- `index.html` renders file information
- `tool.html` provides the link generator tool
- `lib.js` holds shared Base64, URL and provider validation; `script.js` (viewer), `tool.js` (generator) and `ui.js` (DOM helpers) are page logic
- `icons.svg` is a Font Awesome Free subset (CC BY 4.0); `styles.css` is the single stylesheet
- `tests/` contains unit tests (`npm test`) and post-build site checks
- `map-1.json` and `map-2.json` store file metadata
- `_includes/` contains shared Jekyll fragments
- `_config.yml` configures the Pages site

## Local Preview

To preview locally with Jekyll:

1. Install Ruby and Bundler
2. Install Jekyll: `gem install jekyll bundler`
3. Run: `jekyll serve`
4. Open the local URL shown in the terminal

## Deployment

This repository is configured for GitHub Pages with a custom domain:
- `sl.itisuniqueofficial.com`

Current site settings in `_config.yml`:

```yml
baseurl: ""
url: "https://sl.itisuniqueofficial.com"
```

If the domain changes, update both `_config.yml` and `CNAME`.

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

Privacy Policy, Terms & Conditions, Disclaimer, Acceptable Use Policy, Copyright Policy and Contact are Markdown files in the repository root (`layout: legal`). Owner name, contact email, governing law and the last-updated date live in `_config.yml`; the footer and related-page lists come from `_data/legal.yml`. These pages are indexable (`index, follow`, canonical, sitemap); the viewer, generator and 404 page stay `noindex, nofollow`.

The texts describe how the site works today (static hosting, client-side encryption, Google Analytics on the viewer page only, Cloudflare in front of GitHub Pages). They are operational disclosures, not legal advice: have them reviewed by a qualified lawyer (including against India's Digital Personal Data Protection Act, 2023 and its rules) and update them whenever the site's data practices change.

## Behavior notes

- Maps are fetched with normal HTTP caching (GitHub Pages: `max-age=600` plus ETag), so edits appear within about ten minutes. Map entries may also contain `"links": [{"label": "...", "url": "https://..."}]`.
- An empty or missing map shows a clear message.
- Analytics (home page only) is configured to send the page path only, never the query string or `#k=` key.
- Every page ships `<meta name="robots" content="noindex, nofollow">`. GitHub Pages cannot send an `X-Robots-Tag` header, so the meta tag is the only mechanism. `robots.txt` allows crawling so the directive can be read.
- Deployment: `.github/workflows/pages-validation.yml` runs tests, builds with Jekyll, checks the output, then deploys via GitHub Actions.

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

## Support

- Website: `https://www.itisuniqueofficial.com`
- Support: `support@itisuniqueofficial.com`
- Security: see the organization `SECURITY.md`

## License

This project is licensed under the MIT License.
