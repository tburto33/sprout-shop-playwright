import { test as base, expect } from '@playwright/test';
import * as uiHelpers from '@helpers/ui-helpers';
import { CartPage } from '@pages/CartPage';
import { CheckoutPage } from '@pages/CheckoutPage';
import { InventoryPage } from '@pages/InventoryPage';
import { LoginPage } from '@pages/LoginPage';

type Fixtures = {
  // Pages
  loginPage: LoginPage;
  inventoryPage: InventoryPage;
  cartPage: CartPage;
  checkoutPage: CheckoutPage;
  // Helpers
  ui: typeof uiHelpers;
};

// Import { test, expect } from '@fixtures' instead of '@playwright/test'
// to get the page objects and UI helpers injected into every test.
export const test = base.extend<Fixtures>({
  loginPage: async ({ page }, use) => use(new LoginPage(page)),
  inventoryPage: async ({ page }, use) => use(new InventoryPage(page)),
  cartPage: async ({ page }, use) => use(new CartPage(page)),
  checkoutPage: async ({ page }, use) => use(new CheckoutPage(page)),
  ui: async ({}, use) => use(uiHelpers),
});

export { expect };

// Use in specs that must start logged out (the project default is a logged-in session).
export const LOGGED_OUT = { cookies: [], origins: [] };
