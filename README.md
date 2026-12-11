# Trivista Labs website

The public website of Trivista Labs (Pvt) Ltd, live at [trivistalabs.io](https://trivistalabs.io), and the small API behind its contact form.

| Folder | What it is | Where it runs |
| --- | --- | --- |
| [`frontend/`](frontend/) | Static site built with [Astro](https://astro.build), with React only for the contact form | GitHub Pages, deployed on every push to `main` |
| [`backend/`](backend/) | Express API that emails contact form enquiries to the team | Render |

## Working on the site

You need Node.js 22.12 or newer.

```bash
cd frontend
npm install
npm run dev          # http://localhost:4321, with draft projects visible
```

The contact form posts to the production API by default. To work against a local API instead, copy `frontend/.env.example` to `frontend/.env` and set `PUBLIC_CONTACT_API_URL=http://localhost:5000`, then start the backend (below).

| Command (in `frontend/`) | What it does |
| --- | --- |
| `npm run dev` | Development server with drafts shown |
| `npm run build` | Production build into `dist/` (drafts excluded) |
| `npm run preview` | Serves the production build |
| `npm run check` | Type checks the project |
| `npm test` | Unit tests (Vitest) |
| `npm run lint` | ESLint, including the React hooks rules |
| `npm run test:e2e` | Builds, then runs the browser tests: layout at six widths, navigation, the contact form, a JavaScript budget and WCAG 2.2 AA checks. Stop any running `npm run preview` first, because Astro allows one preview server per project. |
| `npm run assets -- --source <folder>` | Rebuilds the founder portraits from the original photos |
| `npm run icons` | Rebuilds the favicons and app icons from the vector mark in `src/data/brand.ts` |

### Where content lives

| To change | Edit |
| --- | --- |
| Company facts: email, address, social links, legal name | `frontend/src/data/site.ts` |
| Capabilities | `frontend/src/data/capabilities.ts` |
| Founders | `frontend/src/data/founders.ts` and the photos in `frontend/src/assets/founders/` |
| "How we build" stages | `frontend/src/data/process.ts` |
| Engineering principles and the facts about this site | `frontend/src/data/principles.ts` |
| Projects and case studies | One Markdown file per project in `frontend/src/content/work/` |
| Job openings | One Markdown file per open role in `frontend/src/content/jobs/` (see "Adding a job") |
| Careers values and hiring areas | `frontend/src/data/careers.ts` |
| Privacy Policy and Terms | `frontend/src/pages/privacy.astro` and `terms.astro` |
| DMCA badge in the footer | `dmcaProtectionId` in `frontend/src/data/site.ts`. The image must load from `images.dmca.com`, which the Content-Security-Policy allows, because that request is what prompts DMCA to verify the page. DMCA's helper script is not needed, because the page address it adds to the link is added at build time; adding the script would break the Content-Security-Policy and the site's "only outside script" claim |

### Adding a project

Create `frontend/src/content/work/<project>.md`. The fields are checked when the site builds (see `src/content.config.ts`):

```yaml
---
title: Project name
summary: One or two sentences on what it is and who it is for.
category: Booking system
capability: business-systems   # products, business-systems, hardware-iot or infrastructure
status: live                   # live, in-development, internal or completed
url: https://example.com       # optional public link
cover: ./images/project.png    # optional screenshot, kept next to the file
coverAlt: The booking calendar for a single branch
screen: ./images/project-phone.png  # optional phone screenshot, shown in front of the cover
screenAlt: The booking screen on a phone
caseStudy: true                # true gives the project its own page under /work/
draft: false                   # drafts never reach the live site
---

## Context
...
```

Only publish verified facts, and name clients only with their permission. Draft entries show in `npm run dev` and in builds made with `PUBLIC_SHOW_DRAFTS=true`, with a checklist of what is still missing.

### Adding a job

The careers page lists the open roles in `frontend/src/content/jobs/`, one Markdown file per role. With none open, it shows its "No open positions right now" state, with general applications by email to `careers@trivistalabs.lk`. Nothing else needs to change when a role opens or closes.

Create `frontend/src/content/jobs/<role>.md`. The file name becomes the address, for example `/careers/software-engineer/`:

```yaml
---
title: Software Engineer
department: Engineering
type: full-time            # full-time, part-time, contract or internship
arrangement: hybrid        # on-site, hybrid or remote
location: Colombo, Sri Lanka
summary: One or two sentences on the role, shown in the list. Up to 240 characters.
responsibilities:
  - What the person will do
requirements:
  - What they need to have
niceToHave:                # optional
  - What would help
status: open               # open or closed
posted: 2026-01-15
closes: 2026-02-28         # optional; the role leaves the site after this day, at the next build
---

The overview of the role, in a paragraph or two.
```

Only roles with `status: open` get a page, a place in the sitemap and JobPosting data for search engines. To take a role down, set `status: closed` or delete the file, then deploy. Because the site is static, a closing date takes effect at the next build. Never add a role that is not really open, even as a placeholder.

While there are no files, the build warns that the `jobs` collection is empty. That is expected.

### Design system

Colours, type scale, spacing, radii, depth and motion are CSS custom properties in `frontend/src/styles/tokens.css`. Components use the tokens instead of fixed values. The palette is warm ivory with charcoal and Trivista teal. Bright teal (`--teal`) is for graphics and dark sections; text links on light backgrounds use `--teal-ink`, because bright teal on ivory is too low in contrast to read.

The visual language is written down in [`frontend/DESIGN.md`](frontend/DESIGN.md) ("Trivista UI DNA"): the 60-degree cut, the tri-band, the isometric lattice, band-shaped buttons and motion by purpose, all taken from the geometry of the mark. `frontend/src/styles/depth.css` implements it: cut frames (`.tv-frame`, `.tv-cut`), dark surfaces (`.surface-dark`), the lattice (`.tech-grid`), buttons and the reveal variants. Read it before adding a page or component.

#### 3D and motion

- **The 3D scenes** (the capability stack in the home hero, the site plan behind inner page headers) are drawn by a small renderer in `frontend/src/lib/scene.ts`, with the scenes defined in `frontend/src/lib/scenes.ts`. The same code draws a still SVG at build time, which is what people see without JavaScript, with reduced motion, with Save-Data on, or on low-memory devices. `frontend/src/scripts/scene.ts` replaces it with a live canvas. That script loads only on pages with a scene, pauses when the scene is off screen, and stops animating on devices that can't draw a frame within budget, keeping a still frame that follows the scroll.
- **The capability drawings** reuse the hero's plates, so the same objects appear in the hero, the home page and the Capabilities page.
- **The Trivista mark** in `frontend/src/data/brand.ts` is traced from the original artwork as vector faces. `PenroseMark.astro` separates its three bands in depth.
- **Motion** lives in `frontend/src/scripts/motion.ts`: reveals, the pointer-lit panels and tilts, and the live measurements in the "Evidence" panel. None of it runs with reduced motion, and content is never hidden unless it starts off screen.

#### Christmas theme

Each year from 1 December to 6 January the site wears a Christmas edition: a frosted charcoal header with icicles and a hat on the logo, fairy lights, baubles, a tree, gifts and a passing sleigh in the hero, snow on buttons and cards, Santa beside the mark in the closing panel, a snowbank at the footer, falling snow, and a greeting that can be dismissed. It sits over the normal site and changes none of it. Everything belongs to `frontend/src/christmas/`, and is set in `theme.ts` there:

| Setting | What it does |
| --- | --- |
| `CHRISTMAS_THEME` | The master switch. `false` removes the theme from every page, whatever the date: no markup, stylesheet, script or image of it is loaded. |
| `SEASON` | `{ from: "12-01", until: "01-06" }`: the days it shows, both included, every year. |
| `NAVBAR` | `"dark"` for the frosted charcoal header, or `"ivory"` to keep the site's own light header under the icicles and hat. |

**To switch it off**, set `CHRISTMAS_THEME` to `false`, commit and deploy. Left on, it stops by itself on 7 January and returns on 1 December.

How it works:

- **Dates.** A small inline script (`season.ts`, placed by `Greeting.astro`) checks the visitor's own date before the page is first painted. In season it sets `data-christmas` on `<html>`, with the year the season leads into, which the greeting shows. Every style is keyed on that attribute, so out of season nothing applies and no decoration is downloaded. `BaseLayout` adds its hash to the content security policy.
- **The greeting** remembers that it was dismissed in `localStorage`, with the season's year, so it returns the next season. The Privacy Policy says so. Dismissing it leaves the rest of the theme on.
- **Placing.** Components carry one line each, such as `<Christmas at="hero" />`, and `Decoration.astro` says what each place shows. Decorations are `aria-hidden`, ignore clicks, and are positioned over the page, so they never change its layout. Photographs, product screenshots and forms stand in front of the snow.
- **Motion** is about 20 CSS animations of `transform` and `opacity`, with no script per frame, because the hero's 3D drawing measures its own frame time and stops on a slow page. Snow is five tiled sheets in four depths, not single flakes; the lights twinkle as four layers, one per colour. Nothing moves for the first three seconds (`--christmas-start` in `base.css`), and the snow is not prepared until then, so the theme never competes with the page as it loads. Keep `:has()` and bare `*` selectors out of its styles: they made phones restyle the whole page many times while opening it. Browsers pause the animations in hidden tabs. Phones drop the nearest snow and show fewer, smaller objects. A device too slow for the 3D drawing, or a visitor who asks for reduced motion, sees still decorations without the snow or the sleigh.
- **The flat drawings** (icicles, lights, snow caps, pines, sleigh, frost, snow) are SVG files written by `frontend/scripts/christmas/`: change a drawing there and run `npm run christmas`.
- **The objects** (Santa, tree, gifts, baubles, hat, pine branch) are original 3D models in `frontend/scripts/christmas/render.py`. To change one, render it with [Blender](https://www.blender.org/) 4.5 as the top of that file explains, then run `npm run christmas:images -- <folder of renders>`. Blender is not needed to build the site.

### Keeping the site's claims true

The home page lists facts about this website, such as how much JavaScript it ships, in `frontend/src/data/principles.ts`. Visitors can check them in their browser, so they must stay accurate:

- A browser test in `tests/e2e/site.spec.ts` fails if the home page ships 10 KB or more of its own compressed JavaScript. The 3D drawing is most of it, and loads only on pages that have one. Google Analytics is not counted in that figure, and the fact says so. `tests/e2e/christmas.spec.ts` checks the same limit with the Christmas theme's inline script counted too.
- If you change analytics, cookies or third-party scripts, update those facts, the Privacy Policy and the Content-Security-Policy together.
- Capability, project and founder copy should only state what the founders have confirmed.

## Contact API

```bash
cd backend
cp .env.example .env   # then fill in the Resend or Gmail settings
npm install
npm run dev            # http://localhost:5000
npm test
```

The API sends email through [Resend](https://resend.com) when `RESEND_API_KEY` is set, and through Gmail otherwise. Render's plan blocks outgoing SMTP, which is how Gmail sending works, so on Render it must use Resend, which sends over HTTPS. Gmail still works for local development.

| Variable | Required | Purpose |
| --- | --- | --- |
| `RESEND_API_KEY` | On Render | A Resend API key with permission to send |
| `MAIL_FROM` | With Resend | The address enquiries are sent from, on a domain verified in Resend, such as `website@trivistalabs.lk` |
| `CONTACT_TO` | With Resend | Where enquiries go. With Gmail, defaults to `EMAIL_USER` |
| `EMAIL_USER` | For Gmail | Gmail account the API sends from |
| `EMAIL_PASS` | For Gmail | A Google app password for that account |
| `CORS_ORIGINS` | No | Comma-separated browser origins allowed to call the API |
| `TRUST_PROXY_HOPS` | No | Proxies in front of the API. Defaults to 1, which suits Render |

`POST /api/contact` accepts `name`, `email`, `message` and optionally `company`, `projectType` and `timeline`. Every field is validated and HTML-escaped before it reaches the email. Each visitor can send 5 messages per 15 minutes, with IPv6 addresses grouped by /56 so one allocation counts as one visitor, and the API accepts at most 60 messages an hour in total, so a flood cannot use up the email service's sending quota. A hidden `contact_ref` field catches automated senders: the API answers them as if it worked and sends nothing. `GET /api/health` reports that the service is up; the contact page calls it on load so the server is awake by the time someone submits.

After deploying the API to Render, check that the rate limit sees real visitor addresses: send a few test messages from two different networks and confirm they are limited separately. If every visitor shares one limit, Render has more than one proxy in front of the app; increase `TRUST_PROXY_HOPS`.

## Deployment

- **Website:** every push to `main` runs `.github/workflows/deploy.yml`, which type checks, runs the unit tests, builds, runs the browser and accessibility tests, and publishes `frontend/dist` to GitHub Pages under the domain in `CNAME`. If any check fails, nothing is published and the live site stays as it was.
- **Checks:** pull requests and other branches run `.github/workflows/ci.yml`: API tests and a dependency audit, type check, unit tests, lint, the production and draft-preview builds, and the browser and accessibility tests.
- **API:** deployed on Render from the `backend/` folder. Set the environment variables above in the Render dashboard.

### Security headers

The site sets a strict Content-Security-Policy in every page's `<meta>` tag, with hashes for each inline script and style. GitHub Pages cannot send other security headers, such as HSTS, X-Frame-Options and Referrer-Policy. `frontend/public/_headers` already defines them for hosts that support it (Cloudflare Pages, Netlify), so moving hosts is enough to switch them on.

### Analytics

The site uses Google Analytics 4, measurement ID `G-Y8H2QNC50C` (`site.googleAnalyticsId` in `frontend/src/data/site.ts`).

- It loads only on trivistalabs.io, after the page has loaded (`frontend/src/lib/googleAnalytics.ts`). Local copies, previews and the tests never send anything.
- Consent is set before anything is measured: advertising features are off everywhere, and in the EEA, the UK and Switzerland analytics cookies are off too, so those visits are counted without cookies. There is no cookie banner. To measure those visitors with cookies, add a consent banner that grants `analytics_storage`.
- Events: page views, plus the clicks marked with `data-track` in the markup and the contact form being sent, named for GA, for example `start_a_project_clicked`, `email_clicked`, `cv_email_clicked`, `map_clicked`, `linkedin_clicked` and `contact_form_sent`. Clicks carry a `location` parameter saying where on the site they happened; `contact_form_sent` carries the chosen `projectType`.
- The Content-Security-Policy in `frontend/astro.config.mjs` allows Google's tag script and its measurement hosts. A browser test serves the build as trivistalabs.io to check the tag loads, runs and sets consent first.
