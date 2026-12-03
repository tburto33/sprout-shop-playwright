import { expect, test } from '@fixtures';
import { TAX_RATE, bySlug, money } from '@data/products';

const SHIPPING = { firstName: 'Fern', lastName: 'Gully', postalCode: '40202' };

test.describe('Checkout', { tag: '@regression' }, () => {
  test.beforeEach(async ({ inventoryPage }) => {
    await inventoryPage.goto();
    await inventoryPage.resetAppState();
  });

  test('completes an order end to end with correct totals', { tag: '@smoke' }, async ({ page, inventoryPage, cartPage, checkoutPage }) => {
    const slugs = ['monstera-deliciosa', 'snake-plant'];
    for (const slug of slugs) await inventoryPage.addToCart(slug);
    const subtotal = slugs.reduce((sum, s) => sum + bySlug(s).price, 0);
    const tax = Math.round(subtotal * TAX_RATE * 100) / 100;

    await inventoryPage.openCart();
    await cartPage.checkout();
    await expect(checkoutPage.title).toHaveText('Checkout: Your Information');
    await checkoutPage.fillShipping(SHIPPING);
    await checkoutPage.continue();

    await expect(page).toHaveURL(/checkout-step-two\.html/);
    await expect(checkoutPage.items).toHaveCount(slugs.length);
    await expect(checkoutPage.subtotal).toHaveText(`Item total: ${money(subtotal)}`);
    await expect(checkoutPage.tax).toHaveText(`Tax: ${money(tax)}`);
    await expect(checkoutPage.total).toHaveText(`Total: ${money(subtotal + tax)}`);

    await checkoutPage.finish();

    await expect(page).toHaveURL(/checkout-complete\.html/);
    await expect(checkoutPage.completeHeader).toHaveText('Thank you for your order!');
    await expect(inventoryPage.cartBadge).toHaveCount(0);

    await checkoutPage.backHomeButton.click();
    await expect(page).toHaveURL(/inventory\.html/);
  });

  const missingFields = [
    { field: 'firstName', values: { ...SHIPPING, firstName: '' }, message: 'Wilted: First Name is required' },
    { field: 'lastName', values: { ...SHIPPING, lastName: '' }, message: 'Wilted: Last Name is required' },
    { field: 'postalCode', values: { ...SHIPPING, postalCode: '' }, message: 'Wilted: Postal Code is required' },
  ];

  for (const { field, values, message } of missingFields) {
    test(`validates a missing ${field}`, async ({ page, checkoutPage }) => {
      await checkoutPage.gotoStepOne();
      await checkoutPage.fillShipping(values);
      await checkoutPage.continue();

      await expect(checkoutPage.error).toHaveText(message);
      await expect(page).toHaveURL(/checkout-step-one\.html/);
    });
  }

  test('Cancel on step one returns to the cart', async ({ page, checkoutPage }) => {
    await checkoutPage.gotoStepOne();
    await checkoutPage.cancelButton.click();

    await expect(page).toHaveURL(/cart\.html/);
  });

  test('Cancel on the overview returns to the inventory without clearing the cart', async ({
    page,
    inventoryPage,
    checkoutPage,
  }) => {
    await inventoryPage.addToCart('zz-plant');
    await checkoutPage.gotoStepOne();
    await checkoutPage.fillShipping(SHIPPING);
    await checkoutPage.continue();

    await checkoutPage.cancelButton.click();

    await expect(page).toHaveURL(/inventory\.html/);
    await expect(inventoryPage.cartBadge).toHaveText('1');
  });

  test('the overview page requires step one first', async ({ page }) => {
    await page.goto('/checkout-step-two.html');

    await expect(page).toHaveURL(/checkout-step-one\.html/);
  });
});
