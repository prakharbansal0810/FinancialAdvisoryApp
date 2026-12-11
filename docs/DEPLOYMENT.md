# Deploying Meridian

**Current production:** <https://prakharbansal0810.github.io/FinancialAdvisoryApp/> on GitHub Pages ([option A](#option-a-github-pages)). Every push to `main` redeploys it.

Meridian is a static site. Deploying it means putting the contents of the `app/` folder behind HTTPS. There is no build step, no backend, no database, no environment variables and no secrets.

| | |
|---|---|
| **What to publish** | the `app/` folder (publish directory `app`, no build command) |
| **Size** | about 1.5 MB, 0.7 MB gzipped (`data/stocks.js` is most of it: 1.1 MB, 0.58 MB gzipped) |
| **Network calls after load** | none: the app never calls an API |
| **Must be served over** | HTTPS (or `http://localhost`); passcodes use the Web Crypto API, which needs a secure context |
| **Works under a sub-path** | yes: all paths are relative and routing uses the URL hash, so `https://user.github.io/FinancialAdvisoryApp/` works (tested) |

## Before you launch

- [ ] **Data licence.** The snapshot comes from Yahoo Finance via `yfinance`, intended for personal use. Switch to a licensed provider before a public or commercial launch.
- [ ] **Regulation.** Check whether presenting personalised recommendations needs registration where you operate (for example SEBI in India). Keep the disclaimer visible.
- [ ] **Fresh data.** Check the "data as of" date shown in the app; refresh if it is more than a few weeks old ([runbook](#refreshing-data-in-production)).
- [ ] **Checks pass.** `bash verify/run_all.sh` and the 28 browser tests in `tests/engine.test.html`.
- [ ] **Smoke test** the deployed URL ([checklist](#post-deploy-smoke-test)).

---

## Option A: GitHub Pages

Free, and the quickest first launch. A workflow is included at `.github/workflows/pages.yml`: every push to `main` publishes `app/`.

1. Push the repository to GitHub.
2. Open **Settings → Pages**. Under **Build and deployment → Source**, choose **GitHub Actions**.
3. Push to `main` (or run the workflow from the **Actions** tab). When it finishes, the site is at
   `https://<your-username>.github.io/FinancialAdvisoryApp/`. For this repository that is <https://prakharbansal0810.github.io/FinancialAdvisoryApp/>.

   To check a deploy from the command line: `gh run list --workflow pages.yml --limit 1`.
4. Optional custom domain: **Settings → Pages → Custom domain**, add a `CNAME` record at your DNS provider, then tick **Enforce HTTPS**.

Limit: GitHub Pages cannot set response headers, so the [security headers](#security-headers) below are not applied. If you need them, use option B or C, or put Cloudflare in front of Pages.

## Option B: Netlify, Cloudflare Pages or Vercel

Connect the GitHub repository and use:

| Setting | Value |
|---|---|
| Build command | *(leave empty)* |
| Publish / output directory | `app` |
| Framework preset | None / Other |

Add the security headers:

**Netlify** (`netlify.toml` at the repository root)

```toml
[build]
  publish = "app"

[[headers]]
  for = "/*"
  [headers.values]
    Content-Security-Policy = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
    X-Content-Type-Options = "nosniff"
    Referrer-Policy = "no-referrer"
    Permissions-Policy = "camera=(), microphone=(), geolocation=()"
    Cache-Control = "no-cache"
```

**Cloudflare Pages**: create `app/_headers` with the same values in this form:

```
/*
  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Cache-Control: no-cache
```

**Vercel** (`vercel.json` at the repository root)

```json
{
  "outputDirectory": "app",
  "headers": [
    {
      "source": "/(.*)",
      "headers": [
        { "key": "Content-Security-Policy", "value": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'" },
        { "key": "X-Content-Type-Options", "value": "nosniff" },
        { "key": "Referrer-Policy", "value": "no-referrer" },
        { "key": "Cache-Control", "value": "no-cache" }
      ]
    }
  ]
}
```

All three hosts provide HTTPS, gzip/Brotli compression and a CDN by default, and add custom domains from their dashboards.

## Option C: Docker and nginx

For your own server, VPS or Kubernetes cluster. The image is the `app/` folder on a non-root nginx (`deploy/Dockerfile`, `deploy/nginx.conf`).

```bash
docker build -f deploy/Dockerfile -t meridian:latest .
docker run -d --name meridian -p 8080:8080 --restart unless-stopped meridian:latest
# open http://localhost:8080
```

Put a TLS-terminating proxy (Caddy, Traefik, nginx or a cloud load balancer) in front for HTTPS. With Caddy, for example:

```
meridian.example.com {
    reverse_proxy localhost:8080
}
```

> These Docker and nginx files have not been run in the environment where they were written (Docker was not installed there). Build and smoke-test them once before relying on them.

---

## Security headers

| Header | Why |
|---|---|
| `Content-Security-Policy` | Allows only this site's own scripts, blocks inline scripts, plugins, framing and any outside connection. The app makes no outside requests, so nothing legitimate is blocked. |
| `X-Content-Type-Options: nosniff` | Stops browsers guessing file types. |
| `Referrer-Policy: no-referrer` | Sends no referrer when users follow links out. |
| `Cache-Control: no-cache` | Files are revalidated each visit (see [caching](#caching-and-compression)). |

`style-src` keeps `'unsafe-inline'` because the app sets inline `style` attributes on charts and layout. Scripts are strict: the app has no inline scripts or event-handler attributes, and this policy was tested against every screen (overview, plan, explore, goals, tools, profile), the exports and the error screen, with no violations.

If you add a feature, keep scripts in `.js` files and avoid `onclick="…"` attributes, or the policy will block them.

## Caching and compression

The files have no content hashes in their names (`data/stocks.js`), so a long cache lifetime would keep serving an old data snapshot after a refresh. Use `Cache-Control: no-cache`: browsers reuse their copy but check for changes first, so repeat visits cost a few small `304` responses instead of a 0.6 MB download. Turn on gzip or Brotli (all hosts above do by default; `deploy/nginx.conf` does).

## Refreshing data in production

The market snapshot is a set of generated files in `app/data/`. To refresh:

```bash
python3 -m venv .venv && .venv/bin/pip install -r pipeline/requirements.txt
.venv/bin/python pipeline/build_data.py         # about 20–30 minutes; needs internet
# optional, keeps the model panels consistent with the new data:
.venv/bin/pip install -r requirements-lab.txt
.venv/bin/python ml/forecast.py && .venv/bin/python ml/calibrate.py
bash verify/run_all.sh                          # sanity checks
git add app/data && git commit -m "Refresh market data" && git push
```

Pushing to `main` redeploys on options A and B. For option C, rebuild and restart the container. The "data as of" date in the app's sidebar confirms the new snapshot is live. A weekly or monthly refresh suits a planning tool.

## Releasing and rolling back

- **Release:** merge to `main`. The site updates in about a minute.
- **Roll back:** `git revert <bad-commit> && git push`, or redeploy the previous commit from your host's dashboard (Netlify, Vercel and Cloudflare keep every deploy and can restore one in a click). For Docker, run the previous image tag.
- Tag releases (`git tag v1.0.0`) and, for Docker, build with the same tag (`meridian:1.0.0`).

## Operations

- **Monitoring:** a free uptime check on the home page (UptimeRobot, Better Stack or your host's own) is enough.
- **Privacy:** the app collects nothing, but any static host keeps standard access logs (IP, URL, time). Mention that in your privacy notice if you publish one. Do not add analytics without updating it.
- **User data and backups:** plans live in each user's browser. Users back up with *Profile → Export backup*; there is nothing for you to back up server-side.
- **Cost:** options A and B are free at this scale; option C costs one small VPS.

## Post-deploy smoke test

1. The home page loads over HTTPS with no console errors.
2. **See a sample plan** opens the Overview with a "data as of" date you expect.
3. Visit My plan, Explore, Goals and Tools; open a stock's detail drawer.
4. Export Excel and LaTeX from My plan; both files download.
5. Create an account with a passcode, sign out and sign back in (confirms the secure-context crypto works on the real domain).
6. Check response headers: `curl -sI https://your-site/ | grep -i -E 'content-security|nosniff|cache-control'`.
7. Check the site on a phone-width screen.

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| Blank page, 404s for `js/…` or `data/…` | The wrong folder is published. Publish `app/`, not the repository root. |
| Directory listing instead of the app | A server was started at the repository root. Use `--directory app`. |
| "Passcodes need a secure page" | The site is on plain `http://` (not localhost). Serve it over HTTPS. |
| Old data after a refresh | A long `Cache-Control` is in place. Use `no-cache`, or purge the CDN. |
| Layout or buttons broken only behind a proxy | The proxy is rewriting or stripping files; make sure `.js` is served as `text/javascript` and `nosniff` is not blocking a wrong type. |
| Console error "violates the following Content Security Policy" | A new inline script or `on…=` attribute was added. Move it into a `.js` file. |
