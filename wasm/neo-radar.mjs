// The summary's radar: each player's profile as a shape in their colour, over
// the same six axes the profile scores. Adapted from LichessNeo's
// view/summary-radar.ts (MIT, © 2026 Théophile Wallez): the geometry and the
// tooltips are ours, the axes and the scores are Neo's.
import { PROFILE_AXES } from './neo-profile.mjs';

const SIZE = 300;
const RADIUS = 76;
const CENTER = { x: SIZE / 2, y: 128 };
const RINGS = [0.25, 0.5, 0.75, 1];

const SVG_NS = 'http://www.w3.org/2000/svg';

const element = (name, attributes = {}) => {
  const node = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
  return node;
};

/** The point `reach` of the way out along axis `i` of `count`, the first straight up. */
function radarPoint(i, count, reach) {
  const angle = -Math.PI / 2 + (i * 2 * Math.PI) / count;
  return { x: CENTER.x + Math.cos(angle) * RADIUS * reach, y: CENTER.y + Math.sin(angle) * RADIUS * reach };
}

const pointList = points => points.map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

const axisPoint = (axis, reach) => radarPoint(PROFILE_AXES.indexOf(axis), PROFILE_AXES.length, reach);

/**
 * The radar for both players, or null when there is nothing to show. The
 * labels are plain text nodes, so nothing from a game's headers is injected.
 */
export function radarSvg(profiles, names, labels) {
  const sides = ['white', 'black'].filter(color => profiles[color]);
  if (!sides.length) return null;
  const svg = element('svg', {
    class: 'summary-radar', viewBox: `0 0 ${SIZE} ${SIZE}`, role: 'img',
    'aria-label': `Профиль игры: ${sides.map(color => `${names[color]} — ${PROFILE_AXES.map(axis => `${labels[axis]} ${profiles[color][axis] === null ? '—' : Math.round(profiles[color][axis])}`).join(', ')}`).join('; ')}`,
  });
  for (const reach of RINGS)
    svg.append(element('polygon', {
      class: `summary-radar__ring${reach === 1 ? ' summary-radar__ring--edge' : ''}`,
      points: pointList(PROFILE_AXES.map(axis => axisPoint(axis, reach))),
    }));
  for (const axis of PROFILE_AXES) {
    const { x, y } = axisPoint(axis, 1);
    svg.append(element('line', { class: 'summary-radar__spoke', x1: CENTER.x, y1: CENTER.y, x2: x.toFixed(1), y2: y.toFixed(1) }));
  }
  for (const color of sides) {
    const profile = profiles[color];
    const points = PROFILE_AXES.map(axis => axisPoint(axis, (profile[axis] ?? 0) / 100));
    svg.append(element('polygon', {
      class: `summary-radar__shape summary-radar__shape--${color}`, points: pointList(points),
    }));
  }
  // The axis names, each at its own corner of the radar. Long names are split
  // over two lines, so no label is cut off at the edges.
  for (const axis of PROFILE_AXES) {
    const { x, y } = axisPoint(axis, 1.28);
    const words = (labels[axis] || axis).split(' ');
    const lines = words.length > 1 ? [words[0], words.slice(1).join(' ')] : [words[0]];
    const anchor = x < CENTER.x - 4 ? 'end' : x > CENTER.x + 4 ? 'start' : 'middle';
    for (const [index, line] of lines.entries()) {
      const label = element('text', {
        class: 'summary-radar__label', x: x.toFixed(1), y: (y + 3 + index * 10).toFixed(1), 'text-anchor': anchor,
      });
      label.textContent = line;
      svg.append(label);
    }
  }
  return svg;
}
