// Product catalog + tiny SVG "photo" generator (no external image requests).
(function () {
  const products = [
    {
      id: 0, slug: 'monstera-deliciosa', name: 'Monstera Deliciosa', price: 34.99,
      desc: 'The famous split-leaf beauty. Loves bright, indirect light and a good misting.',
      leaves: 7, spread: 62, len: 150, width: 38, color: '#2f8f4e', color2: '#3aa35e',
    },
    {
      id: 1, slug: 'snake-plant', name: 'Snake Plant', price: 24.99,
      desc: 'Nearly indestructible. Tolerates low light and forgetful waterers.',
      leaves: 5, spread: 22, len: 190, width: 20, color: '#3d7a4a', color2: '#8fb04a',
    },
    {
      id: 2, slug: 'golden-pothos', name: 'Golden Pothos', price: 17.99,
      desc: 'A trailing classic with golden-flecked leaves. Perfect for shelves and hanging pots.',
      leaves: 9, spread: 80, len: 110, width: 26, color: '#4c9a50', color2: '#c8c34a',
    },
    {
      id: 3, slug: 'fiddle-leaf-fig', name: 'Fiddle Leaf Fig', price: 59.99,
      desc: 'A dramatic statement tree with big, violin-shaped leaves. Dislikes being moved.',
      leaves: 6, spread: 48, len: 140, width: 44, color: '#2a7a3c', color2: '#368a48',
    },
    {
      id: 4, slug: 'zz-plant', name: 'ZZ Plant', price: 29.99,
      desc: 'Glossy, drought-tolerant and happy in almost any corner of your home.',
      leaves: 8, spread: 40, len: 150, width: 22, color: '#1f6b3a', color2: '#2c8450',
    },
    {
      id: 5, slug: 'peace-lily', name: 'Peace Lily', price: 27.99,
      desc: 'Elegant dark foliage that droops dramatically when thirsty, then bounces right back.',
      leaves: 6, spread: 55, len: 130, width: 30, color: '#2d7d46', color2: '#3b9a5f',
    },
  ];

  function potMarkup() {
    return (
      '<path d="M140 300 L260 300 L246 372 L154 372 Z" fill="#c8643c"/>' +
      '<rect x="130" y="286" width="140" height="20" rx="5" fill="#b5532f"/>'
    );
  }

  function healthyLeaves(p) {
    let out = '';
    for (let i = 0; i < p.leaves; i++) {
      const t = p.leaves === 1 ? 0 : (i / (p.leaves - 1)) * 2 - 1;
      const angle = Math.round(t * p.spread);
      const len = Math.round(p.len * (1 - Math.abs(t) * 0.25));
      out +=
        `<ellipse cx="200" cy="${290 - len / 2}" rx="${p.width}" ry="${len / 2}" ` +
        `fill="${i % 2 ? p.color2 : p.color}" transform="rotate(${angle} 200 290)"/>`;
    }
    return out;
  }

  function wiltedLeaves() {
    return (
      '<path d="M200 290 C200 230 170 200 140 230" stroke="#7a5a2e" stroke-width="8" fill="none" stroke-linecap="round"/>' +
      '<ellipse cx="132" cy="244" rx="16" ry="34" fill="#8a6a3a" transform="rotate(35 132 244)"/>' +
      '<path d="M205 290 C215 240 250 225 268 258" stroke="#7a5a2e" stroke-width="8" fill="none" stroke-linecap="round"/>' +
      '<ellipse cx="272" cy="268" rx="14" ry="30" fill="#8a6a3a" transform="rotate(-30 272 268)"/>'
    );
  }

  // mode: 'normal' | 'wilted'
  window.sproutImage = function (product, mode) {
    const leaves = mode === 'wilted' ? wiltedLeaves() : healthyLeaves(product);
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">' +
      '<rect width="400" height="400" fill="#eef5ea"/>' +
      leaves + potMarkup() +
      '</svg>';
    return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
  };

  window.SPROUT_PRODUCTS = products;
})();
