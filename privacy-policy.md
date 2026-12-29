---
layout: legal
meta_robots: "index, follow"
permalink: /privacy-policy
title: Privacy Policy
meta_title: Privacy Policy | Secure Links
meta_description: How Secure Links handles information entered in the link generator, shared links, analytics, cookies and hosting logs.
---
This Privacy Policy explains what information is handled when you use Secure Links ({{ site.url }}), operated by {{ site.owner }} ("we", "us"). It describes how the site actually works today. If the site changes, this page will be updated.

## 1. Summary

- Secure Links is a static website. We do not run accounts, a database, or a server that stores the file details you enter.
- The link generator works in your browser. Your input is encrypted in your browser and the result is placed in the link. We do not receive it.
- Anyone who holds a complete shared link can open it and read what it contains, including the download addresses.
- Like any website, the hosting provider receives technical request data. The home page also uses Google Analytics.

## 2. Information you enter in the link generator

The generator asks for a file name, file size, description and one or more download addresses (with optional provider names). This information:

- is processed only inside your browser, using the Web Crypto API (AES-256-GCM) after compression;
- is not sent to us, and is not stored on any server that we operate;
- ends up only in the link you generate. The encrypted data is in the `d` part of the address and the decryption key is in the part after `#`.

Browsers do not send the part after `#` to the web server. The encrypted data (`?d=...`) is sent to the server when someone opens the link, but it cannot be read without the key.

If you choose the optional short-link feature, the generator creates a random ID and a text entry for you to add to a data file in our public GitHub repository yourself. Nothing is sent automatically. Once you publish such an entry, its contents are readable by anyone.

## 3. Information in links you open

- **Encrypted links (`?d=...#k=...`)**: the page decrypts the data in your browser and shows it. The key stays in your browser.
- **Short links (`?id=...`)**: the ID is sent to the server, and your browser then loads a public data file (`map-1.json` or similar) and looks up the entry.
- **Older links** created before encryption was introduced carry their details as readable or Base64-encoded parameters in the address. Those parameters are sent to the server with the request and can appear in server logs.

## 4. Anyone with the link can read it

Encryption in the link keeps the details out of the readable web address and out of ordinary server logs. It does not stop a person who has the complete link from opening it, reading the file details, and seeing or using the download addresses. It is not a password and not access control. Do not put private or sensitive information in a link, and share links only with people who may have them.

## 5. Browser storage

- The generator keeps a temporary draft of the form (file details and addresses you typed) in your browser's session storage, so a page refresh does not erase your work. It is removed when you press Reset, when you clear the form, or when you close the tab. It is never sent to us.
- The site's own code does not set cookies and does not use persistent local storage.

## 6. Analytics and cookies

- **Google Analytics.** The home page (the page that displays file information) loads Google Analytics, a service of Google LLC. Google may set first-party cookies (for example names beginning with `_ga`) and collect information such as your IP address-derived approximate location, browser and device type, and page views. We configure it to report only the page path, so the query string and the key after `#` are not included. The link generator, the legal pages and the error page do not load Google Analytics. Google handles this data under its own privacy policy. You can block it through your browser settings, content blockers, or Google's browser opt-out add-on. The site does not currently show a cookie consent banner.
- **Cloudflare.** The site is hosted on Cloudflare Pages and its domain is served through Cloudflare. Cloudflare processes requests to deliver and protect the site, and may provide its own aggregated, cookie-free web analytics. See Cloudflare's privacy policy for details.
- We do not use advertising or marketing trackers, and we do not sell personal information.

## 7. Hosting and server logs

The site is hosted on Cloudflare Pages (Cloudflare, Inc.). Its source code is kept in a public GitHub repository (GitHub, Inc., a Microsoft company), which is not involved in serving pages to visitors. Cloudflare receives technical data when you request a page, such as your IP address, the requested address, the time, and your browser's user agent. We do not operate these logs and do not use them to identify individual visitors. Their retention is governed by Cloudflare.

## 8. External download providers and websites

Download buttons lead to websites that we do not own or control, such as MEGA, Google Drive, Telegram, or any address entered by the person who created the link. When you click one, that website receives your request and applies its own privacy practices. Buttons open in a new tab with referrer information withheld. We do not receive information about what you do there. Please read the privacy policy of any site you visit.

## 9. Data retention and deletion

- We do not store generator input, so there is nothing to delete on our side.
- Entries added to our public data files remain visible while they are in the repository, and earlier versions remain in its history. We can remove an entry on request, but copies made by others cannot be recalled.
- Because encrypted links are not stored by us, we cannot list, edit or revoke a specific encrypted link. Removing the file from the download provider is what stops a download.
- Logs and analytics data held by Cloudflare and Google follow their retention periods.

## 10. Security

Links use AES-256-GCM with a random key and nonce for each link, over HTTPS. Modified or incomplete links are rejected. Limits to keep in mind: whoever has the complete link can read it; a link shared through another service is exposed to that service; and no website can promise absolute security.

## 11. Children's privacy

Secure Links is not directed to children. We do not knowingly collect personal data from anyone under 18. If you believe a child's personal data has been provided to us, contact us and we will act on it.

## 12. Your rights

Depending on where you live, including under India's Digital Personal Data Protection Act, 2023 and its rules, you may have the right to obtain information about how your personal data is processed, to request correction or erasure, to seek grievance redressal, and to nominate another person to exercise your rights. Because we hold very little personal data ourselves, most requests will concern data held by the providers named above, and you may need to contact them directly. For anything we can help with, write to us using the details below. If we cannot resolve a concern, you may have the right to complain to the relevant data protection authority.

## 13. Contact

For privacy questions or requests, use the <a href="{{ '/contact' | relative_url }}">contact page</a>. It is a public GitHub issue tracker, so please do not post personal data. Describe your request in general terms, and we will say in the issue if we need more.

## 14. Changes to this policy

We may update this policy when the site or the law changes. The date at the top shows the latest revision. Continued use after an update means you accept the revised policy.
