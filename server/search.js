import { text } from './http.js';

const PAGE_SIZE = 24;
const searchable = ['name', 'organization', 'location', 'contact', 'ticket'];
const field = (key) => `json_extract(data,'$.${key}')`;
const like = (key) => `${field(key)} LIKE ? ESCAPE '\\'`;
const pattern = (value) => `%${value.slice(0, 200).replace(/[\\%_]/g, '\\$&')}%`;
export const today = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

export async function search(db, query) {
  const where = ['paid_until > ?'];
  const params = [Date.now()];
  const add = (clause, ...values) => {
    where.push(clause);
    params.push(...values);
  };
  const q = (key) => text(query[key]);
  if (q('kind')) add('kind = ?', q('kind'));
  if (q('category')) add(`${field('category')} = ?`, q('category'));
  for (const key of searchable) if (q(key)) add(like(key), pattern(q(key)));
  if (q('q'))
    add(`(${searchable.map(like).join(' OR ')})`, ...searchable.map(() => pattern(q('q'))));
  if (q('from')) add(`${field('date')} >= ?`, q('from'));
  if (q('to')) add(`${field('date')} <= ?`, q('to'));
  if (!q('from') && !q('to')) add(`(kind <> 'show' OR ${field('date')} >= ?)`, today());
  for (const [key, op] of [
    ['min_area', '>='],
    ['max_area', '<='],
  ])
    if (q(key) && Number.isFinite(Number(q(key))))
      add(`${field('area_sqft')} + 0 ${op} ?`, Number(q(key)));

  const condition = where.join(' AND ');
  const order = q('kind') === 'show' ? `${field('date')} ASC, id ASC` : 'id DESC';
  const page = Math.min(1e6, Math.max(1, parseInt(q('page'), 10) || 1));
  const { total } = await db.get(
    `SELECT COUNT(*) AS total FROM listings WHERE ${condition}`,
    params,
  );
  const rows = await db.all(
    `SELECT * FROM listings WHERE ${condition} ORDER BY ${order} LIMIT ? OFFSET ?`,
    [...params, PAGE_SIZE, (page - 1) * PAGE_SIZE],
  );
  return { rows, total, page, pages: Math.ceil(total / PAGE_SIZE) };
}
