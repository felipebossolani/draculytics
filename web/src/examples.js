// The files that the front page lends to whoever has none. Made by scripts/examples.mjs.
export const EXAMPLES = [
  { id: "castle", file: "castle-ledger.xlsx", format: "Excel", rows: 30000, bytes: 0.83e6 },
  { id: "train", file: "night-train.csv", format: "CSV", rows: 200000, bytes: 10.9e6 },
  { id: "garlic", file: "garlic-exchange.parquet", format: "Parquet", rows: 2000000, bytes: 14.2e6 },
];

/** Brings one from this site, in parts so that the page can say how far it is. */
export async function borrow(example, url, signal, onprogress) {
  const lost = () => Object.assign(new Error("offline"), { code: "offline" });
  try {
    const answer = await fetch(url, { signal });
    if (!answer.ok) throw lost();
    const parts = [];
    let size = 0;
    const reader = answer.body.getReader();
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
      parts.push(part.value);
      size += part.value.length;
      onprogress(Math.min(size / example.bytes, 1));
    }
    return new File(parts, example.file);
  } catch (error) {
    throw signal.aborted ? Object.assign(new Error("cancelled"), { code: "cancelled" }) : error.code === "offline" ? error : lost();
  }
}
