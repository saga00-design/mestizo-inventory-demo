# Mestizo Inventory Demo

A standalone demonstration based on the Mestizo Inventory interface at commit `12b3d70`. The demo uses fictional inventory and browser-local storage. Role selection requires no account or credentials.

## Try the workflow

1. Choose **Administrator** to explore restaurant settings and the catalogue.
2. Switch to **Manager**, open **Main Bar**, and assign it to **Demo Employee**.
3. Switch to **Employee**, start the count, enter quantities, and submit. Count **Cellar** as well. A saved zero and an uncounted item are distinct.
4. Switch to **Manager**, review and approve both sections, and finalise the month. Open **Reports** and select **Load** to compare against fictional previous-month counts and export CSV.
5. Select **Reset demo** to restore the sample inventory.

Use fictional values only. Demo roles simulate the app's permissions in the browser. They provide no security boundary, and browser storage is specific to the browser and site origin.

## Build and verify

```sh
npm ci
npm run build
npm test
```

The build produces static files in `docs/`. The browser test uses Chromium and serves the build through request interception at a simulated HTTPS Pages subpath. Set `CHROMIUM_PATH` if Chromium is installed somewhere other than `/usr/bin/chromium`.

## GitHub Pages

After owner approval, create the separate public repository `saga00-design/mestizo-inventory-demo`, push this repository there, and configure Pages to publish from its `main` branch and `/docs` folder. GitHub Pages exposes the site and all bundled assets publicly. The site uses no backend, external product lookup or paid service.
