// Flat-colour demo artwork for the seed script.
const ink = '#1b1440';
const gold = '#ffc21a';
const pink = '#d3145a';
const sky = '#bfe3f2';
const white = '#ffffff';

export const escapeXml = (value) =>
  String(value).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const times = (n, draw) => Array.from({ length: n }, (_, i) => draw(i)).join('');
const rect = (x, y, w, h, fill) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
const circle = (x, y, r, fill) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const path = (d, fill) => `<path d="${d}" fill="${fill}"/>`;
const stroke = (d, colour, width) =>
  `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round"/>`;
const svg = (w, h, label, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${escapeXml(label)}">${body}</svg>`;

export function wrap(title, width = 12) {
  const lines = [];
  for (const word of title.split(/\s+/)) {
    const last = lines.at(-1);
    if (last && `${last} ${word}`.length <= width) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

// Panel is 600x260. textLength caps long lines so no font can push them past the edge.
function titleBlock(title, panel, colour) {
  const lines = wrap(title);
  const longest = Math.max(...lines.map((line) => line.length));
  const size = Math.floor(Math.min(82, 520 / (longest * 0.6), 220 / (lines.length * 1.02)));
  const top = 670 - (lines.length * size * 1.02) / 2;
  return (
    rect(0, 540, 600, 260, panel) +
    lines
      .map((line, i) => {
        const fit =
          line.length * size * 0.55 > 440
            ? ' textLength="520" lengthAdjust="spacingAndGlyphs"'
            : '';
        return `<text x="300" y="${Math.round(top + size * (0.82 + i * 1.02))}" text-anchor="middle" font-family="'Anek Latin', Arial, sans-serif" font-weight="800" font-size="${size}" fill="${colour}"${fit}>${escapeXml(line)}</text>`;
      })
      .join('')
  );
}

const compositions = [
  // spotlight cone
  [
    ink,
    gold,
    ink,
    rect(0, 0, 600, 800, ink) +
      path('M250 0H350L540 500H60Z', gold) +
      `<ellipse cx="300" cy="500" rx="240" ry="40" fill="${white}"/>` +
      circle(300, 300, 42, ink) +
      path('M240 500Q300 300 360 500Z', ink),
  ],
  // sound rings
  [
    pink,
    ink,
    white,
    rect(0, 0, 600, 800, pink) +
      times(6, (i) => circle(300, 270, 250 - i * 42, i % 2 ? pink : sky)) +
      circle(300, 270, 34, ink),
  ],
  // dancer from arcs
  [
    sky,
    pink,
    white,
    rect(0, 0, 600, 800, sky) +
      circle(400, 190, 150, gold) +
      circle(285, 120, 46, ink) +
      stroke('M285 180Q240 270 300 340', ink, 54) +
      stroke('M270 215Q150 220 130 100', ink, 26) +
      stroke('M295 215Q430 260 470 150', ink, 26) +
      path('M300 310Q450 350 470 450Q300 410 130 450Q170 350 300 310Z', pink) +
      stroke('M260 420Q190 470 230 515', ink, 26) +
      stroke('M340 420Q440 440 430 515', ink, 26),
  ],
  // sunburst and crown
  [
    gold,
    ink,
    gold,
    rect(0, 0, 600, 800, gold) +
      times(
        10,
        (i) =>
          `<path d="M300 300L260 -200H340Z" fill="${pink}" transform="rotate(${i * 36} 300 300)"/>`,
      ) +
      circle(300, 300, 160, ink) +
      path('M200 360V220L250 285L300 190L350 285L400 220V360Z', gold) +
      rect(200, 375, 200, 26, white),
  ],
  // picture frames
  [
    white,
    ink,
    white,
    rect(0, 0, 600, 800, gold) +
      [
        [50, 60, 230, 290, pink],
        [320, 40, 230, 180, ink],
        [320, 260, 230, 240, sky],
        [50, 390, 230, 120, white],
      ]
        .map(([x, y, w, h, c]) => rect(x, y, w, h, ink) + rect(x + 16, y + 16, w - 32, h - 32, c))
        .join('') +
      circle(165, 205, 60, gold) +
      path('M336 204L420 90L534 204Z', pink) +
      circle(435, 380, 55, ink),
  ],
  // speech bubbles
  [
    ink,
    sky,
    ink,
    rect(0, 0, 600, 800, ink) +
      rect(60, 70, 340, 220, sky) +
      path('M120 285L110 370L220 285Z', sky) +
      rect(220, 250, 320, 200, pink) +
      path('M420 445L490 520L490 445Z', pink) +
      times(3, (i) => circle(145 + i * 85, 165, 26, ink) + circle(300 + i * 80, 350, 22, white)),
  ],
  // masks
  [
    pink,
    gold,
    ink,
    rect(0, 0, 600, 800, pink) +
      path('M70 90H320V270Q320 420 195 430Q70 420 70 270Z', white) +
      path('M290 160H530V330Q530 470 410 490Q290 470 290 330Z', ink) +
      circle(140, 210, 26, ink) +
      circle(240, 210, 26, ink) +
      stroke('M125 310Q195 390 265 310', ink, 20) +
      circle(360, 270, 24, gold) +
      circle(465, 270, 24, gold) +
      stroke('M350 420Q410 350 475 420', gold, 20),
  ],
  // curtain stripes
  [
    gold,
    pink,
    white,
    rect(0, 0, 600, 800, ink) +
      circle(300, 260, 130, gold) +
      times(
        3,
        (i) =>
          rect(i * 60, 0, 60, 540, i % 2 ? gold : pink) +
          rect(540 - i * 60, 0, 60, 540, i % 2 ? gold : pink),
      ) +
      times(10, (i) => circle(30 + i * 60, 0, 40, pink)),
  ],
];

export function poster(index, title) {
  const [, panel, colour, art] = compositions[index % compositions.length];
  return svg(600, 800, title, art + titleBlock(title, panel, colour));
}

const palettes = [
  [sky, gold, pink],
  [gold, pink, sky],
  [white, sky, gold],
  [pink, sky, gold],
];

const scenes = [
  // hanging wall
  (wall, floor, accent) =>
    [
      [70, 110, 190, 240],
      [310, 150, 180, 150],
      [540, 90, 190, 270],
    ]
      .map(
        ([x, y, w, h], i) =>
          rect(x, y, w, h, ink) +
          rect(x + 14, y + 14, w - 28, h - 28, white) +
          circle(x + w / 2, y + h / 2, 45, i === 1 ? floor : accent),
      )
      .join('') +
    rect(280, 480, 240, 24, ink) +
    rect(300, 500, 16, 50, ink) +
    rect(484, 500, 16, 50, ink),
  // mirrors and barre
  (wall, floor, accent) =>
    times(
      4,
      (i) =>
        rect(60 + i * 175, 80, 155, 340, ink) +
        rect(70 + i * 175, 90, 135, 320, white) +
        path(
          `M${80 + i * 175} 400L${150 + i * 175} 100H${180 + i * 175}L${110 + i * 175} 400Z`,
          sky,
        ),
    ) +
    rect(40, 300, 720, 18, accent) +
    times(3, (i) => rect(70 + i * 320, 318, 14, 130, ink)),
  // stage and lights
  (wall, floor, accent) =>
    rect(0, 0, 800, 50, ink) +
    times(
      3,
      (i) =>
        circle(200 + i * 200, 80, 30, ink) +
        path(
          `M${180 + i * 200} 100H${220 + i * 200}L${290 + i * 200} 390H${110 + i * 200}Z`,
          white,
        ),
    ) +
    rect(80, 390, 640, 80, ink) +
    rect(80, 390, 640, 18, accent) +
    circle(400, 320, 34, ink) +
    rect(380, 350, 40, 40, ink),
  // tall windows and seating
  (wall, floor, accent) =>
    times(
      3,
      (i) =>
        path(`M${90 + i * 230} 420V180Q${170 + i * 230} 60 ${250 + i * 230} 180V420Z`, ink) +
        path(
          `M${104 + i * 230} 406V186Q${170 + i * 230} 90 ${236 + i * 230} 186V406Z`,
          wall === sky ? white : sky,
        ) +
        rect(164 + i * 230, 120, 12, 290, ink),
    ) +
    times(
      5,
      (i) =>
        rect(90 + i * 135, 490, 80, 20, accent) +
        rect(100 + i * 135, 510, 10, 45, ink) +
        rect(150 + i * 135, 510, 10, 45, ink),
    ),
];

export function interior(space, view, name) {
  const [wall, floor, accent] = palettes[space % palettes.length];
  const boards = times(9, (i) => stroke(`M400 450L${-200 + i * 150} 600`, ink, 3));
  return svg(
    800,
    600,
    `${name}, view ${view + 1}`,
    rect(0, 0, 800, 600, wall) +
      rect(0, 450, 800, 150, floor) +
      (space % 2 ? boards : '') +
      rect(0, 446, 800, 8, ink) +
      scenes[view % scenes.length](wall, floor, accent),
  );
}
