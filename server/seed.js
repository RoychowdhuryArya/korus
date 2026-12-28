import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openDb, root } from './db.js';
import { password } from './auth.js';
import { record, normalise } from './listings.js';
import { showEnds } from './payments.js';
import { today } from './search.js';
import { poster, interior } from './art.js';

if (process.env.NODE_ENV === 'production') throw Error('Seed is disabled in production');
if (!process.env.SEED_PASSWORD || process.env.SEED_PASSWORD.length < 8)
  throw Error('Set SEED_PASSWORD to at least 8 characters');
// The example password is public, so it must not open accounts on a hosted site.
if (process.env.TURSO_DATABASE_URL && process.env.SEED_PASSWORD === 'korus-demo-pass')
  throw Error('Choose your own SEED_PASSWORD for the hosted database');

const shows = [
  [
    'The Lantern Ferry',
    'Kalpana Theatre Circle',
    'theater',
    'Ahiritola Courtyard Stage, Kolkata',
    '18:30',
    'A night ferry, five strangers and one lantern that refuses to go out. A Bengali stage play of about 100 minutes.',
  ],
  [
    'Monsoon Strings',
    'Teen Tar Ensemble',
    'music',
    'Lake Road Hall, Kolkata',
    '19:00',
    'Sarod, esraj and tabla in an evening of rain ragas, with a short introduction before each piece.',
  ],
  [
    'Feet of the River',
    'Nupur Katha Dance Company',
    'dance',
    'Salt Lake Open Air Stage, Kolkata',
    '17:45',
    'Seven dancers follow a river from hill to delta in a work that draws on Odissi and contemporary movement.',
  ],
  [
    'The Tiger King Returns',
    'Notun Surya Jatra Party',
    'jatra',
    'Barasat Maidan, North 24 Parganas',
    '20:00',
    'A full-voiced jatra with live drums, a travelling king and a tiger who wants a word with him. Open ground seating.',
  ],
  [
    'Paper Boats, Tin Trunks',
    'Uttor Haowa Collective',
    'exhibition',
    'Shyambazar Print Room, Kolkata',
    '11:00',
    'Prints, letters and found objects about moving house across three generations. Entry through the day.',
  ],
  [
    'Para Stories Night',
    'Golpo Adda Club',
    'others',
    'Dhakuria Reading Hall, Kolkata',
    '18:00',
    'Neighbourhood storytellers, ten minutes each. Arrive early if you want to put your name down.',
  ],
  [
    'Masks at Midnight',
    'Mukhosh Repertory',
    'theater',
    'Behala Black Box, Kolkata',
    '19:30',
    'A masked comedy about a tax collector who forgets which face is his own. Suitable for ages 12 and up.',
  ],
  [
    'Window Songs',
    'Janala Voices',
    'music',
    'Howrah Riverside Room, Howrah',
    '18:15',
    'An unplugged set of old and new Bengali songs, sung in close harmony in a small room.',
  ],
];
const spaces = [
  [
    'Neel Darja Gallery',
    'gallery',
    'Gariahat, Kolkata',
    900,
    'A ground-floor white room with track lighting and a street-facing window. Suits small solo shows.',
  ],
  [
    'Chilekotha Rehearsal Loft',
    'rehearsal_space',
    'Jadavpur, Kolkata',
    650,
    'A top-floor room with a wooden floor, mirrors on one wall and good cross ventilation. Booked by the hour.',
  ],
  [
    'Barandah Art House',
    'gallery',
    'Ballygunge, Kolkata',
    1800,
    'Two linked rooms around a long veranda, with hanging rails and space for an opening evening.',
  ],
  [
    'Dhol Ghar Studio',
    'rehearsal_space',
    'Dum Dum, Kolkata',
    1200,
    'A sound-treated hall with a low stage platform, for music and theatre groups that rehearse loudly.',
  ],
];
const artists = [
  [
    'Ishani Deb (demo)',
    'dance',
    'Odissi performer and teacher, available for stage works and workshops in south Kolkata.',
  ],
  ['Rono Sen (demo)', 'music', 'Esraj player for theatre scores, recordings and small concerts.'],
  ['Mitali Pramanik (demo)', 'theater', 'Actor and voice coach who works in Bengali and Hindi.'],
  [
    'Subhro Haldar (demo)',
    'jatra',
    'Jatra singer and director with a taste for big historical parts.',
  ],
  ['Ananya Kar (demo)', 'exhibition', 'Printmaker making linocut posters and small editions.'],
];

const demoDir = join(root, 'public', 'demo');
mkdirSync(demoDir, { recursive: true });
const svg = (file, content) => {
  writeFileSync(join(demoDir, file), content);
  return '/demo/' + file;
};
const db = await openDb();
const { digest, salt } = password(process.env.SEED_PASSWORD);
for (const role of ['lister', 'visitor'])
  await db.run('INSERT OR IGNORE INTO users (email,password,salt,role,name) VALUES (?,?,?,?,?)', [
    `${role}@example.test`,
    digest,
    salt,
    role,
    role === 'lister' ? 'Demo lister' : 'Demo visitor',
  ]);
const user = await db.get('SELECT id FROM users WHERE email=?', ['lister@example.test']);

// Running the seed again refreshes the demo dates instead of adding copies.
async function add(kind, values, images) {
  const row = [
    JSON.stringify(record(kind, normalise(values))),
    JSON.stringify(images),
    kind === 'show' ? showEnds(values.date) : Date.now() + 30 * 86400000,
  ];
  const old = await db.get(
    "SELECT id FROM listings WHERE user_id=? AND json_extract(data,'$.name')=?",
    [user.id, values.name],
  );
  if (old)
    await db.run('UPDATE listings SET data=?,images=?,paid_until=? WHERE id=?', [...row, old.id]);
  else
    await db.run('INSERT INTO listings (data,images,paid_until,user_id,kind) VALUES (?,?,?,?,?)', [
      ...row,
      user.id,
      kind,
    ]);
}
const contact = (n) => `00000 ${String(n).padStart(5, '0')}`;
const map_url = 'https://maps.google.com/?q=Kolkata';

for (const [i, [name, organization, category, location, time, description]] of shows.entries()) {
  const date = new Date(Date.parse(today()) + (i * 4 + 2) * 86400000).toISOString().slice(0, 10);
  await add(
    'show',
    {
      name,
      organization,
      category,
      location,
      time,
      description,
      date,
      map_url,
      contact: contact(i + 1),
      ticket: contact(i + 101),
    },
    [svg(`show-${i + 1}-1.svg`, poster(i, name))],
  );
}
for (const [i, [name, category, location, area, description]] of spaces.entries()) {
  const images = [0, 1, 2, 3].map((j) => svg(`space-${i + 1}-${j + 1}.svg`, interior(i, j, name)));
  await add(
    'space',
    {
      name,
      category,
      location,
      description,
      map_url,
      area_sqft: String(area),
      contact: contact(i + 201),
    },
    images,
  );
}
for (const [i, [name, category, description]] of artists.entries())
  await add('artist', { name, category, description, contact: contact(i + 301) }, []);
db.close();
console.log('Seed complete');
