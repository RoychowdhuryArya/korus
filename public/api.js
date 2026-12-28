export async function api(path, options = {}) {
  const response = await fetch(path, options);
  let data;
  try {
    data = await response.json();
  } catch {
    data = { error: 'Something went wrong.' };
  }
  if (!response.ok)
    throw Object.assign(new Error(data.error || 'Something went wrong.'), {
      fields: data.fields || {},
    });
  return data;
}
export const json = (method, body) => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});
export const esc = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
export const money = (value) => `₹${Number(value).toLocaleString('en-IN')}`;
export const date = (value) =>
  value
    ? new Date(`${value.slice(0, 10)}T12:00:00`).toLocaleDateString('en-IN', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: Number(value.slice(0, 4)) === new Date().getFullYear() ? undefined : 'numeric',
      })
    : '';
