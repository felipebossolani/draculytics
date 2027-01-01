// A link carries questions: column names and kinds of chart. Never values, conditions or data.

const GRAINS = 10;

export function linkTo(figures, columns) {
  const name = (i) => (i < 0 ? null : columns[i].name);
  const list = figures.map(({ q }) => [q.agg, q.agg === "rows" ? null : name(q.col), name(q.by), q.grain, name(q.split), q.split_grain, q.chart]);
  const bytes = new TextEncoder().encode(JSON.stringify(list));
  const text = btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join("")).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `${location.origin}${location.pathname}#q=${text}`;
}

/** Questions from the address, or null. Anything odd is dropped: a link can be written by anyone. */
export function readLink(hash = location.hash) {
  const text = hash.match(/^#q=([\w-]{1,20000})$/)?.[1];
  if (!text) return null;
  try {
    const raw = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
    const list = JSON.parse(new TextDecoder().decode(Uint8Array.from(raw, (c) => c.charCodeAt(0))));
    const word = (x) => x === null || (typeof x === "string" && x.length < 1000);
    const grain = (x) => Number.isInteger(x) && x >= 0 && x <= GRAINS;
    const good = list.slice(0, 40).filter((x) => Array.isArray(x) && ["rows", "sum", "avg", "median", "min", "max", "distinct"].includes(x[0]) && word(x[1]) && word(x[2]) && grain(x[3]) && word(x[4]) && grain(x[5]) && ["bars", "columns", "area", "line", "heat", "number"].includes(x[6]));
    return good.length ? good.map(([agg, col, by, g, split, sg, chart]) => ({ agg, col, by, grain: g, split, split_grain: sg, chart })) : null;
  } catch {
    return null;
  }
}
