const rgbToHex = (rgb: string): string | undefined => {
  // What `color-mix(in srgb, …)` computes to: channels from 0 to 1.
  const mixed = /^color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)/.exec(rgb);
  if (mixed) return rgbToHex(`rgb(${mixed.slice(1).map((n) => Number(n) * 255)})`);
  const channels = /^rgba?\(([^)]+)\)$/
    .exec(rgb)?.[1]
    .split(/[\s,/]+/)
    .slice(0, 3)
    .map(Number);
  if (!channels || channels.length < 3 || channels.some(Number.isNaN)) return undefined;
  return `#${channels.map((n) => Math.round(n).toString(16).padStart(2, '0')).join('')}`;
};

/** Resolves a theme color (a CSS variable) to `#RRGGBB` for the Android bridge. */
export const resolveColor = (value: string): string | undefined => {
  const probe = document.createElement('span');
  probe.style.color = value;
  document.body.appendChild(probe);
  const resolved = getComputedStyle(probe).color;
  probe.remove();
  return rgbToHex(resolved);
};
