# WLS Library – Book Purchases

[Open the acquisitions desk](https://nericson.github.io/wls-library-book-purchases/).

Paste an email, drop its text, or choose an EML, Outlook MSG or TXT file. Review the suggested titles, select a matching catalog edition, then add them to the live list. Each record has bibliographic fields, separate Amazon and publisher links and USD quotes. Staff can edit an entry, save it for later, record a purchase, return it to the live list or delete it. Clearing the live list preserves both other lists.

## Storage and prices

The site opens with a persistent device-local register. Supported browsers also maintain a private register.json file in their origin-specific file storage. Choose **Connect private register** in the masthead to merge local records into the private [acquisitions register](https://github.com/nericson/wls-library-acquisitions-data). Use a fine-grained GitHub token limited to that single repository with Contents read/write. A new tab or reload requires reconnecting to edit a previously synced register. The last synced copy stays available for reading. Each remote write checks the current revision. Download register JSON from the storage panel for an independent copy.

The private register holds a single versioned JSON file with live, saved and purchased arrays. Each move is a single commit. New email bodies and sender details stay in the intake form. Edition lookups send the parsed ISBN or title and author to Google Books and Open Library. Staff should review extracted titles, including messages with forwarding or signatures.

The private repository’s GitHub Actions workflow checks supported vendor pages after a synced change. Quotes include dates and sources. A product link or search link is available when a listing has no usable USD quote. Search links are labeled separately from matched listings. Staff can enter a price shown on a vendor page, and the app also recognizes labeled USD quotes in a request. A status change records an acquisitions decision and does not place an order.

## WLQ visual style

The locally bundled Spectral and Source Sans 3 fonts, folio rules and palette derive from the Winter 2027 Wisconsin Lutheran Quarterly design. Colors and responsive layout are in style.css. The masthead uses WLS navy (#002140), rubrics use oxblood (#830b0d), and the page uses ivory (#f9f7f1) with fawn rules (#a88b69). Only design assets are included. Font and parser licenses are in assets.

## Maintenance

GitHub Pages publishes main at the repository root. No build step is needed for ordinary edits. Email file decoding is lazy-loaded from the bundled PostalMime and MSGReader libraries. To rebuild that bundle, see tools/mail. No server credentials belong in this repository.
