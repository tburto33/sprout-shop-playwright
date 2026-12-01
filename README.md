[![Playwright Tests](https://github.com/tburto33/sprout-shop-playwright/actions/workflows/playwright.yml/badge.svg)](https://github.com/tburto33/sprout-shop-playwright/actions/workflows/playwright.yml)
[![Latest test report](https://img.shields.io/badge/report-latest-2ea44f)](https://tburto33.github.io/sprout-shop-playwright/)

# 🪴 Sprout Shop

Most public demo sites either go down, change their DOM without warning, or hide the edge cases I actually want to test. I built this lightweight, zero-dependency houseplant shop (plain Node + static HTML/JS) to give my Playwright + TypeScript suite a fast, deterministic System Under Test I fully control, complete with intentional quirks for practicing real-world automation patterns.

From here I plan to expand upon the complexity of the local site to allow for richer testing and control. Roadmap items include:

- CI and Docker
- Runner Service with email reporting
- Backend and API testing
- AI Agents

Shoutout to [SauceDemo](https://www.saucedemo.com/) for the inspiration for this project.

## Quick start

```bash
npm install
npx playwright install        # downloads browsers (first time only)
npm start                     # site at http://localhost:3000
npm test                      # runs all tests (auto-starts the site if it isn't running)
npm run test:smoke            # only tests tagged @smoke
npm run test:ui               # Playwright UI mode
npm run report                # open the last HTML report
```

Requires Node 18+. To run in one browser only: `npm run test:chromium`.

## Docker

Runs the site and the full suite in containers. Only [Docker Desktop](https://www.docker.com/products/docker-desktop/) is required.

```bash
npm run docker:test           # build, start the site, run all tests
npm run docker:down           # remove the containers
```

The report is saved to `docker-results/playwright-report/index.html`.

## CI

GitHub Actions runs the suite on every pull request and push to `main`
([workflow](.github/workflows/playwright.yml)).

- **Sharding:** the tests are split across 3 parallel runners (`--shard=1/3`, `2/3`, `3/3`) using a job matrix.
- **One merged report:** each shard saves a `blob` report, and a final job merges them into a single HTML report.
- **Published report:** every push to `main` publishes the merged report to GitHub Pages:
  **[view the latest report](https://tburto33.github.io/sprout-shop-playwright/)**. PR runs keep the report
  as a downloadable artifact instead.
- **No wasted runs:** a new push to a PR cancels that PR's older, outdated run.

### Sharding: before and after

Median of several runs. "Wall-clock" is how long you wait for CI to finish.

| | Wall-clock | Test step only |
| --- | --- | --- |
| 1 runner (before, 2 runs) | 2:29 and 3:15 | 1:33 and 1:24
| 3 shards (after, 1 run (will update with more data)) | 1:43 for all shards, 2:22 with merge and deploy | 0:21/ 0:31/ 0:49 (slowest shard) |

Each shard repeats the same setup (checkout, `npm ci`, browser install, ~1–2 min), so on a suite this size
sharding mostly cuts the test step, not the fixed setup. It also uses more total runner minutes. The payoff
grows as the suite grows: the test step keeps shrinking with more shards while the setup cost stays the same.

## Pages

| Page | URL |
| --- | --- |
| Login | `/` |
| Plants (inventory + sorting) | `/inventory.html` |
| Plant detail | `/inventory-item.html?id=0` |
| Cart | `/cart.html` |
| Checkout: your information | `/checkout-step-one.html` |
| Checkout: overview | `/checkout-step-two.html` |
| Checkout: complete | `/checkout-complete.html` |

## Test users

Password for every user: `leafy_pass`

| Username | Behavior |
| --- | --- |
| `standard_user` | Everything works |
| `locked_out_user` | Login rejected with a lockout message |
| `problem_user` | Identical wilted images, sorting ignored, some add-to-cart buttons do nothing, last name field swallows input |
| `performance_glitch_user` | Login takes ~3 seconds |
| `error_user` | Sorting triggers a JS `alert`, some remove buttons do nothing, "Finish" fails with an error |
| `visual_user` | Buttons, prices, and images are randomly nudged on every load |

## Selectors

Elements use a `data-test` attribute. The Playwright config sets
`testIdAttribute: 'data-test'`, so use `page.getByTestId('login-button')`.

Examples: `username`, `password`, `login-button`, `error`, `inventory-item`, `inventory-item-name`,
`inventory-item-price`, `product-sort-container`, `add-to-cart-<slug>`, `remove-<slug>`,
`shopping-cart-link`, `shopping-cart-badge`, `checkout`, `firstName`, `lastName`, `postalCode`,
`continue`, `finish`, `subtotal-label`, `tax-label`, `total-label`, `complete-header`.
Slugs: `monstera-deliciosa`, `snake-plant`, `golden-pothos`, `fiddle-leaf-fig`, `zz-plant`, `peace-lily`.

## What's in the test suite

```
tests/
  auth.setup.ts        logs in once (via page objects), saves storageState for the other specs
  fixtures.ts          custom fixtures: page objects + the `ui` assertion helpers
  pages/               Page Object Model (Login, Inventory, Cart, Checkout)
  components/          component objects (InventoryCard, scoped to a single plant card)
  helpers/             reusable soft-assertion helpers (multiVisAndEnabledCheck, multiHiddenCheck, ...)
  data/                users and the expected catalog (independent test oracle)
```

Imports use TypeScript path aliases (`@fixtures`, `@pages/*`, `@components/*`, `@helpers/*`, `@data/*`),
so specs never reach for `../../` paths.

Techniques demonstrated: POM plus component objects, custom fixtures (pages and helpers), path aliases,
`storageState` auth reuse with a setup project, data-driven tests (one generated test per plant),
soft assertions, `@smoke` tagging, dialog handling, `test.fail()` for documented defects, cross-browser
projects, `webServer` config, env-driven config, and a GitHub Actions workflow.

## Configuration

Copy `.env.example` to `.env` to override `BASE_URL`, `PORT`, `TEST_USERNAME` or `TEST_PASSWORD`.
It is loaded with Node's built-in `process.loadEnvFile` (no `dotenv` dependency), and every value has a
default, so the suite runs with no `.env` at all.

Docker uses the same `.env`, except `BASE_URL`: in Docker the tests always target the site container.

## Notes

Cart state lives in `localStorage` (`cart-contents`), the session in a `session-username` cookie,
and checkout info in `sessionStorage`. Nothing leaves your machine.
