import { esc, date, money } from './api.js';
const e = esc;
export const label = (value) =>
  String(value ?? '')
    .replaceAll('_', ' ')
    .replace(/^./, (c) => c.toUpperCase());
export function image(item, cls = '') {
  return item.images?.[0]
    ? `<img class="${cls}" src="${e(item.images[0])}" alt="${e(item.name)}">`
    : `<div class="placeholder ${cls}" aria-hidden="true">${e(item.name?.charAt(0) || 'K')}</div>`;
}
export function card(item) {
  const href = `/listing/${encodeURIComponent(item.id)}`;
  if (item.kind === 'artist')
    return `<a class="artist-row" href="${href}">${image(item)}<span><strong>${e(item.name)}</strong><br>${e(label(item.category))}</span><span aria-hidden="true">→</span></a>`;
  return `<a class="card" href="${href}">${image(item, item.kind === 'show' ? 'poster' : 'landscape')}<div class="card-copy"><h3>${e(item.name)}</h3>${item.kind === 'show' ? `<p>${e(item.organization)}</p><p>${e(date(item.date))}</p>` : `<p>${e(item.area_sqft)} sq ft</p>`}<p>${e(item.location)}</p></div></a>`;
}
export function cards(items, kind) {
  return items.length
    ? `<div class="${kind === 'artist' ? 'artist-list' : 'grid'}">${items.map(card).join('')}</div>`
    : '<p class="empty">No listings found.</p>';
}
export function options(categories, selected = '', blank = 'All categories') {
  return `<option value="">${e(blank)}</option>${categories.map((c) => `<option value="${e(c.value)}" ${c.value === selected ? 'selected' : ''}>${e(c.label)}</option>`).join('')}`;
}
export const duration = (kind, config) =>
  kind === 'show' ? 'until the event date' : `for ${config.listing_days} days`;
export function pricing(config) {
  return `<div class="price-grid">${['show', 'space', 'artist'].map((k) => `<div><h2>${k[0].toUpperCase() + k.slice(1)}</h2><p class="price">${money(config.fees[k])}</p><p>Listed ${e(duration(k, config))}</p><a class="button" href="/dashboard/new?kind=${k}">List a ${k}</a></div>`).join('')}</div>`;
}
export function field(name, label, value = '', type = 'text', extra = '') {
  return `<label>${e(label)}<input name="${name}" type="${type}" value="${e(value)}" ${extra}><span class="field-error" data-error="${name}"></span></label>`;
}
export function contact(value) {
  if (!value) return '—';
  const v = String(value);
  const href = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)
    ? `mailto:${v}`
    : /^[+\d\s()-]+$/.test(v)
      ? `tel:${v.replace(/[^+\d]/g, '')}`
      : '';
  return href ? `<a href="${e(href)}">${e(v)}</a>` : e(v);
}
export function ticket(value) {
  if (!value) return '—';
  const v = String(value);
  return /^https?:\/\//i.test(v)
    ? `<a href="${e(v)}" target="_blank" rel="noopener noreferrer">Book tickets</a>`
    : /^[+\d\s()-]+$/.test(v)
      ? `<a href="tel:${e(v.replace(/[^+\d]/g, ''))}">${e(v)}</a>`
      : e(v);
}
