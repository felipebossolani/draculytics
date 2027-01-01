// The chart that hangs from the top of the front page: donations a night through the lunar cycle.
// The numbers come from the sample itself; scripts/front-data.mjs computes them.

import { NIGHTS } from "./front-data.js";

const r = (n) => Math.round(n * 10) / 10;

export function drawFront(host, format) {
  if (!host) return;
  const w = host.clientWidth;
  const H = innerHeight;
  const small = w < 700;
  const margin = small ? 20 : 64;
  const gap = small ? 3 : 9;
  const bw = (w - 2 * margin - 29 * gap) / 30;
  const most = Math.max(...NIGHTS);
  const tall = small ? Math.min(0.42 * H, 330) : Math.min(0.8 * H, 820);
  const k = tall / most;
  const at = (i) => margin + i * (bw + gap);
  // On a narrow screen the long bars come close to the caption, which then goes below them.
  const typical = [...NIGHTS].sort((a, b) => a - b)[15];
  const hot = (v) => v > typical * 1.4;
  let s = "";
  NIGHTS.forEach((v, i) => {
    s += `<rect x="${r(at(i))}" y="0" width="${r(bw)}" height="${r(v * k)}" class="${hot(v) ? "blood" : "ink"}"/>`;
    if (!small) s += `<text x="${r(at(i) + bw / 2)}" y="24" text-anchor="middle" font-size="12" font-weight="600" class="paper">${i + 1}</text>`;
  });
  const peak = NIGHTS.indexOf(most);
  // Beside the longest bar, below the ones that come after it.
  let next = peak + 1;
  while (next < 30 && NIGHTS[next] > most * 0.55) next++;
  const x = at(next) + (small ? 2 : 4);
  const y = most * k - (small ? 26 : 28);
  s += `<text x="${r(x)}" y="${r(y)}" font-size="${small ? 34 : 64}" class="serif">${format.number(Math.round(most))}</text>`;
  s += `<text x="${r(x)}" y="${r(y + (small ? 17 : 24))}" font-size="${small ? 12 : 14}" class="soft">${format.t("front.peak")}</text>`;
  s += `<text x="${r(x)}" y="${r(y + (small ? 32 : 43))}" font-size="${small ? 12 : 14}" class="soft">${format.t("front.peakWhen")}</text>`;
  s += `<text x="${r(at(29) + bw)}" y="${r(NIGHTS[small ? peak + 2 : 29] * k + (small ? 18 : 28))}" text-anchor="end" font-size="${small ? 12 : 14}" class="soft">${format.t("front.typical", { n: format.number(Math.round(typical)) })}</text>`;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("width", w);
  svg.setAttribute("height", Math.ceil(tall + 20));
  svg.setAttribute("viewBox", `0 0 ${w} ${Math.ceil(tall + 20)}`);
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", `${format.t("front.label")}: ${format.number(Math.round(most))} ${format.t("front.peakWhen")}, ${format.t("front.typical", { n: format.number(Math.round(typical)) })}`);
  svg.innerHTML = s;
  host.replaceChildren(svg);
}
