import { expect, LOGGED_OUT, test } from '@fixtures';
import { PASSWORD, USERS } from '@data/users';

// The "glitchy" users exist to practise handling flaky and broken behaviour.
// Tests marked test.fail() assert the *correct* behaviour and are expected to fail:
// they document known defects and will start "unexpectedly passing" when a bug is fixed.
test.use({ storageState: LOGGED_OUT });

test.describe('problem_user', { tag: '@regression' }, () => {
  test.beforeEach(async ({ loginPage }) => {
    await loginPage.goto();
    await loginPage.login(USERS.problem, PASSWORD);
  });

  test('every plant shows its own image', async ({ inventoryPage }) => {
    test.fail(true, 'Known defect: all plants display the same wilted image');

    const sources = await inventoryPage.images.evaluateAll((imgs) => imgs.map((i) => (i as HTMLImageElement).src));
    expect(new Set(sources).size).toBe(sources.length);
  });

  test('sorting by price works', async ({ inventoryPage }) => {
    test.fail(true, 'Known defect: sorting is ignored');

    await inventoryPage.sortBy('lohi');
    const prices = await inventoryPage.allPrices();
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
  });

  test('every plant can be added to the cart', async ({ inventoryPage }) => {
    test.fail(true, 'Known defect: some add-to-cart buttons do nothing');

    await inventoryPage.addToCart('snake-plant');
    await expect(inventoryPage.cartBadge).toHaveText('1');
  });

  test('the last name field accepts input', async ({ checkoutPage }) => {
    test.fail(true, 'Known defect: last name field swallows input');

    await checkoutPage.gotoStepOne();
    await checkoutPage.lastName.fill('Gully');
    await expect(checkoutPage.lastName).toHaveValue('Gully');
  });
});

test.describe('error_user', { tag: '@regression' }, () => {
  test.beforeEach(async ({ loginPage }) => {
    await loginPage.goto();
    await loginPage.login(USERS.error, PASSWORD);
  });

  test('sorting raises a JavaScript alert (handle the dialog)', async ({ page, inventoryPage }) => {
    // An alert blocks the page until it is handled, so register the handler *before* the action
    // that triggers it (awaiting the action first would deadlock).
    let dialogType = '';
    let dialogMessage = '';
    page.once('dialog', async (dialog) => {
      dialogType = dialog.type();
      dialogMessage = dialog.message();
      await dialog.accept();
    });

    await inventoryPage.sortBy('hilo');

    expect(dialogType).toBe('alert');
    expect(dialogMessage).toContain('Sorting is broken');
  });

  test('finishing an order shows an error and keeps the cart', async ({ page, inventoryPage, cartPage, checkoutPage }) => {
    await inventoryPage.addToCart('snake-plant');
    await inventoryPage.openCart();
    await cartPage.checkout();
    await checkoutPage.fillShipping({ firstName: 'Fern', lastName: 'Gully', postalCode: '40202' });
    await checkoutPage.continue();
    await checkoutPage.finish();

    await expect(checkoutPage.error).toContainText('Something went wrong placing your order');
    await expect(page).toHaveURL(/checkout-step-two\.html/);
  });
});

test.describe('performance_glitch_user', { tag: '@regression' }, () => {
  test('login is slow but eventually succeeds', async ({ page, loginPage }) => {
    await loginPage.goto();

    const start = Date.now();
    await loginPage.login(USERS.performanceGlitch, PASSWORD);
    await expect(page).toHaveURL(/inventory\.html/);
    const elapsed = Date.now() - start;

    expect(elapsed).toBeGreaterThan(2500);
  });
});

test.describe('visual_user', { tag: '@regression' }, () => {
  test('layout shifts on every load (why pixel snapshots are flaky here)', async ({ page, loginPage, inventoryPage }) => {
    await loginPage.goto();
    await loginPage.login(USERS.visual, PASSWORD);

    const transform = () => inventoryPage.cartLink.evaluate((el) => (el as HTMLElement).style.transform);
    const first = await transform();
    await page.reload();
    const second = await transform();

    expect(first).toMatch(/translate/);
    expect(second).toMatch(/translate/);
  });
});
