import { expect, test } from '@fixtures';
import { PLANTS, money } from '@data/products';

test.describe('Inventory', { tag: '@regression' }, () => {
  test.beforeEach(async ({ inventoryPage }) => {
    await inventoryPage.goto();
  });

  test('controls and catalog are visible and usable on landing', { tag: '@smoke' }, async ({ inventoryPage: ip, ui }) => {
    await ui.multiVisAndEnabledCheck([ip.cartLink, ip.menuButton, ip.sortSelect]);
    await expect(ip.items).toHaveCount(PLANTS.length);
    // Default sort is name A to Z
    await expect(ip.names).toHaveText(PLANTS.map((p) => p.name).sort((a, b) => a.localeCompare(b)));
  });

  for (const plant of PLANTS) {
    test(`product card shows the correct details: ${plant.name}`, async ({ inventoryPage: ip }) => {
      const card = ip.card(plant.name);

      await expect(card.root).toHaveCount(1);
      await expect.soft(card.name).toHaveText(plant.name);
      await expect.soft(card.price).toHaveText(money(plant.price));
      await expect.soft(card.description).toHaveText(plant.description);
      await expect.soft(card.image).toHaveAttribute('alt', plant.imageAlt);
      expect.soft(await card.imageLoaded(), `Image failed to load for ${plant.name}`).toBe(true);
      await expect.soft(card.addToCartButton).toBeEnabled();
      await expect.soft(card.removeButton).toBeHidden();
    });
  }

  test('every plant has its own image', async ({ inventoryPage: ip }) => {
    const sources = await ip.images.evaluateAll((imgs) => imgs.map((i) => (i as HTMLImageElement).src));
    expect(new Set(sources).size).toBe(PLANTS.length);
  });

  test.describe('sorting', () => {
    test('defaults to name A to Z', async ({ inventoryPage }) => {
      const names = await inventoryPage.allNames();
      expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    });

    test('Name (Z to A)', async ({ inventoryPage }) => {
      await inventoryPage.sortBy('za');

      const names = await inventoryPage.allNames();
      expect(names).toEqual([...names].sort((a, b) => b.localeCompare(a)));
    });

    test('Price (low to high)', async ({ inventoryPage }) => {
      await inventoryPage.sortBy('lohi');

      const prices = await inventoryPage.allPrices();
      expect(prices).toEqual([...prices].sort((a, b) => a - b));
    });

    test('Price (high to low)', async ({ inventoryPage }) => {
      await inventoryPage.sortBy('hilo');

      const prices = await inventoryPage.allPrices();
      expect(prices).toEqual([...prices].sort((a, b) => b - a));
    });
  });

  test('adding a plant updates the button and cart badge', async ({ inventoryPage }) => {
    await inventoryPage.addToCart('snake-plant');

    await expect(inventoryPage.removeButton('snake-plant')).toBeVisible();
    await expect(inventoryPage.addButton('snake-plant')).toBeHidden();
    await expect(inventoryPage.cartBadge).toHaveText('1');
  });

  test('removing a plant clears the badge', async ({ inventoryPage }) => {
    await inventoryPage.addToCart('snake-plant');
    await inventoryPage.removeFromCart('snake-plant');

    await expect(inventoryPage.addButton('snake-plant')).toBeVisible();
    await expect(inventoryPage.cartBadge).toHaveCount(0);
  });

  test('badge counts multiple plants', async ({ inventoryPage }) => {
    for (const slug of ['snake-plant', 'zz-plant', 'peace-lily']) {
      await inventoryPage.addToCart(slug);
    }

    await expect(inventoryPage.cartBadge).toHaveText('3');
  });

  test('"Reset App State" empties the cart', async ({ inventoryPage }) => {
    await inventoryPage.addToCart('golden-pothos');
    await inventoryPage.resetAppState();

    await expect(inventoryPage.cartBadge).toHaveCount(0);
    await expect(inventoryPage.addButton('golden-pothos')).toBeVisible();
  });

  test('opens the plant detail page', async ({ page, inventoryPage }) => {
    await inventoryPage.openItem('Monstera Deliciosa');

    await expect(page).toHaveURL(/inventory-item\.html\?id=0/);
    await expect(page.getByTestId('inventory-item-name')).toHaveText('Monstera Deliciosa');
    await expect(page.getByTestId('inventory-item-price')).toHaveText('$34.99');

    await page.getByTestId('add-to-cart-monstera-deliciosa').click();
    await expect(inventoryPage.cartBadge).toHaveText('1');

    await page.getByTestId('back-to-products').click();
    await expect(page).toHaveURL(/inventory\.html/);
    await expect(inventoryPage.removeButton('monstera-deliciosa')).toBeVisible();
  });

  test('shows a friendly message for an unknown plant', async ({ page }) => {
    await page.goto('/inventory-item.html?id=999');

    await expect(page.getByTestId('item-not-found')).toBeVisible();
  });
});
