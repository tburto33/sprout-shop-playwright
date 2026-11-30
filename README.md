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

Like SauceDemo, elements use a `data-test` attribute. The Playwright config sets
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
  login.spec.ts        data-driven negative cases, redirects, logout
  inventory.spec.ts    landing state, per-plant card details, sorting, cart badge, detail page
  cart.spec.ts         add/remove, persistence across reload
  checkout.spec.ts     end-to-end with computed totals, validation, cancel paths
  users.spec.ts        glitchy users: dialogs, slow login, test.fail() for known defects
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

## Ideas to extend it (good portfolio material)

- Visual regression with `toHaveScreenshot()` (and see why `visual_user` breaks it)
- Accessibility checks with `@axe-core/playwright`
- API-level setup, or network mocking with `page.route()`
- Dockerfile + compose to run site and tests together (DevOps angle)
- Sharding and a merged blob report in CI
- Allure or Playwright trace artifacts published from CI
- Add a bug flag (e.g. `?bug=tax`) to the app and write tests that catch it

## Notes

Cart state lives in `localStorage` (`cart-contents`), the session in a `session-username` cookie,
and checkout info in `sessionStorage`. Nothing leaves your machine.
