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

## Link format

Generated links look like `/?v=2&name=...&size=...&desc=...&mg=ID%23KEY&gd=FILEID&tg=VALUE&u1=https%3A%2F%2F...&n1=Name`.

- `mg`, `gd`, `tg`: Mega (`ID#KEY`), Google Drive file ID, Telegram start value.
- `u1`, `u2`, ...: custom https download URLs (up to 25), with optional provider names `n1`, `n2`, ...
- Links without `v=2` (older Base64 links) and `?id=file1` / `?2&id=file1` map lookups keep working.
- Custom URLs must be public `https://` addresses. They are stored exactly as entered.

## Behavior notes

- Maps are fetched with normal HTTP caching (GitHub Pages: `max-age=600` plus ETag), so edits appear within about ten minutes. Map entries may also contain `"links": [{"label": "...", "url": "https://..."}]`.
- An empty or missing map shows a clear message.
- Every page ships `<meta name="robots" content="noindex, nofollow">`. GitHub Pages cannot send an `X-Robots-Tag` header, so the meta tag is the only mechanism. `robots.txt` allows crawling so the directive can be read.
- Base64 or plain parameters are encoding, not encryption.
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
