// Test oracle: what the catalog *should* contain, kept independent of the app's own source.
export interface Plant {
  slug: string;
  name: string;
  price: number;
  description: string;
  imageAlt: string;
}

export const PLANTS: Plant[] = [
  {
    slug: 'monstera-deliciosa',
    name: 'Monstera Deliciosa',
    price: 34.99,
    description: 'The famous split-leaf beauty. Loves bright, indirect light and a good misting.',
    imageAlt: 'Monstera Deliciosa',
  },
  {
    slug: 'snake-plant',
    name: 'Snake Plant',
    price: 24.99,
    description: 'Nearly indestructible. Tolerates low light and forgetful waterers.',
    imageAlt: 'Snake Plant',
  },
  {
    slug: 'golden-pothos',
    name: 'Golden Pothos',
    price: 17.99,
    description: 'A trailing classic with golden-flecked leaves. Perfect for shelves and hanging pots.',
    imageAlt: 'Golden Pothos',
  },
  {
    slug: 'fiddle-leaf-fig',
    name: 'Fiddle Leaf Fig',
    price: 59.99,
    description: 'A dramatic statement tree with big, violin-shaped leaves. Dislikes being moved.',
    imageAlt: 'Fiddle Leaf Fig',
  },
  {
    slug: 'zz-plant',
    name: 'ZZ Plant',
    price: 29.99,
    description: 'Glossy, drought-tolerant and happy in almost any corner of your home.',
    imageAlt: 'ZZ Plant',
  },
  {
    slug: 'peace-lily',
    name: 'Peace Lily',
    price: 27.99,
    description: 'Elegant dark foliage that droops dramatically when thirsty, then bounces right back.',
    imageAlt: 'Peace Lily',
  },
];

export const bySlug = (slug: string): Plant => {
  const plant = PLANTS.find((p) => p.slug === slug);
  if (!plant) throw new Error(`Unknown plant slug: ${slug}`);
  return plant;
};

export const money = (n: number) => `$${n.toFixed(2)}`;

export const TAX_RATE = 0.08;
