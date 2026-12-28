import { text } from './http.js';

export const categories = {
  show: ['theater', 'music', 'dance', 'jatra', 'exhibition', 'others'],
  space: ['gallery', 'rehearsal_space'],
  artist: ['theater', 'music', 'dance', 'jatra', 'exhibition', 'others'],
};

const allFields = [
  'name',
  'organization',
  'date',
  'time',
  'location',
  'map_url',
  'contact',
  'ticket',
  'category',
  'area_sqft',
  'description',
];
const kindFields = {
  show: [
    'name',
    'organization',
    'date',
    'time',
    'location',
    'map_url',
    'contact',
    'ticket',
    'category',
    'description',
  ],
  space: ['name', 'location', 'map_url', 'contact', 'category', 'area_sqft', 'description'],
  artist: ['name', 'contact', 'category', 'description'],
};
const required = {
  show: ['name', 'organization', 'date', 'location', 'map_url', 'contact', 'category'],
  space: ['name', 'location', 'contact', 'category', 'area_sqft'],
  artist: ['name', 'contact', 'category'],
};
const imageLimits = { show: [1, 2], space: [4, 5], artist: [0, 1] };
const maxLength = { description: 5000, map_url: 1000, ticket: 1000 };

// Anything that is not a string (arrays, objects, numbers) becomes empty before validation.
export const normalise = (body) =>
  Object.fromEntries(allFields.map((key) => [key, text(body?.[key])]));

const realDate = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
};
const webUrl = (value) => {
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
};

export function validate(kind, data, imageCount) {
  if (!Object.hasOwn(categories, kind)) return { kind: 'Choose a listing type' };
  const fields = {};
  for (const key of kindFields[kind]) {
    const max = maxLength[key] || 200;
    if (data[key].length > max) fields[key] = `Use ${max} characters or fewer`;
    else if (!data[key] && required[kind].includes(key)) fields[key] = 'Required';
  }
  const check = (key, ok, message) => {
    if (kindFields[kind].includes(key) && data[key] && !fields[key] && !ok(data[key]))
      fields[key] = message;
  };
  check('category', (v) => categories[kind].includes(v), 'Choose a valid category');
  check('date', realDate, 'Enter a real date as YYYY-MM-DD');
  check('time', (v) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v), 'Enter the time as HH:MM');
  check('area_sqft', (v) => /^\d{1,9}$/.test(v) && +v > 0, 'Enter a positive whole number');
  check('map_url', webUrl, 'Enter an http or https URL');
  check(
    'ticket',
    (v) => /^[+\d\s()-]+$/.test(v) || webUrl(v),
    'Enter a phone number or an http or https URL',
  );
  const [min, max] = imageLimits[kind];
  if (imageCount < min || imageCount > max) fields.images = `Choose ${min} to ${max} images`;
  return fields;
}

export const record = (kind, data) =>
  Object.fromEntries(
    allFields.map((key) => {
      const value = kindFields[kind].includes(key) && data[key] ? data[key] : null;
      return [key, key === 'area_sqft' && value ? Number(value) : value];
    }),
  );

export function view(db, row, user) {
  const data = JSON.parse(row.data);
  const result = { id: row.id, kind: row.kind };
  for (const key of allFields) result[key] = data[key] ?? null;
  result.images = JSON.parse(row.images);
  if (user?.id === row.user_id) {
    result.status = !row.paid_until ? 'draft' : row.paid_until > Date.now() ? 'live' : 'expired';
    result.paid_until = row.paid_until ? new Date(row.paid_until).toISOString() : null;
    result.owned = true;
  }
  if (user?.role === 'visitor')
    result.saved = !!db
      .prepare('SELECT 1 FROM saved WHERE user_id=? AND listing_id=?')
      .get(user.id, row.id);
  return result;
}
