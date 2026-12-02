// Pure helpers (no React) so they can be unit-tested on their own.

// Reads a quantity from a spreadsheet cell.
//  - blank / missing -> `dflt` (a raw scan list has no quantity column: 1 per row)
//  - a real number   -> that number, rounded down (so 0 stays 0 and is skipped later)
//  - anything else   -> `dflt`
export function parseQty(value, dflt = 1) {
  if (value === null || value === undefined) return dflt;
  const text = String(value).replace(/,/g, "").trim();
  if (text === "") return dflt;
  const n = Number(text);
  return Number.isFinite(n) ? Math.floor(n) : dflt;
}

// One scan during "scan to confirm". The worker scans a bin label, then the
// item(s) that belong in it. A line is only ticked when the item is scanned
// at the bin the list says.
//   items:     [{ key, sku_code, location_code }]
//   confirmed: Set of keys already ticked
//   currentLoc: bin most recently scanned ("" if none)
// Returns { confirmed, currentLoc, msg: { type: "ok"|"warn"|"error", text } }
export function applyScan({ items, confirmed, currentLoc, code }) {
  const value = String(code ?? "").trim();
  if (!value) return { confirmed, currentLoc, msg: null };

  const isBin = items.some((it) => it.location_code === value);
  const isSku = items.some((it) => it.sku_code === value);

  // A bin label wins if the code matches a bin on the list and no SKU.
  if (isBin && !isSku) {
    const left = items.filter((it) => it.location_code === value && !confirmed.has(it.key)).length;
    return {
      confirmed,
      currentLoc: value,
      msg: left > 0
        ? { type: "ok", text: `At ${value} - now scan the ${left} item${left > 1 ? "s" : ""} for this bin.` }
        : { type: "warn", text: `${value} is already finished.` },
    };
  }

  if (isSku) {
    const sameSku = items.filter((it) => it.sku_code === value);
    const open = sameSku.filter((it) => !confirmed.has(it.key));
    if (open.length === 0) {
      return { confirmed, currentLoc, msg: { type: "warn", text: `${value} is already confirmed.` } };
    }
    if (!currentLoc) {
      return { confirmed, currentLoc, msg: { type: "error", text: `Scan the bin label first, then ${value}.` } };
    }
    const match = open.find((it) => it.location_code === currentLoc);
    if (!match) {
      const where = [...new Set(open.map((it) => it.location_code))].join(", ");
      return { confirmed, currentLoc, msg: { type: "error", text: `${value} does not belong at ${currentLoc}. The list says: ${where || "-"}.` } };
    }
    const next = new Set(confirmed);
    next.add(match.key);
    return { confirmed: next, currentLoc, msg: { type: "ok", text: `Confirmed ${value} at ${currentLoc}.` } };
  }

  return { confirmed, currentLoc, msg: { type: "error", text: `${value} is not on this list.` } };
}

// Turns rows (array of objects) into CSV text. Cells that start with = + @ are
// prefixed so Excel doesn't treat them as formulas.
export function toCsv(rows) {
  if (!rows.length) return "";
  const cols = Object.keys(rows[0]);
  const esc = (v) => {
    let s = v === null || v === undefined ? "" : String(v);
    if (/^[=+@]/.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  return [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\r\n");
}

export function downloadCsv(filename, rows) {
  const blob = new Blob(["﻿" + toCsv(rows)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Splits an array into batches.
export function chunk(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}
