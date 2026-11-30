// Sprout Shop: a tiny houseplant store built as a practice target for UI test automation.
// Every meaningful element carries a data-test attribute (Playwright: testIdAttribute = 'data-test').
(function () {
  'use strict';

  const PASSWORD = 'leafy_pass';
  const TAX_RATE = 0.08;
  const PERFORMANCE_DELAY_MS = 3000;
  const ACCEPTED_USERS = [
    'standard_user',
    'locked_out_user',
    'problem_user',
    'performance_glitch_user',
    'error_user',
    'visual_user',
  ];

  const products = window.SPROUT_PRODUCTS;
  const page = document.body.dataset.page;
  const app = document.getElementById('app');

  // ---------- helpers ----------
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const money = (n) => `$${n.toFixed(2)}`;
  const esc = (s) =>
    String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const byId = (id) => products.find((p) => p.id === id);

  const getCookie = (name) => {
    const hit = document.cookie.split('; ').find((c) => c.startsWith(name + '='));
    return hit ? decodeURIComponent(hit.split('=')[1]) : null;
  };
  const setCookie = (name, value) => {
    document.cookie = `${name}=${encodeURIComponent(value)}; path=/; SameSite=Lax`;
  };
  const clearCookie = (name) => {
    document.cookie = `${name}=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT`;
  };

  const user = () => getCookie('session-username');
  const isUser = (name) => user() === name;

  const readCart = () => {
    try {
      const v = JSON.parse(localStorage.getItem('cart-contents') || '[]');
      return Array.isArray(v) ? v : [];
    } catch {
      return [];
    }
  };
  const writeCart = (ids) => localStorage.setItem('cart-contents', JSON.stringify(ids));

  // ---------- user-specific behaviour (the "glitchy" users) ----------
  function addToCart(id) {
    if (isUser('problem_user') && id % 2 === 1) return; // silently ignored
    const cart = readCart();
    if (!cart.includes(id)) writeCart([...cart, id]);
  }
  function removeFromCart(id) {
    if (isUser('error_user') && id % 2 === 0) return; // silently ignored
    writeCart(readCart().filter((x) => x !== id));
  }
  const imageFor = (p) => window.sproutImage(p, isUser('problem_user') ? 'wilted' : 'normal');

  function applyVisualGlitches() {
    if (!isUser('visual_user')) return;
    const rnd = (n) => Math.round((Math.random() * 2 - 1) * n);
    $$('.btn, .cart-link, .sort-select, .item-price').forEach((el) => {
      el.style.transform = `translate(${rnd(14)}px, ${rnd(10)}px)`;
    });
    $$('.item-img').forEach((img) => {
      img.style.transform = `rotate(${rnd(6)}deg)`;
    });
  }

  function logout() {
    clearCookie('session-username');
    sessionStorage.removeItem('checkout-info');
    location.href = '/';
  }

  // ---------- shared layout ----------
  function layout({ title, body, sort = false }) {
    const count = readCart().length;
    const sortHtml = sort
      ? `<select class="sort-select" data-test="product-sort-container" aria-label="Sort plants">
           ${[
             ['az', 'Name (A to Z)'],
             ['za', 'Name (Z to A)'],
             ['lohi', 'Price (low to high)'],
             ['hilo', 'Price (high to low)'],
           ]
             .map(([v, l]) => `<option value="${v}"${v === sortMode ? ' selected' : ''}>${l}</option>`)
             .join('')}
         </select>`
      : '';
    return `
      <div class="wrapper" data-test="page-wrapper">
        <header class="header" data-test="primary-header">
          <div class="header-left">
            <button class="icon-btn" data-test="open-menu" aria-label="Open menu">☰</button>
            <a class="logo" href="/inventory.html" data-test="logo">🪴 Sprout Shop</a>
          </div>
          <a class="cart-link" href="/cart.html" data-test="shopping-cart-link" aria-label="Shopping cart">
            🛒${count ? `<span class="cart-badge" data-test="shopping-cart-badge">${count}</span>` : ''}
          </a>
        </header>
        <div class="menu-overlay" data-test="menu-overlay"></div>
        <nav class="menu" data-test="menu" aria-hidden="true">
          <button class="icon-btn menu-close" data-test="close-menu" aria-label="Close menu">✕</button>
          <a href="/inventory.html" data-test="inventory-sidebar-link">All Plants</a>
          <a href="#" data-test="logout-sidebar-link">Logout</a>
          <a href="#" data-test="reset-sidebar-link">Reset App State</a>
        </nav>
        <div class="subheader">
          <span class="title" data-test="title">${title}</span>
          ${sortHtml}
        </div>
        <main class="content">${body}</main>
        <footer class="footer" data-test="footer">
          <span data-test="footer-copy">© 2026 Sprout Shop. A practice site for test automation. No real plants were harmed.</span>
        </footer>
      </div>`;
  }

  function mount(opts, bindPage) {
    app.innerHTML = layout(opts);
    bindShell();
    if (bindPage) bindPage();
    applyVisualGlitches();
  }

  function bindShell() {
    const setMenu = (open) => {
      $('.menu').classList.toggle('open', open);
      $('.menu').setAttribute('aria-hidden', String(!open));
      $('.menu-overlay').classList.toggle('open', open);
    };
    $('[data-test="open-menu"]').addEventListener('click', () => setMenu(true));
    $('[data-test="close-menu"]').addEventListener('click', () => setMenu(false));
    $('[data-test="menu-overlay"]').addEventListener('click', () => setMenu(false));
    $('[data-test="logout-sidebar-link"]').addEventListener('click', (e) => {
      e.preventDefault();
      logout();
    });
    $('[data-test="reset-sidebar-link"]').addEventListener('click', (e) => {
      e.preventDefault();
      writeCart([]);
      renderers[page]();
    });
  }

  function errorHtml(msg) {
    return `<div class="error-message-container" data-test="error-container">
      <h3 data-test="error">${esc(msg)}</h3>
      <button type="button" class="error-button" data-test="error-button" aria-label="Dismiss error">✕</button>
    </div>`;
  }

  function showError(slot, msg, inputs = []) {
    slot.innerHTML = errorHtml(msg);
    inputs.forEach((i) => i.classList.add('input-error'));
    $('[data-test="error-button"]', slot).addEventListener('click', () => {
      slot.innerHTML = '';
      inputs.forEach((i) => i.classList.remove('input-error'));
    });
  }

  // ---------- login ----------
  function renderLogin() {
    const flash = sessionStorage.getItem('login-error');
    sessionStorage.removeItem('login-error');

    app.innerHTML = `
      <div class="login-wrapper" data-test="login-container">
        <div class="login-logo">🪴 Sprout Shop</div>
        <div class="login-card">
          <form id="login-form" novalidate>
            <div id="error-slot">${flash ? errorHtml(flash) : ''}</div>
            <input class="input" type="text" data-test="username" placeholder="Username" autocapitalize="none" autocomplete="off">
            <input class="input" type="password" data-test="password" placeholder="Password" autocomplete="off">
            <input class="btn btn-primary btn-block" type="submit" data-test="login-button" value="Login">
          </form>
        </div>
        <div class="credentials" data-test="login-credentials">
          <h4>Accepted usernames are:</h4>
          ${ACCEPTED_USERS.map((u) => `<div>${u}</div>`).join('')}
        </div>
        <div class="credentials" data-test="login-password">
          <h4>Password for all users:</h4>
          <div>${PASSWORD}</div>
        </div>
      </div>`;

    const slot = $('#error-slot');
    const username = $('[data-test="username"]');
    const password = $('[data-test="password"]');

    const dismiss = $('[data-test="error-button"]', slot);
    if (dismiss) dismiss.addEventListener('click', () => (slot.innerHTML = ''));

    $('#login-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const u = username.value.trim();
      const p = password.value;
      const fail = (msg, inputs) => showError(slot, msg, inputs);

      if (!u) return fail('Wilted: Username is required', [username, password]);
      if (!p) return fail('Wilted: Password is required', [username, password]);
      if (!ACCEPTED_USERS.includes(u) || p !== PASSWORD) {
        return fail('Wilted: Username and password do not match any user in this service', [username, password]);
      }
      if (u === 'locked_out_user') return fail('Wilted: Sorry, this user has been locked out.', [username, password]);

      const go = () => {
        setCookie('session-username', u);
        location.href = '/inventory.html';
      };
      if (u === 'performance_glitch_user') setTimeout(go, PERFORMANCE_DELAY_MS);
      else go();
    });
  }

  // ---------- inventory ----------
  let sortMode = 'az';

  function sortedProducts() {
    const list = [...products];
    if (isUser('problem_user')) return list; // sorting is "broken" for this user
    const sorters = {
      az: (a, b) => a.name.localeCompare(b.name),
      za: (a, b) => b.name.localeCompare(a.name),
      lohi: (a, b) => a.price - b.price,
      hilo: (a, b) => b.price - a.price,
    };
    return list.sort(sorters[sortMode]);
  }

  function itemCard(p) {
    const inCart = readCart().includes(p.id);
    const href = `/inventory-item.html?id=${p.id}`;
    return `
      <div class="inventory_item" data-test="inventory-item">
        <a href="${href}" data-test="item-${p.id}-img-link">
          <img class="item-img" data-test="inventory-item-img" src="${imageFor(p)}" alt="${esc(p.name)}">
        </a>
        <div class="item-body">
          <a href="${href}" data-test="item-${p.id}-title-link">
            <div class="item-name" data-test="inventory-item-name">${esc(p.name)}</div>
          </a>
          <div class="item-desc" data-test="inventory-item-desc">${esc(p.desc)}</div>
          <div class="item-footer">
            <div class="item-price" data-test="inventory-item-price">${money(p.price)}</div>
            <button class="btn ${inCart ? 'btn-secondary' : 'btn-primary'}" data-id="${p.id}"
              data-test="${inCart ? 'remove' : 'add-to-cart'}-${p.slug}">${inCart ? 'Remove' : 'Add to cart'}</button>
          </div>
        </div>
      </div>`;
  }

  function bindCartButtons(rerender) {
    $$('button[data-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number(btn.dataset.id);
        if (readCart().includes(id)) removeFromCart(id);
        else addToCart(id);
        rerender();
      });
    });
  }

  function renderInventory() {
    mount(
      {
        title: 'Plants',
        sort: true,
        body: `<div class="inventory_list" data-test="inventory-list">${sortedProducts().map(itemCard).join('')}</div>`,
      },
      () => {
        bindCartButtons(renderInventory);
        $('[data-test="product-sort-container"]').addEventListener('change', (e) => {
          if (isUser('error_user')) {
            e.target.value = sortMode;
            alert('Sorting is broken! This error has been triggered.');
            return;
          }
          sortMode = e.target.value;
          renderInventory();
        });
      }
    );
  }

  // ---------- item detail ----------
  function renderItem() {
    const id = Number(new URLSearchParams(location.search).get('id'));
    const p = byId(id);
    const back = `<button class="btn btn-secondary back" data-test="back-to-products">← Back to plants</button>`;
    const bindBack = () =>
      $('[data-test="back-to-products"]').addEventListener('click', () => (location.href = '/inventory.html'));

    if (!p) {
      mount(
        { title: 'Plant', body: `${back}<p class="not-found" data-test="item-not-found">Plant not found.</p>` },
        bindBack
      );
      return;
    }
    const inCart = readCart().includes(p.id);
    mount(
      {
        title: 'Plant',
        body: `${back}
          <div class="detail" data-test="inventory-item">
            <img class="detail-img" data-test="inventory-item-img" src="${imageFor(p)}" alt="${esc(p.name)}">
            <div class="detail-body">
              <div class="item-name" data-test="inventory-item-name">${esc(p.name)}</div>
              <div class="item-desc" data-test="inventory-item-desc">${esc(p.desc)}</div>
              <div class="item-price" data-test="inventory-item-price">${money(p.price)}</div>
              <button class="btn ${inCart ? 'btn-secondary' : 'btn-primary'}" data-id="${p.id}"
                data-test="${inCart ? 'remove' : 'add-to-cart'}-${p.slug}">${inCart ? 'Remove' : 'Add to cart'}</button>
            </div>
          </div>`,
      },
      () => {
        bindBack();
        bindCartButtons(renderItem);
      }
    );
  }

  // ---------- cart ----------
  function renderCart() {
    const items = readCart().map(byId).filter(Boolean);
    mount(
      {
        title: 'Your Cart',
        body: `
          <div class="cart-list" data-test="cart-list">
            <div class="cart-labels"><span>QTY</span><span>Description</span></div>
            ${items
              .map(
                (p) => `
              <div class="cart_item" data-test="cart-item">
                <div class="cart-qty" data-test="item-quantity">1</div>
                <div class="item-body">
                  <a href="/inventory-item.html?id=${p.id}"><div class="item-name" data-test="inventory-item-name">${esc(p.name)}</div></a>
                  <div class="item-desc" data-test="inventory-item-desc">${esc(p.desc)}</div>
                  <div class="item-footer">
                    <div class="item-price" data-test="inventory-item-price">${money(p.price)}</div>
                    <button class="btn btn-secondary" data-id="${p.id}" data-test="remove-${p.slug}">Remove</button>
                  </div>
                </div>
              </div>`
              )
              .join('')}
          </div>
          <div class="actions">
            <button class="btn btn-secondary" data-test="continue-shopping">Continue Shopping</button>
            <button class="btn btn-primary" data-test="checkout">Checkout</button>
          </div>`,
      },
      () => {
        bindCartButtons(renderCart);
        $('[data-test="continue-shopping"]').addEventListener('click', () => (location.href = '/inventory.html'));
        $('[data-test="checkout"]').addEventListener('click', () => (location.href = '/checkout-step-one.html'));
      }
    );
  }

  // ---------- checkout: step one ----------
  function renderCheckoutOne() {
    mount(
      {
        title: 'Checkout: Your Information',
        body: `
          <form id="checkout-form" class="form-card" novalidate>
            <div id="error-slot"></div>
            <input class="input" type="text" data-test="firstName" placeholder="First Name" autocomplete="off">
            <input class="input" type="text" data-test="lastName" placeholder="Last Name" autocomplete="off">
            <input class="input" type="text" data-test="postalCode" placeholder="Zip/Postal Code" autocomplete="off">
            <div class="actions">
              <button type="button" class="btn btn-secondary" data-test="cancel">Cancel</button>
              <input type="submit" class="btn btn-primary" data-test="continue" value="Continue">
            </div>
          </form>`,
      },
      () => {
        const first = $('[data-test="firstName"]');
        const last = $('[data-test="lastName"]');
        const zip = $('[data-test="postalCode"]');
        const slot = $('#error-slot');

        if (isUser('problem_user')) last.addEventListener('input', () => (last.value = '')); // swallows input

        $('[data-test="cancel"]').addEventListener('click', () => (location.href = '/cart.html'));
        $('#checkout-form').addEventListener('submit', (e) => {
          e.preventDefault();
          const info = { first: first.value.trim(), last: last.value.trim(), zip: zip.value.trim() };
          if (!info.first) return showError(slot, 'Wilted: First Name is required', [first]);
          if (!info.last) return showError(slot, 'Wilted: Last Name is required', [last]);
          if (!info.zip) return showError(slot, 'Wilted: Postal Code is required', [zip]);
          sessionStorage.setItem('checkout-info', JSON.stringify(info));
          location.href = '/checkout-step-two.html';
        });
      }
    );
  }

  // ---------- checkout: step two ----------
  function renderCheckoutTwo() {
    if (!sessionStorage.getItem('checkout-info')) {
      location.replace('/checkout-step-one.html');
      return;
    }
    const items = readCart().map(byId).filter(Boolean);
    const subtotal = items.reduce((sum, p) => sum + p.price, 0);
    const tax = Math.round(subtotal * TAX_RATE * 100) / 100;
    const total = subtotal + tax;

    mount(
      {
        title: 'Checkout: Overview',
        body: `
          <div id="error-slot"></div>
          <div class="cart-list" data-test="cart-list">
            <div class="cart-labels"><span>QTY</span><span>Description</span></div>
            ${items
              .map(
                (p) => `
              <div class="cart_item" data-test="cart-item">
                <div class="cart-qty" data-test="item-quantity">1</div>
                <div class="item-body">
                  <div class="item-name" data-test="inventory-item-name">${esc(p.name)}</div>
                  <div class="item-desc" data-test="inventory-item-desc">${esc(p.desc)}</div>
                  <div class="item-price" data-test="inventory-item-price">${money(p.price)}</div>
                </div>
              </div>`
              )
              .join('')}
          </div>
          <div class="summary" data-test="checkout-summary">
            <div class="summary-label">Payment Information:</div>
            <div class="summary-value" data-test="payment-info-value">Greenhouse Card #31337</div>
            <div class="summary-label">Shipping Information:</div>
            <div class="summary-value" data-test="shipping-info-value">Free Courier Delivery</div>
            <div class="summary-label">Price Total</div>
            <div class="summary-line" data-test="subtotal-label">Item total: ${money(subtotal)}</div>
            <div class="summary-line" data-test="tax-label">Tax: ${money(tax)}</div>
            <div class="summary-total" data-test="total-label">Total: ${money(total)}</div>
          </div>
          <div class="actions">
            <button class="btn btn-secondary" data-test="cancel">Cancel</button>
            <button class="btn btn-primary" data-test="finish">Finish</button>
          </div>`,
      },
      () => {
        const slot = $('#error-slot');
        $('[data-test="cancel"]').addEventListener('click', () => (location.href = '/inventory.html'));
        $('[data-test="finish"]').addEventListener('click', () => {
          if (isUser('error_user')) {
            showError(slot, 'Wilted: Something went wrong placing your order. Please try again.');
            return;
          }
          writeCart([]);
          sessionStorage.removeItem('checkout-info');
          location.href = '/checkout-complete.html';
        });
      }
    );
  }

  // ---------- checkout: complete ----------
  function renderComplete() {
    mount(
      {
        title: 'Checkout: Complete!',
        body: `
          <div class="complete" data-test="checkout-complete-container">
            <div class="complete-emoji" aria-hidden="true">🌱</div>
            <h2 data-test="complete-header">Thank you for your order!</h2>
            <p data-test="complete-text">Your plants are on their way. Please don't forget to water them.</p>
            <button class="btn btn-primary" data-test="back-to-products">Back Home</button>
          </div>`,
      },
      () => {
        $('[data-test="back-to-products"]').addEventListener('click', () => (location.href = '/inventory.html'));
      }
    );
  }

  const renderers = {
    login: renderLogin,
    inventory: renderInventory,
    item: renderItem,
    cart: renderCart,
    'checkout-one': renderCheckoutOne,
    'checkout-two': renderCheckoutTwo,
    'checkout-complete': renderComplete,
  };

  // ---------- boot ----------
  if (page !== 'login' && !user()) {
    sessionStorage.setItem(
      'login-error',
      `Wilted: You can only access '${location.pathname}' when you are logged in.`
    );
    location.replace('/');
    return;
  }
  renderers[page]();
})();
