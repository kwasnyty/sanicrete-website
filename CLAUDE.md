# sanicrete.com: rules for anyone (human or Claude) editing this site

Pushing to `main` deploys straight to the live site (GitHub Actions -> S3 -> CloudFront).
Several sessions and computers push here, so always `git pull --rebase` right before you push.
This file is excluded from the S3 upload (see `.github/workflows/deploy.yml`).

## Every new blog post (blog/*.html)

Copy the head of a recent post and keep all of this:

- `<title>`: 60 characters or less. Drop the " | SaniCrete" suffix if it pushes past 60.
- `<meta name="description">`: 140 to 160 characters.
- `<link rel="canonical">`: the post's own https://www.sanicrete.com/blog/... URL.
- `og:image` and `twitter:image`: a real job photo cropped to 1200x630, saved as `images/<slug>-og.jpg`, under 250 KB. Never `og-default.jpg`.
- JSON-LD: `"@type": "BlogPosting"` with `headline`, `description`, `datePublished` and `dateModified` (YYYY-MM-DD, match the visible `<time datetime>`), `image` (the og image URL), `url`, `mainEntityOfPage`, author and publisher = Organization "SaniCrete". No person bylines (owner decision 12/16/26).
- Visible date: `<time datetime="YYYY-MM-DD">`.

## Photos

- Resize before committing: longest side 1920 px max, JPEG quality about 80, progressive. Nothing over about 600 KB.
- Every `<img>` gets `alt`, `width` and `height` (real pixel size) and `loading="lazy"` unless it is the first image on screen.
- Blog and Projects cards use small thumbnails: make a 640 px wide copy at `images/thumbs/<same-name>.jpg` and point the card's `<img>` at the thumb, not the full-size or og image.

## Every new card on blog.html / projects.html

Use the thumbnail (above). Add the post to `sitemap.xml` with today's `lastmod`.

## Wording

- Never "USDA approved" or "USDA accepted". USDA does not approve flooring. Say "USDA compliant" or "built to meet USDA FSIS and FDA sanitation requirements".
- No em dashes or en dashes in copy.
- Brand is "SaniCrete". Products: SaniCrete STX, SL, MD, HF, VR, PC; SaniCoat; SaniQuartz; SaniFlake; SaniBulk (sloping/leveling cement); SaniPatch.
- No prices per square foot on the site (owner decision 12/16/26). SaniPatch kit pricing on sanipatch.html is fine.
- Don't name a customer for a specific job unless the owner says so.

## Pages that stay out of Google

`privacy.html`, `sms-terms.html`, `thanks.html`, `404.html`, `inbox.html` and `food-processing/flooring.html` (Google Ads landing page) carry `noindex` and are not in `sitemap.xml`. Keep them that way. Don't block them in robots.txt (Google must be able to see the noindex).

## Menu and footer (shared, never edit per page)

The top menu lives in `_includes/header.html` and the footer in `_includes/footer.html`. To change either, edit that file and run `python3 tools/build-includes.py`, which copies them into every page (`--check` lists pages that differ, changes nothing). The deploy runs it too, so whatever menu or footer a page has in the repo, the live site gets the shared one.
- New pages: any `<header class="header">...</header>` and `<footer class="footer">...</footer>` work as placeholders; they are replaced. The current section is highlighted automatically.
- A page that needs its own menu or footer: add `data-include="custom"` to that tag (only food-processing/flooring.html, the Ads landing page).
- Don't edit menus or footers page by page; the next deploy overwrites them.
