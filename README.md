# AnimeVerse

Free, static-deployable anime and manga discovery, tracking, streaming (English & Hindi Sub/Dub), live release schedule, community, and analytics platform.

## Deploying to GitHub Pages (HTML, JS & CSS)

1. Push this repository to GitHub on the `main` branch.
2. In **Repository Settings → Pages**, set **Source** to **GitHub Actions**.
3. The included workflow (`.github/workflows/deploy-pages.yml`) automatically runs `npm run build` and deploys the compiled static HTML, JS, and CSS files from `dist/`.

## Hosting on a Private DNS / Custom Domain

AnimeVerse uses relative asset paths (`base: './'`) and hash routing (`#/discover`, `#/schedule`, etc.), so it runs cleanly under any private DNS zone, internal intranet hostname, or custom domain without server-side URL rewrites.

1. Copy `public/CNAME.example` to `public/CNAME` and replace the hostname with your custom/private domain (e.g., `animeverse.yourdomain.com`).
2. Create a `CNAME` DNS record pointing your hostname to `<your-github-username>.github.io` (or point your internal private DNS A/CNAME record to your static web host serving `dist/`).
3. In Firebase Console (**Authentication → Settings → Authorized domains**), add your GitHub Pages domain and/or private DNS domain so Google Sign-In works seamlessly on that domain.
