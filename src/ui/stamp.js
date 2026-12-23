/**
 * The postmark with the ECO code: two rings, a bar with the code, hatching above and below. The ink sits
 * unevenly, as if pressed by hand, and always the same way for the same code.
 */
const SCALE = 2;

// A small random generator that starts from the text
function randomFrom(text) {
  let state = 2166136261;
  for (const letter of text) state = Math.imul(state ^ letter.charCodeAt(0), 16777619);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** @returns {{canvas: HTMLCanvasElement, size: number}} size in postcard pixels */
export function drawStamp(code, { radius, ink, font }) {
  const size = (radius + 14) * 2;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size * SCALE;
  const g = canvas.getContext('2d');
  const random = randomFrom(code);
  g.scale(SCALE, SCALE);
  g.translate(size / 2, size / 2);
  g.strokeStyle = g.fillStyle = ink;
  const line = (x1, y1, x2, y2) => {
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(x2, y2);
    g.stroke();
  };
  const ring = (r, width) => {
    g.lineWidth = width;
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.stroke();
  };

  const inner = radius - 20;
  ring(radius, 4);
  ring(inner, 2);
  g.lineWidth = 2;
  for (let i = 0; i < 60; i++) {
    const [x, y] = [Math.cos((i / 30) * Math.PI), Math.sin((i / 30) * Math.PI)];
    line(x * (radius - 14.5), y * (radius - 14.5), x * (radius - 7), y * (radius - 7));
  }

  // Hatching inside the inner ring, except behind the code
  const bar = 31;
  g.save();
  g.beginPath();
  g.arc(0, 0, inner - 5, 0, Math.PI * 2);
  g.clip();
  for (let y = bar + 8; y < inner; y += 8) {
    line(-inner, y, inner, y);
    line(-inner, -y, inner, -y);
  }
  g.restore();
  const half = Math.sqrt(inner * inner - bar * bar);
  g.lineWidth = 3;
  line(-half, bar, half, bar);
  line(-half, -bar, half, -bar);

  // The code, letterspaced and centred on its real height
  g.font = font;
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  const spacing = 3;
  const widths = [...code].map((letter) => g.measureText(letter).width);
  const box = g.measureText(code);
  const baseline = ((box.actualBoundingBoxAscent || 38) - (box.actualBoundingBoxDescent || 0)) / 2;
  let x = -(widths.reduce((sum, w) => sum + w, 0) + spacing * (widths.length - 1)) / 2;
  [...code].forEach((letter, i) => {
    g.fillText(letter, x, baseline);
    x += widths[i] + spacing;
  });

  // The print: one side weaker, and fine gaps
  g.globalCompositeOperation = 'destination-out';
  const angle = random() * Math.PI * 2;
  const [dx, dy] = [Math.cos(angle) * radius, Math.sin(angle) * radius];
  const fade = g.createLinearGradient(-dx, -dy, dx, dy);
  fade.addColorStop(0, 'rgba(0,0,0,0)');
  fade.addColorStop(0.55, 'rgba(0,0,0,.05)');
  fade.addColorStop(1, 'rgba(0,0,0,.42)');
  g.fillStyle = fade;
  g.fillRect(-size / 2, -size / 2, size, size);
  g.fillStyle = '#000';
  for (let i = 0; i < 1500; i++) {
    const turn = random() * Math.PI * 2;
    const distance = Math.sqrt(random()) * (radius + 3);
    g.globalAlpha = 0.25 + random() * 0.6;
    g.beginPath();
    g.arc(
      Math.cos(turn) * distance,
      Math.sin(turn) * distance,
      0.25 + random() * random() * 1.35,
      0,
      7,
    );
    g.fill();
  }
  return { canvas, size };
}
