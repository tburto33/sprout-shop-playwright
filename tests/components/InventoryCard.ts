import { type Locator } from '@playwright/test';

/**
 * Component object for a single plant card on the inventory page.
 * Scoped to one card's root, so every locator only matches inside that card.
 */
export class InventoryCard {
  readonly root: Locator;
  readonly name: Locator;
  readonly description: Locator;
  readonly price: Locator;
  readonly image: Locator;
  readonly addToCartButton: Locator;
  readonly removeButton: Locator;

  constructor(root: Locator) {
    this.root = root;
    this.name = root.getByTestId('inventory-item-name');
    this.description = root.getByTestId('inventory-item-desc');
    this.price = root.getByTestId('inventory-item-price');
    this.image = root.getByTestId('inventory-item-img');
    this.addToCartButton = root.getByRole('button', { name: 'Add to cart' });
    this.removeButton = root.getByRole('button', { name: 'Remove' });
  }

  /** True once the browser has actually decoded the image (not just rendered an <img>). */
  async imageLoaded(): Promise<boolean> {
    return this.image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0);
  }
}
