// The symbol: an upside-down bar chart that is also a mouth.

const fang = (x, flip) => {
  const X = (n) => Math.round((flip ? x + 10 - n : x + n) * 100) / 100;
  return `M${X(0)} 9H${X(10)}V29C${X(10)} 39.5 ${X(8.7)} 48 ${X(6.1)} 55.5C${X(2.4)} 48.5 ${X(0)} 39 ${X(0)} 27Z`;
};

/** The five shapes, from left to right. */
export const SHAPES = ["M3.25 9h8.5v15h-8.5z", fang(14.75, false), "M27.75 9h8.5v21h-8.5z", fang(39.25, true), "M52.25 9h8.5v15h-8.5z"];

export function logo(size, cls = "logo") {
  return `<svg class="${cls}" viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true"><path d="${SHAPES.join("")}"/></svg>`;
}
