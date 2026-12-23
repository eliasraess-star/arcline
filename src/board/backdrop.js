/** The dark room behind the board on a postcard, the same gradient as on the page. */
export function paintBackdrop(g, width, height) {
  g.fillStyle = '#0a0705';
  g.fillRect(0, 0, width, height);
  g.save();
  g.translate(width * 0.55, height * 0.35);
  g.scale(width * 1.2, height * 0.9);
  const light = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  light.addColorStop(0, '#241811');
  light.addColorStop(0.6, '#120d09');
  light.addColorStop(1, '#0a0705');
  g.fillStyle = light;
  g.fillRect(-2, -2, 4, 4);
  g.restore();
}
