// Numbers, dates and words in the reader's language.

export const GRAIN = { text: 0, year: 1, quarter: 2, month: 3, week: 4, day: 5, monthOfYear: 6, weekday: 7, hour: 8, value: 9, bin: 10 };
export const GRAIN_NAMES = ["text", "year", "quarter", "month", "week", "day", "monthOfYear", "weekday", "hour", "value", "bin"];
const CURRENCIES = [null, null, "BRL", "USD", "EUR", "GBP"];
const DAY = 86400000;

/** Fills `{name}` in a text. */
export const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, k) => values[k] ?? "");

export class Format {
  constructor(lang, words) {
    this.lang = lang;
    this.words = words;
    this.cache = new Map();
  }

  t(key, values) {
    const text = this.words[key];
    if (text === undefined) throw new Error(`No text for ${key}`);
    return values ? fill(text, values) : text;
  }

  /** Picks the singular or plural form of a text. */
  count(key, n, values = {}) {
    const rule = new Intl.PluralRules(this.lang).select(n);
    return fill(this.words[`${key}.${rule}`] ?? this.words[`${key}.other`], { n: this.number(n), ...values });
  }

  nf(options) {
    const id = JSON.stringify(options);
    let f = this.cache.get(id);
    if (!f) this.cache.set(id, (f = new Intl.NumberFormat(this.lang, options)));
    return f;
  }

  df(options) {
    const id = `d${JSON.stringify(options)}`;
    let f = this.cache.get(id);
    if (!f) this.cache.set(id, (f = new Intl.DateTimeFormat(this.lang, { timeZone: "UTC", ...options })));
    return f;
  }

  number(n) {
    return this.nf({}).format(n);
  }

  /** A value with all its digits. Exact values come as text and stay exact. */
  value(v, unit = 0, { digits, short = false } = {}) {
    if (v === null || v === undefined) return this.t("noValue");
    if (typeof v === "string" && /^-?\d{4,}-\d\d-\d\d$/.test(v)) return this.day(v, short);
    const size = Math.abs(Number(v));
    const options = {};
    if (unit === 1) Object.assign(options, { style: "unit", unit: "percent" });
    if (CURRENCIES[unit]) Object.assign(options, { style: "currency", currency: CURRENCIES[unit] });
    if (short && size >= 10000) {
      Object.assign(options, { notation: "compact", maximumFractionDigits: size >= 1e15 ? 0 : 1, minimumFractionDigits: 0 });
    } else if (digits !== undefined) {
      Object.assign(options, { minimumFractionDigits: digits, maximumFractionDigits: digits });
    } else if (typeof v === "number" && !Number.isInteger(v)) {
      if (size !== 0 && (size < 0.001 || size >= 1e15)) Object.assign(options, { notation: "scientific", maximumSignificantDigits: 4 });
      else Object.assign(options, { minimumFractionDigits: 0, maximumFractionDigits: size >= 100 ? 1 : size >= 1 ? 2 : 4 });
    } else {
      const places = typeof v === "string" && v.includes(".") ? v.split(".")[1].length : 0;
      const money = CURRENCIES[unit] && places > 0 ? 2 : 0;
      Object.assign(options, { minimumFractionDigits: money, maximumFractionDigits: Math.max(places, money) });
    }
    return this.nf(options).format(v);
  }

  day(iso, short = false) {
    return this.df(short ? { year: "numeric", month: "short" } : { dateStyle: "medium" }).format(new Date(`${iso}T00:00:00Z`));
  }

  /** The name of a bucket. `short` is for axes. */
  key(key, grain, unit = 0, { short = false, width } = {}) {
    if (key === null) return this.t("empty");
    switch (grain) {
      case GRAIN.text: return key;
      case GRAIN.year: return String(key);
      case GRAIN.quarter: return this.t("quarterName", { q: (((key % 4) + 4) % 4) + 1, year: Math.floor(key / 4) });
      case GRAIN.month: return this.df({ month: short ? "short" : "long", year: "numeric" }).format(Date.UTC(Math.floor(key / 12), ((key % 12) + 12) % 12, 1));
      case GRAIN.week: {
        const day = this.df({ day: "numeric", month: "short", year: short ? undefined : "numeric" }).format((key * 7 - 3) * DAY);
        return short ? day : this.t("weekOf", { day });
      }
      case GRAIN.day: return this.df(short ? { day: "numeric", month: "short" } : { dateStyle: "medium" }).format(key * DAY);
      case GRAIN.monthOfYear: return this.df({ month: short ? "short" : "long" }).format(Date.UTC(2024, key - 1, 1));
      case GRAIN.weekday: return this.df({ weekday: short ? "short" : "long" }).format(Date.UTC(2024, 0, key));
      case GRAIN.hour: return this.df({ hour: "numeric", ...(short ? {} : { minute: "2-digit" }) }).format(key * 3600000);
      case GRAIN.bin: {
        if (short || width === undefined) return this.value(key, unit, { short: true });
        return this.t("range", { from: this.value(key, unit), to: this.value(typeof key === "string" ? addExact(key, width) : key + width, unit) });
      }
      default: return this.value(key, unit);
    }
  }

  list(items) {
    return new Intl.ListFormat(this.lang, { type: "disjunction" }).format(items);
  }
}

/** Adds two written decimals without going through floating point. */
export function addExact(a, b) {
  const places = Math.max((a.split(".")[1] ?? "").length, (b.split(".")[1] ?? "").length);
  const whole = (s) => {
    const neg = s.startsWith("-");
    const [i, f = ""] = s.replace("-", "").split(".");
    const n = BigInt(i + f.padEnd(places, "0"));
    return neg ? -n : n;
  };
  const sum = whole(a) + whole(b);
  const digits = (sum < 0n ? -sum : sum).toString().padStart(places + 1, "0");
  const text = places ? `${digits.slice(0, -places)}.${digits.slice(-places)}`.replace(/\.?0+$/, "") : digits;
  return sum < 0n ? `-${text}` : text;
}
