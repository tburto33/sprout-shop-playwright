import { expect, test } from '@fixtures';
import { bySlug } from '@data/products';

test.describe('Cart', { tag: '@regression' }, () => {
  test.beforeEach(async ({ inventoryPage }) => {
    await inventoryPage.goto();
    await inventoryPage.resetAppState(); // each test starts from an empty cart
  });

  test('shows the plants that were added', async ({ inventoryPage, cartPage }) => {
    await inventoryPage.addToCart('snake-plant');
    await inventoryPage.addToCart('peace-lily');
    await inventoryPage.openCart();

    await expect(cartPage.title).toHaveText('Your Cart');
    await expect(cartPage.items).toHaveCount(2);
    await expect(cartPage.names).toHaveText([bySlug('snake-plant').name, bySlug('peace-lily').name]);
  });

  test('can remove a plant from the cart', async ({ inventoryPage, cartPage }) => {
    await inventoryPage.addToCart('snake-plant');
    await inventoryPage.addToCart('zz-plant');
    await inventoryPage.openCart();

    await cartPage.remove('snake-plant');

    await expect(cartPage.items).toHaveCount(1);
    await expect(cartPage.names).toHaveText(bySlug('zz-plant').name);
    await expect(inventoryPage.cartBadge).toHaveText('1');
  });

  test('cart contents survive a page reload', async ({ page, inventoryPage, cartPage }) => {
    await inventoryPage.addToCart('golden-pothos');
    await inventoryPage.openCart();

    await page.reload();

    await expect(cartPage.items).toHaveCount(1);
  });

  test('Continue Shopping returns to the inventory', async ({ page, inventoryPage, cartPage }) => {
    await inventoryPage.openCart();
    await cartPage.continueShoppingButton.click();

    await expect(page).toHaveURL(/inventory\.html/);
  });

  test('an empty cart renders no items', async ({ inventoryPage, cartPage }) => {
    await inventoryPage.openCart();

    await expect(cartPage.items).toHaveCount(0);
  });
});
