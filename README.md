# Protein Log

A small offline protein tracker for a phone. It installs from Chrome with **Add to Home screen**, keeps the log in IndexedDB on the device, and deploys as a static site. Nothing is sent to a server.

Default goal: **175 lb × 0.9 g/lb = 157.5 g/day**. The first launch includes the foods from the current spreadsheet (bagel, chicken breast, beef, yogurt, cheddar, protein powder, beef stick, egg, beef jerky, black beans, and milk), plus a custom-grams button.

![Today](docs/screenshots/today.png)

![Trends](docs/screenshots/trends.png)

![Foods](docs/screenshots/foods.png)

## Run it locally

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:4178/`. The dev server does not install the service worker. To try the installable build, including offline:

```bash
npm run build
PORT=4178 npm run serve
```

That serves the site at `http://127.0.0.1:4178/protein-log/`, the same kind of project subpath GitHub Pages uses. Asset URLs are relative, so the folder name does not have to be `protein-log`.

```bash
npm test          # calculation, backup, and database tests
npm run test:e2e  # browser tests: log, reload, offline, installability
```

## Publish on GitHub Pages

1. Push this repo to GitHub, on `main`.
2. In the repo, open **Settings → Pages**.
3. Under **Build and deployment**, set **Source** to **GitHub Actions**.
4. The workflow `.github/workflows/pages.yml` runs the tests, builds `dist/`, and deploys it.
5. The site will be at `https://<user>.github.io/<repo>/`.

The app uses hash routes (`#/today`, `#/trends`, `#/foods`, `#/settings`), so Pages does not need rewrite rules.

## Install on a Pixel (Chrome)

1. Open the Pages URL in Chrome while online. The first visit saves the app shell.
2. Tap the Chrome menu (⋮) and choose **Add to Home screen** or **Install app**. If Chrome shows an install icon in the address bar, that does the same thing.
3. Open **Protein** from the home screen. It runs without the browser toolbar.
4. After that first online open, the tracker works in airplane mode. New entries stay on the phone.

Data lives in this site's storage inside Chrome. Clearing the site's data, or removing storage for this origin, deletes the log. Uninstalling the home-screen icon usually does not. Export a backup before you clear anything.

## Back up and restore

Open **Settings**.

- **Export JSON** is the full backup (foods, entries, weight, and ratio). On Android, the share sheet opens so you can save it to Google Drive or Proton Drive. If sharing isn't available, the file downloads instead.
- **Export CSV** is one row per entry: `date, time, food, servings, protein_g, note`. Times are 24-hour local time. Open it in a spreadsheet.
- **Import JSON** replaces the log on this device. The app asks you to confirm before it overwrites anything.

**Last backup** updates when an export file is created or a share completes. If you have never exported and the app has been installed for 7 days, or if the last export is 7 or more days old, Today and Settings show a reminder.

To move phones: export JSON on the old phone, install the app on the new one, and import that file.

## What's stored

Foods have an id, name, serving label, grams of protein per serving, an active flag, and a sort order. Hidden foods leave the quick-add list; old log rows keep the name they were saved with.

Each log row stores the time, the local calendar day, the food id (or nothing, for a custom amount), the name, servings, protein grams, and an optional note. Protein is copied onto the row, so editing a food later does not rewrite history.

Settings store target weight in pounds and grams of protein per pound. The daily target is always `weight × ratio`, including in a backup file, so the two inputs can't drift apart from the number on screen.

Changing the target later changes how past days are counted as "at target." The log itself is unchanged.

## Layout

`src/domain` is pure calculation, dates, and the backup format. `src/data` is IndexedDB, version 1, with the schema upgrade in one function so a later workout log can add stores without touching the screens. `src/ui` renders Today, Trends, Foods, and Settings. The service worker and manifest are generated at build time with relative URLs, and the chart is drawn as SVG in the page. There is no account, no analytics, and no network call while the app is running.
