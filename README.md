# Secure Links

Secure Links is a GitHub Pages site for viewing file details and accessing available download links for It Is Unique Official.

Live site:
- `https://sl.itisuniqueofficial.com`

## Features

- File detail pages powered by static JSON maps
- Download links for supported providers
- Simple GitHub Pages deployment
- Responsive static frontend
- Giscus-powered comments

## Project Structure

- `index.html` renders file information
- `tool.html` provides the link generator tool
- `lib.js` holds shared Base64 and provider validation; `script.js` (viewer), `tool.js` (generator) and `comments.js` (lazy Giscus) are page logic
- `styles.css` is the single stylesheet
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

## Behavior notes

- Map files are fetched with normal HTTP caching (GitHub Pages: `max-age=600` plus ETag), so metadata edits appear within about ten minutes.
- `?2&id=...` selects `map-2.json`. An empty or missing map shows a clear message.
- Provider values are validated before links are built (Mega `ID#KEY`, Google Drive file ID, Telegram start value); invalid values are reported, never linked.
- Base64 in generated URLs is encoding, not encryption.
- Deployment: `.github/workflows/pages-validation.yml` runs tests, builds with Jekyll, checks the output, then deploys via GitHub Actions. Pages source must be set to "GitHub Actions".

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
