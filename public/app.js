import { api, json, esc as e, date, money } from './api.js';
import { shrink } from './images.js';
import {
  cards,
  image,
  options,
  pricing,
  field,
  contact,
  ticket,
  label,
  duration,
} from './views.js';

const app = document.querySelector('#app');
const header = document.querySelector('#header');
let user = null,
  config;
const kinds = { shows: 'show', spaces: 'space', artists: 'artist' };
function nav() {
  header.innerHTML = `<nav class="nav"><a class="brand" href="/">Korus</a><div class="nav-links"><a href="/shows">Shows</a><a href="/spaces">Spaces</a><a href="/artists">Artists</a><a href="/pricing">Pricing</a>${user?.role === 'visitor' ? '<a href="/saved">Saved</a>' : ''}${user?.role === 'lister' ? '<a href="/dashboard">Dashboard</a>' : ''}${user ? '<button class="link" id="logout">Log out</button>' : '<a href="/login">Log in</a><a class="button small" href="/signup">Sign up</a>'}</div></nav>`;
  document.querySelector('#logout')?.addEventListener('click', async () => {
    await api('/api/auth/logout', { method: 'POST' });
    user = null;
    nav();
    go('/');
  });
}
function go(path) {
  history.pushState({}, '', path);
  render();
  window.scrollTo(0, 0);
}
function alertError(container, error) {
  container.textContent = error.message;
}
function fieldErrors(form, error) {
  form.querySelectorAll('[data-error]').forEach((el) => {
    el.textContent = error.fields?.[el.dataset.error] || '';
  });
  alertError(form.querySelector('.form-error'), error);
}
function heading(title, text = '') {
  return `<div class="page-heading"><h1>${title}</h1>${text ? `<p>${text}</p>` : ''}</div>`;
}
async function home() {
  app.innerHTML = `<section class="hero"><div class="wrap hero-inner"><h1>What's on, where to stage it, who to call.</h1><form action="/shows" class="hero-search"><label for="home-search">Find a show</label><div class="search-line"><input id="home-search" name="q" placeholder="Search shows"><button>Search</button></div></form></div></section><div class="wrap"><section id="home-shows"><p>Loading shows…</p></section><section id="home-spaces"></section><section id="home-artists"></section></div><section class="ink-band"><div class="wrap"><h2>Put your work on Korus.</h2><p>List a show for ${money(config.fees.show)}, a space for ${money(config.fees.space)}, or an artist for ${money(config.fees.artist)}. Shows stay listed until the event date. Spaces and artists run for ${e(config.listing_days)} days.</p><a class="button" href="/signup?role=lister">Start listing</a></div></section>`;
  await Promise.all(
    Object.entries(kinds).map(async ([plural, kind]) => {
      const target = document.querySelector(`#home-${plural}`);
      try {
        const data = await api(`/api/listings?kind=${kind}`);
        target.innerHTML = `<div class="section-title"><h2>${plural[0].toUpperCase() + plural.slice(1)}</h2><a href="/${plural}">See all</a></div>${cards(data.items.slice(0, kind === 'artist' ? 4 : 4), kind)}`;
      } catch (err) {
        target.textContent = err.message;
      }
    }),
  );
}
async function browse(kind) {
  const p = new URLSearchParams(location.search);
  const get = (key) => p.get(key) || '';
  const title = kind === 'show' ? 'Shows' : kind === 'space' ? 'Spaces' : 'Artists';
  const cats = config.categories[kind];
  app.innerHTML = `<div class="wrap">${heading(title)}<form id="filters" class="filters"><div class="search-line"><label class="grow">Search<input name="q" value="${e(get('q'))}" placeholder="${kind === 'show' ? 'Name, group, location, contact or ticket' : 'Search ' + title.toLowerCase()}"></label><button>Search</button></div><div class="chips"><button type="button" data-category="" class="${!get('category') ? 'active' : ''}">All</button>${cats.map((c) => `<button type="button" data-category="${e(c.value)}" class="${get('category') === c.value ? 'active' : ''}">${e(c.label)}</button>`).join('')}</div><input type="hidden" name="category" value="${e(get('category'))}">${kind !== 'artist' ? `<details class="extra-filters" ${[...p.keys()].some((k) => ['name', 'organization', 'location', 'from', 'to', 'contact', 'ticket', 'min_area', 'max_area'].includes(k)) || matchMedia('(min-width: 701px)').matches ? 'open' : ''}><summary>Filters</summary><div class="filter-grid">${kind === 'show' ? field('name', 'Name', get('name')) + field('organization', 'Organization', get('organization')) : ''}${field('location', 'Location', get('location'))}${kind === 'show' ? field('from', 'From', get('from'), 'date') + field('to', 'To', get('to'), 'date') + field('contact', 'Contact', get('contact')) + field('ticket', 'Ticket', get('ticket')) : field('min_area', 'Minimum area (sq ft)', get('min_area'), 'number', 'min="0"') + field('max_area', 'Maximum area (sq ft)', get('max_area'), 'number', 'min="0"')}<button>Apply filters</button><a href="/${title.toLowerCase()}">Clear filters</a></div></details>` : ''}</form><div id="results" aria-live="polite">Loading listings…</div></div>`;
  const form = document.querySelector('#filters');
  const submit = () => {
    const params = new URLSearchParams();
    for (const [k, v] of new FormData(form)) if (v) params.set(k, v);
    go(`/${title.toLowerCase()}${params.size ? '?' + params : ''}`);
  };
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    submit();
  });
  form.querySelectorAll('[data-category]').forEach((b) =>
    b.addEventListener('click', () => {
      form.elements.category.value = b.dataset.category;
      submit();
    }),
  );
  try {
    const query = new URLSearchParams(p);
    query.set('kind', kind);
    const data = await api(`/api/listings?${query}`);
    const results = document.querySelector('#results');
    results.innerHTML = `<p>${data.total} ${data.total === 1 ? 'listing' : 'listings'}</p>${cards(data.items, kind)}${
      data.pages > 1
        ? `<div class="pagination">${Array.from({ length: data.pages }, (_, i) => {
            const q = new URLSearchParams(p);
            q.set('page', i + 1);
            return `<a ${data.page === i + 1 ? 'aria-current="page"' : ''} href="?${q}">${i + 1}</a>`;
          }).join('')}</div>`
        : ''
    }`;
  } catch (err) {
    document.querySelector('#results').textContent = err.message;
  }
}
async function listing(id) {
  const { listing: l } = await api(`/api/listings/${encodeURIComponent(id)}`);
  document.title = `${l.name} | Korus`;
  const facts = [
    ['Organization', l.organization],
    ['Date', date(l.date)],
    ['Time', l.time],
    ['Location', l.location],
    ['Area', l.area_sqft ? `${l.area_sqft} sq ft` : null],
    ['Category', label(l.category)],
    ['Contact', l.contact ? contact(l.contact) : null],
    ['Tickets', l.ticket ? ticket(l.ticket) : null],
    [
      'Map',
      l.map_url && /^https?:\/\//i.test(l.map_url)
        ? `<a href="${e(l.map_url)}" target="_blank" rel="noopener noreferrer">Open map</a>`
        : null,
    ],
  ];
  app.innerHTML = `<div class="wrap detail"><div>${image(l, 'detail-image')}${l.images?.length > 1 ? `<div class="gallery">${l.images.map((url, i) => `<button type="button" class="thumb" data-photo="${e(url)}" aria-label="Show photo ${i + 1}"><img src="${e(url)}" alt=""></button>`).join('')}</div>` : ''}</div><div><h1>${e(l.name)}</h1>${l.owned ? `<p class="status">${e(l.status)}${l.paid_until ? ` · ${l.kind === 'show' ? 'Listed until' : 'Paid until'} ${e(date(l.paid_until))}` : ''}</p><a href="/dashboard/edit/${e(l.id)}">Edit listing</a>` : user?.role === 'visitor' ? `<button id="save">${l.saved ? 'Remove from saved' : 'Save listing'}</button>` : !user ? `<a href="/login?next=/listing/${e(l.id)}">Log in to save</a>` : ''}<dl>${facts
    .filter(([, v]) => v)
    .map(
      ([k, v]) =>
        `<div><dt>${k}</dt><dd>${['Contact', 'Tickets', 'Map'].includes(k) ? v : e(v)}</dd></div>`,
    )
    .join(
      '',
    )}</dl>${l.description ? `<h2>About</h2><p class="description">${e(l.description)}</p>` : ''}<p id="save-error" role="alert"></p></div></div>`;
  app.querySelectorAll('[data-photo]').forEach((b) =>
    b.addEventListener('click', () => {
      app.querySelector('.detail-image').src = b.dataset.photo;
    }),
  );
  document.querySelector('#save')?.addEventListener('click', async (ev) => {
    try {
      await api(`/api/saved/${encodeURIComponent(id)}`, { method: l.saved ? 'DELETE' : 'PUT' });
      l.saved = !l.saved;
      ev.target.textContent = l.saved ? 'Remove from saved' : 'Save listing';
    } catch (err) {
      document.querySelector('#save-error').textContent = err.message;
    }
  });
}
function auth(signup) {
  const role = new URLSearchParams(location.search).get('role');
  app.innerHTML = `<div class="wrap narrow">${heading(signup ? 'Sign up' : 'Log in')}<form id="auth" novalidate>${signup ? `<fieldset><legend>I want to</legend><div class="role-choice"><label><input type="radio" name="role" value="visitor" ${role !== 'lister' ? 'checked' : ''}> Find and save listings</label><label><input type="radio" name="role" value="lister" ${role === 'lister' ? 'checked' : ''}> Create listings</label></div><span class="field-error" data-error="role"></span></fieldset>${field('name', 'Name')}` : ''}${field('email', 'Email', '', 'email', 'required autocomplete="email"')}${field('password', 'Password', '', 'password', `required minlength="8" autocomplete="${signup ? 'new-password' : 'current-password'}"`)}${signup ? '<p>Use at least 8 characters for your password.</p>' : ''}<p class="form-error" role="alert" aria-live="polite"></p><button>${signup ? 'Create account' : 'Log in'}</button></form><p>${signup ? 'Already have an account? <a href="/login">Log in</a>' : 'New to Korus? <a href="/signup">Sign up</a>'}</p></div>`;
  document.querySelector('#auth').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const form = ev.currentTarget;
    try {
      const result = await api(
        `/api/auth/${signup ? 'signup' : 'login'}`,
        json('POST', Object.fromEntries(new FormData(form))),
      );
      user = result.user;
      nav();
      const next = new URLSearchParams(location.search).get('next') || '';
      go(/^\/listing\/\d+$/.test(next) ? next : user.role === 'lister' ? '/dashboard' : '/shows');
    } catch (err) {
      fieldErrors(form, err);
    }
  });
}
async function collection(saved) {
  if (!user) {
    app.innerHTML = `<div class="wrap">${heading(saved ? 'Saved listings' : 'Dashboard')}<p>Please <a href="/login">log in</a> to continue.</p></div>`;
    return;
  }
  if ((saved && user.role !== 'visitor') || (!saved && user.role !== 'lister')) {
    app.innerHTML = '<div class="wrap"><p>This page is not available for your account.</p></div>';
    return;
  }
  const { items } = await api(saved ? '/api/saved' : '/api/my/listings');
  app.innerHTML = `<div class="wrap">${heading(saved ? 'Saved listings' : 'Your listings')}${saved ? (items.length ? `<div class="saved-list">${items.map((i) => cards([i], i.kind)).join('')}</div>` : '<p>No saved listings yet. <a href="/shows">Explore shows</a>.</p>') : `<div class="actions"><a class="button" href="/dashboard/new?kind=show">Add a show</a><a class="button secondary" href="/dashboard/new?kind=space">Add a space</a><a class="button secondary" href="/dashboard/new?kind=artist">Add an artist</a></div>${items.length ? `<div class="dashboard-list">${items.map((l) => `<article><div><h2><a href="/listing/${e(l.id)}">${e(l.name)}</a></h2><p>${e(l.kind)} · ${e(l.status)}${l.paid_until ? ` · ${l.kind === 'show' ? 'Listed until' : 'Paid until'} ${e(date(l.paid_until))}` : ''}</p></div><div class="actions"><a href="/dashboard/edit/${e(l.id)}">Edit</a>${l.kind === 'show' && l.status === 'live' ? '' : `<button class="link" data-pay="${e(l.id)}">${l.status === 'live' ? 'Renew' : 'Pay'}</button>`}<button class="link" data-delete="${e(l.id)}">Delete</button></div></article>`).join('')}</div>` : '<p>No listings yet. Choose a type above to get started.</p>'}`}<div id="pay-area" aria-live="polite"></div></div>`;
  app.querySelectorAll('[data-delete]').forEach((b) =>
    b.addEventListener('click', async () => {
      if (!confirm('Delete this listing?')) return;
      try {
        await api(`/api/listings/${encodeURIComponent(b.dataset.delete)}`, { method: 'DELETE' });
        collection(false);
      } catch (err) {
        document.querySelector('#pay-area').textContent = err.message;
      }
    }),
  );
  app
    .querySelectorAll('[data-pay]')
    .forEach((b) => b.addEventListener('click', () => payStep(b.dataset.pay)));
}
async function editor(id) {
  if (!user || user.role !== 'lister') {
    app.innerHTML =
      '<div class="wrap"><p>Log in with a lister account to create or edit a listing.</p><a href="/login">Log in</a> · <a href="/signup?role=lister">Sign up as a lister</a></div>';
    return;
  }
  const l = id
    ? (await api(`/api/listings/${encodeURIComponent(id)}`)).listing
    : { kind: new URLSearchParams(location.search).get('kind') || 'show' };
  if (!['show', 'space', 'artist'].includes(l.kind)) l.kind = 'show';
  const k = l.kind;
  app.innerHTML = `<div class="wrap narrow">${heading(`${id ? 'Edit' : 'Add'} ${k}`)}<form id="editor" novalidate><input type="hidden" name="kind" value="${k}">${field('name', 'Name *', l.name)}${k === 'show' ? field('organization', 'Organization *', l.organization) + field('date', 'Date *', l.date, 'date') + field('time', 'Time', l.time, 'time') : ''}${k !== 'artist' ? field('location', 'Location *', l.location) + field('map_url', `Map URL${k === 'show' ? ' *' : ''}`, l.map_url, 'url') : ''}${field('contact', 'Contact *', l.contact)}${k === 'show' ? field('ticket', 'Ticket URL or phone', l.ticket) : ''}<label>Category *<select name="category">${options(config.categories[k], l.category, 'Choose a category')}</select><span class="field-error" data-error="category"></span></label>${k === 'space' ? field('area_sqft', 'Area in square feet *', l.area_sqft, 'number', 'min="1" step="1"') : ''}<label>Images ${k === 'artist' ? '(optional, up to 1)' : k === 'show' ? '(1–2 required)' : '(4–5 required)'}<input type="file" name="images" accept="image/jpeg,image/png,image/webp" ${k !== 'artist' ? 'multiple' : ''}><span class="field-error" data-error="images"></span></label><p>JPEG, PNG or WebP. Large photos are made smaller before upload.${id ? ' Leave empty to keep current images.' : ''}</p><div id="previews" class="previews">${(l.images || []).map((src, i) => `<img src="${e(src)}" alt="Current image ${i + 1}">`).join('')}</div><label>Description<textarea name="description" rows="6">${e(l.description)}</textarea><span class="field-error" data-error="description"></span></label><p class="form-error" role="alert" aria-live="polite"></p><button>${id ? 'Save changes' : 'Continue to payment'}</button></form><div id="pay-area" aria-live="polite"></div></div>`;
  const form = document.querySelector('#editor');
  let urls = [];
  form.elements.images.addEventListener('change', () => {
    urls.forEach(URL.revokeObjectURL);
    urls = Array.from(form.elements.images.files, (f) => URL.createObjectURL(f));
    document.querySelector('#previews').innerHTML = urls
      .map((src, i) => `<img src="${e(src)}" alt="Selected image ${i + 1}">`)
      .join('');
  });
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const button = form.querySelector('button');
    button.disabled = true;
    try {
      const data = new FormData(form);
      data.delete('images');
      for (const photo of await Promise.all(Array.from(form.elements.images.files, shrink)))
        data.append('images', photo);
      const result = await api(id ? `/api/listings/${encodeURIComponent(id)}` : '/api/listings', {
        method: id ? 'PUT' : 'POST',
        body: data,
      });
      urls.forEach(URL.revokeObjectURL);
      if (id) go('/dashboard');
      else {
        form.remove();
        await payStep(result.listing.id);
      }
    } catch (err) {
      fieldErrors(form, err);
    } finally {
      button.disabled = false;
    }
  });
}
async function payStep(id) {
  const area = document.querySelector('#pay-area');
  area.innerHTML = '<p>Preparing payment…</p>';
  try {
    const { listing } = await api(`/api/listings/${encodeURIComponent(id)}`);
    area.innerHTML = `<div class="payment"><h2>Pay for ${e(listing.name)}</h2><p>${money(config.fees[listing.kind])} ${e(duration(listing.kind, config))}.</p><p>${config.payment_mode === 'demo' ? 'Demo payment: no money is taken.' : config.payment_mode === 'unavailable' ? 'Payments are currently unavailable.' : 'Pay securely with Razorpay.'}</p><button id="pay-now" ${config.payment_mode === 'unavailable' ? 'disabled' : ''}>${config.payment_mode === 'demo' ? 'Complete demo payment' : 'Continue to payment'}</button> <a href="/dashboard">Back to dashboard</a><p class="pay-error" role="alert"></p></div>`;
    area.scrollIntoView({ behavior: 'smooth', block: 'start' });
    area.querySelector('#pay-now').addEventListener('click', async (ev) => {
      const button = ev.currentTarget;
      button.disabled = true;
      try {
        const order = await api('/api/payments/order', json('POST', { listing_id: id }));
        if (order.mode === 'demo') {
          await api('/api/payments/verify', json('POST', { order_id: order.order_id, demo: true }));
          go('/dashboard');
          return;
        }
        if (order.mode !== 'razorpay') throw new Error('Payments are currently unavailable.');
        await loadCheckout();
        const checkout = new window.Razorpay({
          key: order.key_id,
          amount: order.amount,
          currency: order.currency,
          order_id: order.order_id,
          name: 'Korus',
          description: listing.name,
          handler: async (response) => {
            try {
              await api('/api/payments/verify', json('POST', response));
              go('/dashboard');
            } catch (err) {
              area.querySelector('.pay-error').textContent = err.message;
              button.disabled = false;
            }
          },
          modal: {
            ondismiss: () => {
              button.disabled = false;
            },
          },
        });
        checkout.on('payment.failed', (response) => {
          area.querySelector('.pay-error').textContent =
            response.error?.description || 'Payment failed.';
          button.disabled = false;
        });
        checkout.open();
      } catch (err) {
        area.querySelector('.pay-error').textContent = err.message;
        button.disabled = false;
      }
    });
  } catch (err) {
    area.textContent = err.message;
  }
}
function loadCheckout() {
  return new Promise((resolve, reject) => {
    if (window.Razorpay) return resolve();
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = resolve;
    script.onerror = () => reject(new Error('Could not load payment checkout. Please try again.'));
    document.head.append(script);
  });
}
async function render() {
  app.innerHTML = '<div class="wrap" role="status">Loading…</div>';
  try {
    const path = location.pathname.replace(/\/$/, '') || '/';
    const section = path.split('/')[1];
    document.title = section ? `${label(section)} | Korus` : 'Korus: shows, spaces and artists';
    if (path === '/') await home();
    else if (kinds[path.slice(1)]) await browse(kinds[path.slice(1)]);
    else if (/^\/listing\/[^/]+$/.test(path)) await listing(path.split('/')[2]);
    else if (path === '/login' || path === '/signup') auth(path === '/signup');
    else if (path === '/saved') await collection(true);
    else if (path === '/dashboard') await collection(false);
    else if (path === '/dashboard/new') await editor();
    else if (/^\/dashboard\/edit\/[^/]+$/.test(path)) await editor(path.split('/')[3]);
    else if (path === '/pricing')
      app.innerHTML = `<div class="wrap">${heading('Pricing', `Choose the listing that fits your work. Shows stay listed until the event date. Spaces and artists run for ${e(config.listing_days)} days.`)}${pricing(config)}</div>`;
    else app.innerHTML = '<div class="wrap"><h1>Page not found</h1><a href="/">Go home</a></div>';
  } catch (err) {
    app.innerHTML = `<div class="wrap"><h1>Something went wrong</h1><p role="alert">${e(err.message)}</p><button id="retry">Try again</button></div>`;
    document.querySelector('#retry').onclick = render;
  }
}
document.addEventListener('click', (ev) => {
  const a = ev.target.closest('a');
  if (
    !a ||
    a.origin !== location.origin ||
    a.target ||
    ev.defaultPrevented ||
    ev.button !== 0 ||
    ev.metaKey ||
    ev.ctrlKey ||
    ev.shiftKey ||
    ev.altKey
  )
    return;
  ev.preventDefault();
  go(a.pathname + a.search + a.hash);
});
document.addEventListener('submit', (ev) => {
  if (ev.target.matches('.hero-search')) {
    ev.preventDefault();
    const q = new FormData(ev.target).get('q');
    go(`/shows?q=${encodeURIComponent(q)}`);
  }
});
window.addEventListener('popstate', render);
try {
  [config, { user }] = await Promise.all([api('/api/config'), api('/api/me')]);
  nav();
  render();
} catch (err) {
  app.innerHTML = `<div class="wrap"><h1>Could not load Korus</h1><p>${e(err.message)}</p><button onclick="location.reload()">Try again</button></div>`;
}
