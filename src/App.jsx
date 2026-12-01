import React, { useState, useEffect, useCallback, useRef } from "react";
import { LogOut, Search, Plus, Package, ArrowDownToLine, ArrowUpFromLine, ClipboardList, LayoutDashboard, ScanLine, RefreshCw, AlertCircle, CheckCircle2, ListTree, UploadCloud, ClipboardCheck, ChevronLeft, ChevronRight, Trash2, Pencil, MapPin } from "lucide-react";
import * as XLSX from "xlsx";

const SUPABASE_URL = "https://zaakpcdkxdvpfribryvt.supabase.co";
const ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InphYWtwY2RreGR2cGZyaWJyeXZ0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgxODMxMTIsImV4cCI6MjEwMzc1OTExMn0.vwxS6XgPwAu_IhnMeiF_a7XaLhsR5md_qM4jAKMIMxY";

function useSupabase(accessToken) {
  const rest = useCallback(async (path, opts = {}) => {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
      ...opts,
      headers: {
        apikey: ANON_KEY,
        Authorization: `Bearer ${accessToken || ANON_KEY}`,
        "Content-Type": "application/json",
        Prefer: opts.prefer || "return=representation",
        ...(opts.headers || {}),
      },
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(text || `Request failed (${res.status})`);
    }
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }, [accessToken]);

  const rpc = useCallback(async (fn, params) => {
    return rest(`rpc/${fn}`, { method: "POST", body: JSON.stringify(params) });
  }, [rest]);

  return { rest, rpc };
}

function Banner({ error, success, onClear }) {
  if (!error && !success) return null;
  return (
    <div className={`flex items-start gap-2 rounded-md px-3 py-2 text-sm mb-4 ${error ? "bg-red-50 text-red-800 border border-red-200" : "bg-emerald-50 text-emerald-800 border border-emerald-200"}`}>
      {error ? <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" /> : <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />}
      <span className="flex-1">{error || success}</span>
      <button onClick={onClear} className="text-xs opacity-60 hover:opacity-100">dismiss</button>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <label className="block mb-3">
      <span className="block text-xs font-medium text-slate-500 mb-1">{label}</span>
      {children}
    </label>
  );
}

const inputCls = "w-full border border-slate-300 rounded-md px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600";
const btnPrimary = "bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium px-4 py-2 rounded-md disabled:opacity-50 disabled:cursor-not-allowed";
const btnSecondary = "bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium px-4 py-2 rounded-md border border-slate-300 disabled:opacity-50";
const card = "bg-white border border-slate-200 rounded-lg p-5";

function LoginScreen({ onLogin }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    if (!email || !password) { setError("Enter email and password."); return; }
    setBusy(true); setError("");
    try {
      const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
        method: "POST",
        headers: { apikey: ANON_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error_description || data.msg || "Login failed.");
      onLogin(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-[520px] flex items-center justify-center bg-slate-100">
      <form onSubmit={submit} className="bg-white border border-slate-200 rounded-lg p-8 w-80">
        <div className="flex items-center gap-2 mb-6">
          <Package className="w-5 h-5 text-blue-700" />
          <h1 className="text-lg font-semibold text-slate-900">Warehouse inventory</h1>
        </div>
        <Banner error={error} onClear={() => setError("")} />
        <Field label="Email">
          <input className={inputCls} type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@warehouse.com" />
        </Field>
        <Field label="Password">
          <input className={inputCls} type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" />
        </Field>
        <button type="submit" disabled={busy} className={`${btnPrimary} w-full mt-2`}>
          {busy ? "Signing in..." : "Sign in"}
        </button>
      </form>
    </div>
  );
}

function SkuSearchInput({ rest, value, onChange, onSelect, placeholder }) {
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const timer = useRef(null);

  const handleChange = (v) => {
    onChange(v);
    clearTimeout(timer.current);
    if (!v || v.length < 2) { setResults([]); return; }
    timer.current = setTimeout(async () => {
      try {
        const rows = await rest(`skus?select=sku_code,style_code,category,color,size&sku_code=ilike.*${encodeURIComponent(v)}*&limit=15`);
        setResults(rows || []);
        setOpen(true);
      } catch { /* ignore search errors while typing */ }
    }, 250);
  };

  return (
    <div className="relative">
      <input
        className={inputCls}
        value={value}
        placeholder={placeholder || "Type or scan SKU code"}
        onChange={(e) => handleChange(e.target.value)}
        onFocus={() => results.length && setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
      />
      {open && results.length > 0 && (
        <div className="absolute z-10 mt-1 w-full bg-white border border-slate-200 rounded-md shadow-md max-h-56 overflow-auto">
          {results.map((r) => (
            <button
              type="button"
              key={r.sku_code}
              className="w-full text-left px-3 py-2 text-sm hover:bg-slate-50 border-b border-slate-100 last:border-0"
              onMouseDown={() => { onSelect(r); setOpen(false); }}
            >
              <span className="font-medium text-slate-900">{r.sku_code}</span>
              <span className="text-slate-500 ml-2">{[r.style_code, r.color, r.size].filter(Boolean).join(" / ")}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// A scanner-first input: big target, auto-focused, and fires onScan the
// moment Enter arrives — which is exactly what a barcode scanner sends
// after each read. The field clears itself (parent resets `value`) so the
// next scan can land immediately with no click needed.
function ScanField({ value, onChange, onScan, placeholder, refocusKey }) {
  const ref = useRef(null);
  useEffect(() => { ref.current?.focus(); }, [refocusKey]);
  return (
    <input
      ref={ref}
      inputMode="text"
      className="w-full border-2 border-blue-300 rounded-lg px-4 py-3 text-lg font-mono tracking-wide focus:outline-none focus:ring-4 focus:ring-blue-100 focus:border-blue-600"
      value={value}
      placeholder={placeholder || "Scan here"}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          const v = value.trim();
          if (v) onScan(v);
        }
      }}
    />
  );
}

function Dashboard({ rest, rpc, isPrivileged }) {
  const [query, setQuery] = useState("");
  const [sku, setSku] = useState(null);
  const [stock, setStock] = useState([]);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [newSku, setNewSku] = useState({ sku_code: "", style_code: "", category: "", color: "", size: "", description: "" });
  const [editingLoc, setEditingLoc] = useState(null); // location_code currently being edited
  const [editQty, setEditQty] = useState("");
  const [newLoc, setNewLoc] = useState({ location_code: "", quantity: "" });
  const [confirmDelete, setConfirmDelete] = useState(false);

  const loadStock = async (skuRow) => {
    setSku(skuRow);
    setError("");
    try {
      const rows = await rest(`sku_stock?select=location_code,quantity&sku_code=eq.${encodeURIComponent(skuRow.sku_code)}&order=quantity.desc`);
      setStock(rows || []);
    } catch (err) {
      setError(err.message);
    }
  };

  const refreshStock = () => sku && loadStock(sku);

  const addSku = async (e) => {
    e.preventDefault();
    if (!newSku.sku_code) { setError("SKU code is required."); return; }
    setError(""); setSuccess("");
    try {
      await rest("skus", { method: "POST", body: JSON.stringify(newSku) });
      setSuccess(`SKU ${newSku.sku_code} added to master list.`);
      setNewSku({ sku_code: "", style_code: "", category: "", color: "", size: "", description: "" });
      setShowAdd(false);
    } catch (err) {
      setError(err.message);
    }
  };

  const saveAdjustment = async (location_code) => {
    setError(""); setSuccess("");
    try {
      await rpc("adjust_stock", { p_sku: sku.sku_code, p_location: location_code, p_new_qty: Number(editQty) || 0, p_reason: "Manual correction" });
      setSuccess(`Updated ${sku.sku_code} at ${location_code} to ${Number(editQty) || 0}.`);
      setEditingLoc(null);
      refreshStock();
    } catch (err) {
      setError(err.message.includes("does not exist") ? "Run schema_patch_3.sql in Supabase first to enable stock adjustments." : err.message);
    }
  };

  const addLocationStock = async (e) => {
    e.preventDefault();
    if (!newLoc.location_code || newLoc.quantity === "") { setError("Location and quantity are required."); return; }
    setError(""); setSuccess("");
    try {
      await rpc("adjust_stock", { p_sku: sku.sku_code, p_location: newLoc.location_code, p_new_qty: Number(newLoc.quantity), p_reason: "Manual addition" });
      setSuccess(`Added ${sku.sku_code} at ${newLoc.location_code}.`);
      setNewLoc({ location_code: "", quantity: "" });
      refreshStock();
    } catch (err) {
      setError(err.message.includes("does not exist") ? "Run schema_patch_3.sql in Supabase first to enable stock adjustments." : err.message);
    }
  };

  const deleteSku = async () => {
    setError(""); setSuccess("");
    try {
      const result = await rpc("delete_sku_if_unused", { p_sku: sku.sku_code });
      if (result === "deleted") {
        setSuccess(`${sku.sku_code} deleted.`);
        setSku(null); setStock([]); setQuery("");
      } else {
        setError(result);
      }
      setConfirmDelete(false);
    } catch (err) {
      setError(err.message.includes("does not exist") ? "Run schema_patch_3.sql in Supabase first to enable SKU deletion." : err.message);
      setConfirmDelete(false);
    }
  };

  const totalQty = stock.reduce((s, r) => s + r.quantity, 0);

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-base font-semibold text-slate-900">SKU lookup</h2>
        {isPrivileged && (
          <button onClick={() => setShowAdd((v) => !v)} className={btnSecondary}>
            <Plus className="w-4 h-4 inline -mt-0.5 mr-1" /> Add SKU
          </button>
        )}
      </div>

      <Banner error={error} success={success} onClear={() => { setError(""); setSuccess(""); }} />

      {showAdd && isPrivileged && (
        <form onSubmit={addSku} className={`${card} mb-5 grid grid-cols-2 gap-x-4`}>
          <Field label="SKU code"><input className={inputCls} value={newSku.sku_code} onChange={(e) => setNewSku({ ...newSku, sku_code: e.target.value })} /></Field>
          <Field label="Style code"><input className={inputCls} value={newSku.style_code} onChange={(e) => setNewSku({ ...newSku, style_code: e.target.value })} /></Field>
          <Field label="Category"><input className={inputCls} value={newSku.category} onChange={(e) => setNewSku({ ...newSku, category: e.target.value })} /></Field>
          <Field label="Color"><input className={inputCls} value={newSku.color} onChange={(e) => setNewSku({ ...newSku, color: e.target.value })} /></Field>
          <Field label="Size"><input className={inputCls} value={newSku.size} onChange={(e) => setNewSku({ ...newSku, size: e.target.value })} /></Field>
          <Field label="Description"><input className={inputCls} value={newSku.description} onChange={(e) => setNewSku({ ...newSku, description: e.target.value })} /></Field>
          <div className="col-span-2"><button type="submit" className={btnPrimary}>Save SKU</button></div>
        </form>
      )}

      <div className={`${card} mb-5`}>
        <Field label="Search SKU code, style, color or size">
          <SkuSearchInput rest={rest} value={query} onChange={setQuery} onSelect={(r) => { setQuery(r.sku_code); loadStock(r); }} />
        </Field>
      </div>

      {sku && (
        <div className={card}>
          <div className="flex items-baseline justify-between mb-3">
            <div>
              <div className="text-lg font-semibold text-slate-900">{sku.sku_code}</div>
              <div className="text-sm text-slate-500">{[sku.style_code, sku.category, sku.color, sku.size].filter(Boolean).join(" · ")}</div>
            </div>
            <div className="flex items-start gap-4">
              <div className="text-right">
                <div className="text-xs text-slate-500">Total stock</div>
                <div className="text-2xl font-semibold text-slate-900">{totalQty}</div>
              </div>
              {isPrivileged && (
                <button onClick={() => setConfirmDelete(true)} title="Delete SKU" className="text-slate-400 hover:text-red-600 mt-1">
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {confirmDelete && (
            <div className="bg-red-50 border border-red-200 rounded-md px-3 py-2 mb-3 text-sm text-red-800 flex items-center justify-between">
              <span>Delete {sku.sku_code} permanently? Only allowed if it has no stock and no transaction history.</span>
              <div className="flex gap-2 shrink-0 ml-3">
                <button onClick={deleteSku} className="text-red-700 font-medium hover:underline">Yes, delete</button>
                <button onClick={() => setConfirmDelete(false)} className="text-slate-500 hover:underline">Cancel</button>
              </div>
            </div>
          )}

          <table className="w-full text-sm mb-4">
            <thead>
              <tr className="text-left text-slate-500 border-b border-slate-200">
                <th className="py-1.5 font-medium">Location</th>
                <th className="py-1.5 font-medium text-right">Quantity</th>
                {isPrivileged && <th className="py-1.5 font-medium text-right w-20">Adjust</th>}
              </tr>
            </thead>
            <tbody>
              {stock.length === 0 && (
                <tr><td colSpan={3} className="py-3 text-slate-400">No stock recorded for this SKU yet.</td></tr>
              )}
              {stock.map((r) => (
                <tr key={r.location_code} className="border-b border-slate-100 last:border-0">
                  <td className="py-1.5 font-mono text-slate-800">{r.location_code}</td>
                  <td className="py-1.5 text-right text-slate-900">
                    {editingLoc === r.location_code ? (
                      <input autoFocus type="number" min="0" className="w-20 border border-blue-500 rounded px-1 py-0.5 text-right text-sm" value={editQty} onChange={(e) => setEditQty(e.target.value)} onKeyDown={(e) => e.key === "Enter" && saveAdjustment(r.location_code)} />
                    ) : r.quantity}
                  </td>
                  {isPrivileged && (
                  <td className="py-1.5 text-right">
                    {editingLoc === r.location_code ? (
                      <div className="flex justify-end gap-2">
                        <button onClick={() => saveAdjustment(r.location_code)} className="text-emerald-700 hover:underline text-xs">Save</button>
                        <button onClick={() => setEditingLoc(null)} className="text-slate-400 hover:underline text-xs">Cancel</button>
                      </div>
                    ) : (
                      <button onClick={() => { setEditingLoc(r.location_code); setEditQty(String(r.quantity)); }} className="text-slate-400 hover:text-blue-700">
                        <Pencil className="w-3.5 h-3.5 inline" />
                      </button>
                    )}
                  </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>

          {isPrivileged && (
          <form onSubmit={addLocationStock} className="flex items-end gap-2 border-t border-slate-100 pt-3">
            <div className="flex-1"><Field label="Add stock at new location"><input className={inputCls} value={newLoc.location_code} onChange={(e) => setNewLoc({ ...newLoc, location_code: e.target.value })} placeholder="Location code" /></Field></div>
            <div className="w-28"><Field label="Quantity"><input className={inputCls} type="number" min="0" value={newLoc.quantity} onChange={(e) => setNewLoc({ ...newLoc, quantity: e.target.value })} /></Field></div>
            <button type="submit" className={`${btnSecondary} mb-3`}>Add</button>
          </form>
          )}
        </div>
      )}
    </div>
  );
}

// Generic small-file (bulk request lists, inbound receipt lists) reader.
// Unlike the SKU master importer, these don't need the COMBINED LOCATIONS
// format — just a flat sheet with a handful of columns.
function readSheetRows(file) {
  return new Promise((resolve, reject) => {
    file.arrayBuffer().then((buf) => {
      try {
        const wb = XLSX.read(buf, { type: "array" });
        const sheet = wb.Sheets[wb.SheetNames[0]];
        resolve(XLSX.utils.sheet_to_json(sheet, { defval: null }));
      } catch (err) { reject(err); }
    }).catch(reject);
  });
}
function findColumn(sampleRow, candidates) {
  const keys = Object.keys(sampleRow || {});
  for (const c of candidates) {
    const hit = keys.find((k) => k.trim().toLowerCase() === c);
    if (hit) return hit;
  }
  return null;
}

async function bulkInsert(rest, table, records, batchSize, setProgress) {
  for (let i = 0; i < records.length; i += batchSize) {
    const batch = records.slice(i, i + batchSize);
    await rest(table, { method: "POST", body: JSON.stringify(batch), prefer: "return=minimal" });
    if (setProgress) setProgress({ done: Math.min(i + batchSize, records.length), total: records.length });
  }
}

function BulkReplenishRequest({ rest, stores, onDone }) {
  const [fileName, setFileName] = useState("");
  const [parsed, setParsed] = useState([]);
  const [unmatchedStore, setUnmatchedStore] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [progress, setProgress] = useState(null);
  const [busy, setBusy] = useState(false);

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(""); setSuccess(""); setParsed([]); setUnmatchedStore("");
    setFileName(file.name);
    try {
      const rows = await readSheetRows(file);
      if (!rows.length) { setError("That file has no rows."); return; }
      const skuKey = findColumn(rows[0], ["sku_code", "sku code", "sku"]);
      const qtyKey = findColumn(rows[0], ["quantity", "qty", "qty_requested", "qty requested"]);
      const storeKey = findColumn(rows[0], ["store", "store_name", "store name", "destination"]);
      if (!skuKey || !storeKey) {
        setError("Expected columns for SKU code and store (quantity is optional — repeated SKU rows are counted automatically). Found: " + Object.keys(rows[0]).join(", "));
        return;
      }
      const storeByName = new Map(stores.map((s) => [s.name.trim().toLowerCase(), s.id]));
      // Group by sku+store and SUM quantities. If there's no quantity column,
      // each row counts as 1 unit — so a SKU scanned 5 times becomes qty 5,
      // exactly like your raw scan lists.
      const tally = new Map(); // key `${sku}|${storeId}` -> qty
      let firstUnmatched = "";
      for (const row of rows) {
        const sku = String(row[skuKey] ?? "").trim();
        const storeName = String(row[storeKey] ?? "").trim();
        if (!sku || !storeName) continue;
        const storeId = storeByName.get(storeName.toLowerCase());
        if (!storeId) { if (!firstUnmatched) firstUnmatched = storeName; continue; }
        const qty = qtyKey ? Number(row[qtyKey] ?? 1) || 1 : 1;
        const key = `${sku}|${storeId}`;
        tally.set(key, (tally.get(key) || 0) + qty);
      }
      const out = [...tally.entries()].map(([key, qty_requested]) => {
        const [sku_code, storeId] = key.split("|");
        return { sku_code, store_id: Number(storeId), qty_requested };
      });
      setUnmatchedStore(firstUnmatched);
      setParsed(out);
    } catch (err) {
      setError("Couldn't read that file: " + err.message);
    }
  };

  const runImport = async () => {
    setBusy(true); setError(""); setSuccess("");
    try {
      // Group into one ORDER per store, so the whole uploaded list becomes
      // a single order/invoice with many line items — not scattered
      // individual requests.
      const byStore = new Map();
      for (const row of parsed) {
        if (!byStore.has(row.store_id)) byStore.set(row.store_id, []);
        byStore.get(row.store_id).push(row);
      }
      const total = parsed.length;
      let done = 0;
      setProgress({ done: 0, total });
      let ordersCreated = 0;
      for (const [storeId, lines] of byStore.entries()) {
        const orderRows = await rest("replenishment_orders", { method: "POST", body: JSON.stringify({ store_id: storeId }), prefer: "return=representation" });
        const orderId = orderRows[0].id;
        const records = lines.map((l) => ({ sku_code: l.sku_code, store_id: l.store_id, qty_requested: l.qty_requested, order_id: orderId }));
        await bulkInsert(rest, "replenishment_requests", records, 500, (p) => setProgress({ done: done + p.done, total }));
        done += lines.length;
        ordersCreated += 1;
      }
      setSuccess(`Created ${ordersCreated} order(s) covering ${total} SKU lines.`);
      setParsed([]); setFileName(""); setProgress(null);
      onDone?.();
    } catch (err) {
      setError(err.message.includes("foreign key") ? "Some SKU codes in that file aren't in the master list yet — add them first (Dashboard or Bulk upload SKUs)." : err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`${card} max-w-lg`}>
      <p className="text-xs text-slate-500 mb-3">
        Upload a store's replenishment list (.xlsx or .csv) with columns for SKU code and store name. If your list has one row per unit (the same SKU repeated, e.g. from a scan), that's fine — repeats are automatically counted as quantity. A quantity column is optional. Every store in the file becomes one order — like a single invoice with multiple line items — ready to pick as one unit.
      </p>
      <Banner error={error} success={success} onClear={() => { setError(""); setSuccess(""); }} />
      <input type="file" accept=".xlsx,.xls,.csv" onChange={handleFile} className="text-sm mb-4" />
      {unmatchedStore && <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-3 py-2 mb-3">Some rows use a store name that doesn't match your store list (e.g. "{unmatchedStore}") — those rows were skipped. Store names must match exactly: {stores.map((s) => s.name).join(", ")}.</div>}
      {parsed.length > 0 && <div className="bg-slate-50 border border-slate-200 rounded-md px-3 py-2 text-sm mb-4">Found <strong>{parsed.length}</strong> valid line item(s) across <strong>{new Set(parsed.map((r) => r.store_id)).size}</strong> store order(s) in {fileName}.</div>}
      {progress && (
        <div className="mb-4">
          <div className="w-full bg-slate-200 rounded-full h-2 mb-1"><div className="bg-blue-700 h-2 rounded-full transition-all" style={{ width: `${(progress.done / progress.total) * 100}%` }} /></div>
          <div className="text-xs text-slate-500">{progress.done} / {progress.total}</div>
        </div>
      )}
      <button disabled={parsed.length === 0 || busy} onClick={runImport} className={btnPrimary}>{busy ? "Creating..." : `Create order(s) from ${parsed.length || ""} lines`}</button>
    </div>
  );
}

// Auto-assigns a put-away location per line: if the SKU already has stock
// somewhere, consolidate onto that location; otherwise claim the next
// truly empty location so different new SKUs don't collide on one spot.
async function planPutaway(rest, lines) {
  const uniqueSkus = [...new Set(lines.map((l) => l.sku_code))];
  const existingBySku = new Map();
  if (uniqueSkus.length) {
    const inList = uniqueSkus.map((s) => encodeURIComponent(s)).join(",");
    const existing = await rest(`sku_stock?select=sku_code,location_code,quantity&sku_code=in.(${inList})&order=quantity.desc`);
    (existing || []).forEach((r) => { if (!existingBySku.has(r.sku_code)) existingBySku.set(r.sku_code, r.location_code); });
  }
  let emptyQueue = [];
  try {
    const emptyRows = await rest(`empty_locations?select=location_code&order=location_code&limit=${lines.length + 20}`);
    emptyQueue = (emptyRows || []).map((r) => r.location_code);
  } catch { /* falls back to blank, user fills in manually if this errors */ }
  const usedEmpty = new Set();
  return lines.map((line) => {
    let location_code = existingBySku.get(line.sku_code);
    let isNew = false;
    if (!location_code) {
      location_code = emptyQueue.find((l) => !usedEmpty.has(l)) || "";
      if (location_code) usedEmpty.add(location_code);
      isNew = true;
    }
    return { ...line, location_code, isNew };
  });
}

function planPickAllocations(rpc, lines) {
  return Promise.all(lines.map(async (line) => {
    const locs = (await rpc("get_pick_locations", { p_sku: line.sku_code, p_qty: line.qty_remaining })) || [];
    let remaining = line.qty_remaining;
    const allocations = [];
    for (const l of locs) {
      if (remaining <= 0) break;
      const take = Math.min(l.available_qty, remaining);
      if (take > 0) { allocations.push({ location_code: l.location_code, qty: take }); remaining -= take; }
    }
    return { ...line, allocations, shortage: remaining };
  }));
}

function Replenishment({ rest, rpc }) {
  const [tab, setTab] = useState("new");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [stores, setStores] = useState([]);

  const [orderStoreId, setOrderStoreId] = useState("");
  const [orderLines, setOrderLines] = useState([{ sku_code: "", qty: "" }]);

  const [orders, setOrders] = useState([]);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [plan, setPlan] = useState([]);
  const [planLoading, setPlanLoading] = useState(false);
  const [pickMeta, setPickMeta] = useState({ party_name: "" });

  // Verify scan — scan mode: repeated scans of the same SKU tally a count,
  // matching how your floor staff actually work.
  const [verifyExpected, setVerifyExpected] = useState({ sku_code_requested: "", qty_requested: "" });
  const [verifyScanValue, setVerifyScanValue] = useState("");
  const [verifyScanned, setVerifyScanned] = useState({ sku_code: "", qty: 0 });
  const [verifyRefocusTick, setVerifyRefocusTick] = useState(0);

  useEffect(() => {
    rest("stores?select=id,name&order=name").then(setStores).catch((e) => setError(e.message));
  }, [rest]);

  const loadOpenOrders = useCallback(async () => {
    try {
      const rows = await rest("open_request_lines?select=request_id,order_id,sku_code,qty_requested,qty_picked,qty_remaining,store_name&qty_remaining=gt.0&order=order_id.desc.nullslast&limit=1000");
      if ((rows || []).length >= 1000) setError("Showing the first 1,000 open lines only. Finish these orders, then refresh to see the rest.");
      const groups = new Map();
      (rows || []).forEach((r) => {
        const key = r.order_id ?? `solo-${r.request_id}`;
        if (!groups.has(key)) groups.set(key, { orderId: r.order_id, storeName: r.store_name, lines: [] });
        groups.get(key).lines.push({ request_id: r.request_id, sku_code: r.sku_code, qty_requested: r.qty_requested, qty_picked: r.qty_picked, qty_remaining: r.qty_remaining });
      });
      setOrders([...groups.entries()].map(([key, v]) => ({ key, ...v })));
    } catch (err) { setError(err.message); }
  }, [rest]);

  useEffect(() => { if (tab === "pick") loadOpenOrders(); }, [tab, loadOpenOrders]);

  const updateLine = (i, patch) => setOrderLines((ls) => ls.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));
  const addLine = () => setOrderLines((ls) => [...ls, { sku_code: "", qty: "" }]);
  const removeLine = (i) => setOrderLines((ls) => ls.filter((_, idx) => idx !== i));

  const submitOrder = async (e) => {
    e.preventDefault();
    const validLines = orderLines.filter((l) => l.sku_code && Number(l.qty) > 0);
    if (!orderStoreId || validLines.length === 0) { setError("Pick a store and at least one SKU + quantity line."); return; }
    setError(""); setSuccess("");
    try {
      const orderRows = await rest("replenishment_orders", { method: "POST", body: JSON.stringify({ store_id: Number(orderStoreId) }), prefer: "return=representation" });
      const orderId = orderRows[0].id;
      const records = validLines.map((l) => ({ sku_code: l.sku_code, store_id: Number(orderStoreId), qty_requested: Number(l.qty), order_id: orderId }));
      await rest("replenishment_requests", { method: "POST", body: JSON.stringify(records), prefer: "return=minimal" });
      setSuccess(`Order created with ${validLines.length} line(s).`);
      setOrderLines([{ sku_code: "", qty: "" }]); setOrderStoreId("");
    } catch (err) { setError(err.message); }
  };

  const selectOrder = async (order) => {
    setSelectedOrder(order);
    setPlan([]);
    setError("");
    setPlanLoading(true);
    try {
      const result = await planPickAllocations(rpc, order.lines);
      setPlan(result);
    } catch (err) { setError(err.message); } finally { setPlanLoading(false); }
  };

  const confirmPick = async () => {
    if (!selectedOrder || plan.length === 0) return;
    setError(""); setSuccess("");
    try {
      const txns = [];
      plan.forEach((line) => {
        line.allocations.forEach((a) => {
          txns.push({ request_id: line.request_id, sku_code: line.sku_code, source_location: a.location_code, qty_picked: a.qty, qty_packed: a.qty, party_name: pickMeta.party_name });
        });
      });
      if (txns.length === 0) { setError("Nothing allocated — no stock available for any line."); return; }
      await rest("replenishment_transactions", { method: "POST", body: JSON.stringify(txns), prefer: "return=minimal" });
      // The database marks each request "issued" itself once it is fully picked,
      // and refuses any pick that would exceed the quantity requested.
      const shortLines = plan.filter((l) => l.shortage > 0);
      setSuccess(shortLines.length === 0
        ? `Order picked and dispatched — ${txns.length} pick(s) logged, stock updated.`
        : `Picked what was available (${txns.length} pick(s) logged). ${shortLines.length} line(s) still short — those stay open.`);
      setSelectedOrder(null); setPlan([]); setPickMeta({ party_name: "" });
      loadOpenOrders();
    } catch (err) {
      setError(err.message.includes("Over-pick blocked")
        ? "Someone else already picked part of this order. Nothing was changed — refresh the list and try again."
        : err.message);
      loadOpenOrders();
    }
  };

  // Scan mode for verification: scanning the same SKU repeatedly just
  // increments the counted quantity, matching how a physical count works.
  const handleVerifyScan = (code) => {
    setVerifyScanned((prev) => (prev.sku_code === code ? { ...prev, qty: prev.qty + 1 } : { sku_code: code, qty: 1 }));
    setVerifyScanValue("");
    setVerifyRefocusTick((t) => t + 1);
  };

  const resetVerifyScan = () => { setVerifyScanned({ sku_code: "", qty: 0 }); setVerifyScanValue(""); setVerifyRefocusTick((t) => t + 1); };

  const submitVerify = async () => {
    if (!verifyExpected.sku_code_requested) { setError("Enter the SKU that was on the pick list."); return; }
    if (!verifyScanned.sku_code) { setError("Scan at least one unit first."); return; }
    setError(""); setSuccess("");
    try {
      await rest("replenishment_list_items", {
        method: "POST",
        body: JSON.stringify({
          sku_code_requested: verifyExpected.sku_code_requested,
          qty_requested: Number(verifyExpected.qty_requested || 0),
          sku_code_scanned: verifyScanned.sku_code,
          qty_scanned: verifyScanned.qty,
        }),
      });
      const diff = verifyScanned.qty - Number(verifyExpected.qty_requested || 0);
      setSuccess(diff === 0 ? "Match confirmed, no variance." : `Logged with a variance of ${diff}.`);
      setVerifyExpected({ sku_code_requested: "", qty_requested: "" });
      resetVerifyScan();
    } catch (err) { setError(err.message); }
  };

  const tabBtn = (id, label) => (
    <button onClick={() => { setTab(id); setError(""); setSuccess(""); }} className={`px-3 py-1.5 text-sm rounded-md font-medium ${tab === id ? "bg-blue-700 text-white" : "text-slate-600 hover:bg-slate-100"}`}>
      {label}
    </button>
  );

  return (
    <div>
      <div className="flex gap-1 mb-4">
        {tabBtn("new", "New order")}
        {tabBtn("bulk", "Bulk request")}
        {tabBtn("pick", "Pick list")}
        {tabBtn("verify", "Verify scan")}
      </div>

      <Banner error={error} success={success} onClear={() => { setError(""); setSuccess(""); }} />

      {tab === "bulk" && <BulkReplenishRequest rest={rest} stores={stores} onDone={loadOpenOrders} />}

      {tab === "new" && (
        <form onSubmit={submitOrder} className={`${card} max-w-xl`}>
          <p className="text-xs text-slate-500 mb-3">Build one order with as many SKU lines as needed — like placing a customer's order — instead of creating requests one at a time.</p>
          <Field label="Destination store">
            <select className={inputCls} value={orderStoreId} onChange={(e) => setOrderStoreId(e.target.value)}>
              <option value="">Select a store</option>
              {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </Field>
          <div className="space-y-2 mb-3">
            {orderLines.map((line, i) => (
              <div key={i} className="flex gap-2 items-start">
                <div className="flex-1 min-w-0"><SkuSearchInput rest={rest} value={line.sku_code} onChange={(v) => updateLine(i, { sku_code: v })} onSelect={(r) => updateLine(i, { sku_code: r.sku_code })} placeholder="SKU code" /></div>
                <input className={`${inputCls} !w-20 shrink-0 bg-white text-slate-900`} type="text" inputMode="numeric" pattern="[0-9]*" placeholder="Qty" value={line.qty} onChange={(e) => updateLine(i, { qty: e.target.value.replace(/[^0-9]/g, "") })} />
                <button type="button" onClick={() => removeLine(i)} className="text-slate-400 hover:text-red-600 px-2 py-2 shrink-0">&times;</button>
              </div>
            ))}
          </div>
          <button type="button" onClick={addLine} className={`${btnSecondary} mb-4`}>+ Add another SKU</button>
          <div><button type="submit" className={btnPrimary}>Create order</button></div>
        </form>
      )}

      {tab === "pick" && (
        <div className="grid grid-cols-2 gap-5">
          <div className={card}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-900">Open orders</h3>
              <button onClick={loadOpenOrders} className="text-slate-400 hover:text-slate-700"><RefreshCw className="w-4 h-4" /></button>
            </div>
            <div className="space-y-1 max-h-96 overflow-auto">
              {orders.length === 0 && <div className="text-sm text-slate-400">No open orders.</div>}
              {orders.map((o) => (
                <button key={o.key} onClick={() => selectOrder(o)} className={`w-full text-left px-3 py-2 rounded-md text-sm border ${selectedOrder?.key === o.key ? "border-blue-600 bg-blue-50" : "border-slate-200 hover:bg-slate-50"}`}>
                  <div className="font-medium text-slate-900">{o.storeName || "—"} &middot; {o.lines.length} item{o.lines.length > 1 ? "s" : ""}</div>
                  <div className="text-xs text-slate-500">{o.lines.map((l) => `${l.sku_code} (${l.qty_remaining}${l.qty_picked > 0 ? ` left of ${l.qty_requested}` : ""})`).join(", ")}</div>
                </button>
              ))}
            </div>
          </div>

          <div className={card}>
            <h3 className="text-sm font-semibold text-slate-900 mb-3">Pick list {selectedOrder ? `— ${selectedOrder.storeName || "order"}` : ""}</h3>
            {!selectedOrder && <div className="text-sm text-slate-400">Select an order to auto-generate its pick list.</div>}
            {selectedOrder && planLoading && <div className="text-sm text-slate-400">Finding pick locations...</div>}
            {selectedOrder && !planLoading && (
              <>
                <table className="w-full text-sm mb-4">
                  <thead><tr className="text-left text-slate-500 border-b border-slate-200"><th className="py-1 font-medium">SKU</th><th className="py-1 font-medium">Pick from</th><th className="py-1 font-medium text-right">Qty</th></tr></thead>
                  <tbody>
                    {plan.map((line) => (
                      <tr key={line.request_id} className="border-b border-slate-100 last:border-0 align-top">
                        <td className="py-1 font-mono">{line.sku_code}</td>
                        <td className="py-1">
                          {line.allocations.length === 0 && <span className="text-red-600 text-xs">No stock available</span>}
                          {line.allocations.map((a) => <div key={a.location_code} className="font-mono text-xs">{a.location_code} <span className="text-slate-500">&times;{a.qty}</span></div>)}
                        </td>
                        <td className="py-1 text-right">
                          {line.qty_remaining}
                          {line.qty_picked > 0 && <div className="text-xs text-slate-500">of {line.qty_requested}, {line.qty_picked} done</div>}
                          {line.shortage > 0 && <div className="text-xs text-red-600">short {line.shortage}</div>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <Field label="Picked/packed by"><input className={inputCls} value={pickMeta.party_name} onChange={(e) => setPickMeta({ party_name: e.target.value })} /></Field>
                <button onClick={confirmPick} className={btnPrimary}>Confirm pick & dispatch order</button>
              </>
            )}
          </div>
        </div>
      )}

      {tab === "verify" && (
        <div className={`${card} max-w-md`}>
          <p className="text-xs text-slate-500 mb-3">Enter what the pick list expected, then scan the actual units pulled — scanning the same SKU again just adds to the count.</p>
          <div className="grid grid-cols-2 gap-3 mb-3">
            <Field label="SKU on pick list"><input className={inputCls} value={verifyExpected.sku_code_requested} onChange={(e) => setVerifyExpected({ ...verifyExpected, sku_code_requested: e.target.value })} /></Field>
            <Field label="Quantity on pick list"><input className={inputCls} type="number" value={verifyExpected.qty_requested} onChange={(e) => setVerifyExpected({ ...verifyExpected, qty_requested: e.target.value })} /></Field>
          </div>
          <div className="mb-3">
            <span className="block text-xs font-medium text-slate-500 mb-1">Scan actual units</span>
            <ScanField value={verifyScanValue} onChange={setVerifyScanValue} onScan={handleVerifyScan} refocusKey={verifyRefocusTick} placeholder="Scan a unit, then press Enter" />
          </div>
          {verifyScanned.sku_code && (
            <div className="bg-slate-50 border border-slate-200 rounded-md px-3 py-2 mb-3 text-sm flex items-center justify-between">
              <span>Scanned <span className="font-mono">{verifyScanned.sku_code}</span> &times; <strong>{verifyScanned.qty}</strong></span>
              <button onClick={resetVerifyScan} className="text-xs text-slate-400 hover:underline">Reset</button>
            </div>
          )}
          <button onClick={submitVerify} className={btnPrimary}>Log verification</button>
        </div>
      )}
    </div>
  );
}

function Inbound({ rest }) {
  const [meta, setMeta] = useState({ party_name: "", txn_type: "purchase" });
  const [lines, setLines] = useState([]);
  const [entryMode, setEntryMode] = useState("scan"); // "scan" | "manual"
  const [scanValue, setScanValue] = useState("");
  const [scanFlash, setScanFlash] = useState(null); // {sku_code, qty} briefly, for visual confirmation
  const [refocusTick, setRefocusTick] = useState(0);
  const [fileName, setFileName] = useState("");
  const [plan, setPlan] = useState(null); // null until generated
  const [planLoading, setPlanLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);

  const updateLine = (i, patch) => setLines((ls) => ls.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));
  const addLine = () => setLines((ls) => [...ls, { sku_code: "", qty: "" }]);
  const removeLine = (i) => setLines((ls) => ls.filter((_, idx) => idx !== i));

  // Each scan = one physical unit. Scanning the same SKU again just
  // increments its quantity — no typing needed at all for a normal receipt.
  const handleScan = (code) => {
    setLines((ls) => {
      const idx = ls.findIndex((l) => l.sku_code === code);
      if (idx === -1) return [...ls, { sku_code: code, qty: "1" }];
      const copy = [...ls];
      copy[idx] = { ...copy[idx], qty: String(Number(copy[idx].qty || 0) + 1) };
      return copy;
    });
    setScanFlash({ sku_code: code, at: Date.now() });
    setScanValue("");
    setRefocusTick((t) => t + 1);
  };

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(""); setSuccess(""); setPlan(null);
    setFileName(file.name);
    try {
      const rows = await readSheetRows(file);
      if (!rows.length) { setError("That file has no rows."); return; }
      const skuKey = findColumn(rows[0], ["sku_code", "sku code", "sku"]);
      const qtyKey = findColumn(rows[0], ["quantity", "qty", "qty_put_away", "put away", "put_away"]);
      if (!skuKey) {
        setError("Expected a column for SKU code (quantity is optional — repeated SKU rows, like a raw scan list, are counted automatically). Found: " + Object.keys(rows[0]).join(", "));
        return;
      }
      // Group by sku and SUM quantities — a raw scan list (same SKU repeated
      // once per unit) becomes one line with the total quantity.
      const tally = new Map();
      for (const row of rows) {
        const sku = String(row[skuKey] ?? "").trim();
        if (!sku) continue;
        const qty = qtyKey ? Number(row[qtyKey] ?? 1) || 1 : 1;
        tally.set(sku, (tally.get(sku) || 0) + qty);
      }
      setLines([...tally.entries()].map(([sku_code, qty]) => ({ sku_code, qty: String(qty) })));
    } catch (err) {
      setError("Couldn't read that file: " + err.message);
    }
  };

  const generatePlan = async () => {
    const validLines = lines.filter((l) => l.sku_code && Number(l.qty) > 0).map((l) => ({ sku_code: l.sku_code, qty: Number(l.qty) }));
    if (!meta.party_name) { setError("Enter the supplier/vendor name for this shipment."); return; }
    if (validLines.length === 0) { setError("Scan or add at least one SKU, or upload a packing list."); return; }
    setError(""); setSuccess(""); setPlanLoading(true);
    try {
      const result = await planPutaway(rest, validLines);
      setPlan(result);
    } catch (err) {
      setError(err.message);
    } finally {
      setPlanLoading(false);
    }
  };

  const updatePlanLocation = (i, location_code) => setPlan((p) => p.map((l, idx) => (idx === i ? { ...l, location_code } : l)));

  const confirmPutaway = async () => {
    if (!plan) return;
    const missing = plan.filter((l) => !l.location_code);
    if (missing.length > 0) { setError(`${missing.length} line(s) have no assigned location — fill them in manually before confirming (you may be out of empty locations).`); return; }
    setBusy(true); setError(""); setSuccess("");
    try {
      const records = plan.map((l) => ({
        sku_code: l.sku_code,
        txn_type: meta.txn_type,
        party_name: meta.party_name,
        qty_picked: l.qty,
        qty_packed: l.qty,
        qty_put_away: l.qty,
        destination_location: l.location_code,
      }));
      await bulkInsert(rest, "inbound_transactions", records, 500);
      setSuccess(`Put away ${plan.length} SKU(s) from ${meta.party_name}. Stock updated at every assigned location.`);
      setPlan(null); setLines([]); setFileName(""); setMeta({ party_name: "", txn_type: "purchase" });
    } catch (err) {
      setError(err.message.includes("foreign key") ? "Some SKU codes aren't in the master list yet — add them first (Dashboard or Bulk upload SKUs)." : err.message);
    } finally {
      setBusy(false);
    }
  };

  const totalUnits = lines.reduce((s, l) => s + (Number(l.qty) || 0), 0);

  return (
    <div>
      <h2 className="text-base font-semibold text-slate-900 mb-4">Receive inbound shipment</h2>
      <Banner error={error} success={success} onClear={() => { setError(""); setSuccess(""); }} />

      {!plan && (
        <div className={`${card} max-w-xl`}>
          <p className="text-xs text-slate-500 mb-3">Locations are assigned automatically once you're done: existing SKUs consolidate onto their current shelf, new SKUs claim the next empty one.</p>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Supplier / vendor name"><input className={inputCls} value={meta.party_name} onChange={(e) => setMeta({ ...meta, party_name: e.target.value })} placeholder="e.g. Aramex" /></Field>
            <Field label="Transaction type">
              <select className={inputCls} value={meta.txn_type} onChange={(e) => setMeta({ ...meta, txn_type: e.target.value })}>
                <option value="purchase">Purchase</option>
                <option value="returns">Returns</option>
                <option value="retrieval">Retrieval</option>
              </select>
            </Field>
          </div>

          <div className="flex gap-1 my-3">
            <button onClick={() => setEntryMode("scan")} className={`px-3 py-1.5 text-sm rounded-md font-medium ${entryMode === "scan" ? "bg-blue-700 text-white" : "text-slate-600 hover:bg-slate-100"}`}>Scan mode</button>
            <button onClick={() => setEntryMode("manual")} className={`px-3 py-1.5 text-sm rounded-md font-medium ${entryMode === "manual" ? "bg-blue-700 text-white" : "text-slate-600 hover:bg-slate-100"}`}>Manual entry</button>
          </div>

          {entryMode === "scan" && (
            <div className="mb-4">
              <span className="block text-xs font-medium text-slate-500 mb-1">Scan each unit — the same SKU scanned again just adds to its count</span>
              <ScanField value={scanValue} onChange={setScanValue} onScan={handleScan} refocusKey={refocusTick} placeholder="Scan or type a SKU code, then press Enter" />
              {scanFlash && <div className="text-xs text-emerald-700 mt-1">✓ counted {scanFlash.sku_code}</div>}
            </div>
          )}

          {entryMode === "manual" && (
            <div className="space-y-2 mb-3">
              {lines.length === 0 && <div className="text-sm text-slate-400 mb-2">No lines yet — add one below.</div>}
              {lines.map((line, i) => (
                <div key={i} className="flex gap-2 items-start">
                  <div className="flex-1 min-w-0"><SkuSearchInput rest={rest} value={line.sku_code} onChange={(v) => updateLine(i, { sku_code: v })} onSelect={(r) => updateLine(i, { sku_code: r.sku_code })} placeholder="SKU code" /></div>
                  <input className={`${inputCls} !w-20 shrink-0 bg-white text-slate-900`} type="text" inputMode="numeric" pattern="[0-9]*" placeholder="Qty" value={line.qty} onChange={(e) => updateLine(i, { qty: e.target.value.replace(/[^0-9]/g, "") })} />
                  <button type="button" onClick={() => removeLine(i)} className="text-slate-400 hover:text-red-600 px-2 py-2 shrink-0">&times;</button>
                </div>
              ))}
              <button type="button" onClick={addLine} className={btnSecondary}>+ Add another SKU</button>
            </div>
          )}

          <div className="mb-3">
            <span className="block text-xs font-medium text-slate-500 mb-1">Or upload a packing list (fills in the lines below, works with either mode)</span>
            <input type="file" accept=".xlsx,.xls,.csv" onChange={handleFile} className="text-sm" />
            {fileName && <div className="text-xs text-slate-500 mt-1">Loaded from {fileName}</div>}
          </div>

          {lines.length > 0 && (
            <div className="bg-slate-50 border border-slate-200 rounded-md px-3 py-2 mb-4 text-sm">
              <div className="flex justify-between mb-1"><span className="font-medium text-slate-700">{lines.length} SKU line(s), {totalUnits} unit(s) total</span></div>
              <div className="max-h-32 overflow-auto space-y-1">
                {lines.map((l, i) => (
                  <div key={i} className="flex items-center justify-between text-xs">
                    <span className="font-mono">{l.sku_code}</span>
                    <div className="flex items-center gap-2">
                      <input className="border border-slate-300 rounded px-1.5 py-0.5 w-14 text-right" type="number" min="0" value={l.qty} onChange={(e) => updateLine(i, { qty: e.target.value })} />
                      <button onClick={() => removeLine(i)} className="text-slate-400 hover:text-red-600">&times;</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div><button onClick={generatePlan} disabled={planLoading} className={btnPrimary}>{planLoading ? "Assigning locations..." : "Generate putaway list"}</button></div>
        </div>
      )}

      {plan && (
        <div className={`${card} max-w-2xl`}>
          <h3 className="text-sm font-semibold text-slate-900 mb-1">Putaway list — {meta.party_name}</h3>
          <p className="text-xs text-slate-500 mb-3">Review the assigned locations below (edit any that need correcting), then confirm to log receipt and update stock.</p>
          <table className="w-full text-sm mb-4">
            <thead><tr className="text-left text-slate-500 border-b border-slate-200"><th className="py-1 font-medium">SKU</th><th className="py-1 font-medium text-right">Qty</th><th className="py-1 font-medium">Put away at</th></tr></thead>
            <tbody>
              {plan.map((l, i) => (
                <tr key={i} className="border-b border-slate-100 last:border-0">
                  <td className="py-1 font-mono">{l.sku_code}</td>
                  <td className="py-1 text-right">{l.qty}</td>
                  <td className="py-1">
                    <input className={`${inputCls} font-mono text-xs py-1`} value={l.location_code} onChange={(e) => updatePlanLocation(i, e.target.value)} placeholder={!l.location_code ? "No empty location found — enter one" : ""} />
                    {l.isNew && <span className="text-xs text-blue-600 ml-1">new bin</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex gap-2">
            <button onClick={confirmPutaway} disabled={busy} className={btnPrimary}>{busy ? "Confirming..." : "Confirm putaway"}</button>
            <button onClick={() => setPlan(null)} className={btnSecondary}>Back to edit</button>
          </div>
        </div>
      )}
    </div>
  );
}

const PAGE_SIZE = 25;

function Pager({ page, setPage, hasMore }) {
  return (
    <div className="flex items-center justify-between mt-3">
      <button disabled={page === 0} onClick={() => setPage((p) => Math.max(0, p - 1))} className={`${btnSecondary} !py-1 !px-2`}>
        <ChevronLeft className="w-4 h-4" />
      </button>
      <span className="text-xs text-slate-500">Page {page + 1}</span>
      <button disabled={!hasMore} onClick={() => setPage((p) => p + 1)} className={`${btnSecondary} !py-1 !px-2`}>
        <ChevronRight className="w-4 h-4" />
      </button>
    </div>
  );
}

function StockOverview({ rest }) {
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const from = page * PAGE_SIZE;
      const to = from + PAGE_SIZE; // fetch one extra to know if there's a next page
      const filter = search ? `&sku_code=ilike.*${encodeURIComponent(search)}*` : "";
      const data = await rest(`sku_totals?select=sku_code,total_qty,location_breakdown&order=sku_code${filter}&limit=${PAGE_SIZE + 1}&offset=${from}`);
      setHasMore((data || []).length > PAGE_SIZE);
      setRows((data || []).slice(0, PAGE_SIZE));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [rest, page, search]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { setPage(0); }, [search]);

  return (
    <div>
      <h2 className="text-base font-semibold text-slate-900 mb-4">Stock on hand</h2>
      <Banner error={error} onClear={() => setError("")} />
      <div className={`${card} mb-4`}>
        <Field label="Search SKU code">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input className={`${inputCls} pl-9`} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Type a SKU code to filter" />
          </div>
        </Field>
      </div>
      <div className={card}>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-slate-500 border-b border-slate-200">
              <th className="py-1.5 font-medium">SKU code</th>
              <th className="py-1.5 font-medium text-right">Total qty</th>
              <th className="py-1.5 font-medium">Locations (code:qty)</th>
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={3} className="py-3 text-slate-400">Loading...</td></tr>}
            {!loading && rows.length === 0 && <tr><td colSpan={3} className="py-3 text-slate-400">No SKUs found.</td></tr>}
            {rows.map((r) => (
              <tr key={r.sku_code} className="border-b border-slate-100 last:border-0 align-top">
                <td className="py-1.5 font-mono text-slate-800 whitespace-nowrap">{r.sku_code}</td>
                <td className="py-1.5 text-right text-slate-900 whitespace-nowrap">{r.total_qty}</td>
                <td className="py-1.5 text-slate-500 text-xs">{r.location_breakdown}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <Pager page={page} setPage={setPage} hasMore={hasMore} />
      </div>
    </div>
  );
}

function Ledger({ rest }) {
  const [skuFilter, setSkuFilter] = useState("");
  const [rows, setRows] = useState([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const from = page * PAGE_SIZE;
      const filter = skuFilter ? `&sku_code=ilike.*${encodeURIComponent(skuFilter)}*` : "";
      const data = await rest(`transaction_ledger?select=*&order=created_at.desc${filter}&limit=${PAGE_SIZE + 1}&offset=${from}`);
      setHasMore((data || []).length > PAGE_SIZE);
      setRows((data || []).slice(0, PAGE_SIZE));
    } catch (err) {
      setError(err.message.includes("relation") ? "Run schema_patch_2.sql in Supabase first to enable the ledger view." : err.message);
    } finally {
      setLoading(false);
    }
  }, [rest, page, skuFilter]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { setPage(0); }, [skuFilter]);

  return (
    <div>
      <h2 className="text-base font-semibold text-slate-900 mb-4">Transaction ledger</h2>
      <Banner error={error} onClear={() => setError("")} />
      <div className={`${card} mb-4`}>
        <Field label="Filter by SKU code">
          <input className={inputCls} value={skuFilter} onChange={(e) => setSkuFilter(e.target.value)} placeholder="Leave blank to see everything" />
        </Field>
      </div>
      <div className={card}>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-slate-500 border-b border-slate-200">
              <th className="py-1.5 font-medium">Type</th>
              <th className="py-1.5 font-medium">SKU</th>
              <th className="py-1.5 font-medium">Date</th>
              <th className="py-1.5 font-medium">Party</th>
              <th className="py-1.5 font-medium">Location</th>
              <th className="py-1.5 font-medium text-right">Qty</th>
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={6} className="py-3 text-slate-400">Loading...</td></tr>}
            {!loading && rows.length === 0 && <tr><td colSpan={6} className="py-3 text-slate-400">No transactions yet.</td></tr>}
            {rows.map((r) => (
              <tr key={`${r.txn_kind}-${r.id}`} className="border-b border-slate-100 last:border-0">
                <td className="py-1.5">
                  <span className={`text-xs px-1.5 py-0.5 rounded ${r.txn_kind === "inbound" ? "bg-emerald-50 text-emerald-700" : "bg-blue-50 text-blue-700"}`}>{r.txn_kind}</span>
                </td>
                <td className="py-1.5 font-mono">{r.sku_code}</td>
                <td className="py-1.5 text-slate-500 text-xs">{r.txn_date}</td>
                <td className="py-1.5">{r.party_name}</td>
                <td className="py-1.5 font-mono text-xs">{r.location}</td>
                <td className="py-1.5 text-right">{r.quantity}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <Pager page={page} setPage={setPage} hasMore={hasMore} />
      </div>
    </div>
  );
}

function Summary({ rest, rpc }) {
  const [rows, setRows] = useState([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // A count session covers many different SKUs at once — scan a unit,
  // it tallies onto that SKU; scan a different SKU next, it starts (or adds
  // to) that one. Submitting logs every unique SKU's counted quantity.
  const [tally, setTally] = useState({}); // { sku_code: qty }
  const [scanValue, setScanValue] = useState("");
  const [refocusTick, setRefocusTick] = useState(0);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const from = page * PAGE_SIZE;
      const data = await rest(`stock_counts?select=sku_code,count_date,open_stock,close_stock,counted_qty,difference&order=count_date.desc&limit=${PAGE_SIZE + 1}&offset=${from}`);
      setHasMore((data || []).length > PAGE_SIZE);
      setRows((data || []).slice(0, PAGE_SIZE));
    } catch (err) {
      setError(err.message);
    }
  }, [rest, page]);

  useEffect(() => { load(); }, [load]);

  const handleScan = (code) => {
    setTally((prev) => ({ ...prev, [code]: (prev[code] || 0) + 1 }));
    setScanValue("");
    setRefocusTick((t) => t + 1);
  };

  const updateTallyQty = (sku, qty) => setTally((prev) => ({ ...prev, [sku]: Number(qty.replace(/[^0-9]/g, "")) || 0 }));
  const removeTallyEntry = (sku) => setTally((prev) => { const c = { ...prev }; delete c[sku]; return c; });

  const submitAllCounts = async () => {
    const entries = Object.entries(tally);
    if (entries.length === 0) { setError("Scan at least one unit first."); return; }
    setBusy(true); setError(""); setSuccess("");
    try {
      for (const [sku_code, counted_qty] of entries) {
        await rpc("record_daily_count", { p_sku: sku_code, p_counted_qty: counted_qty });
      }
      setSuccess(`Logged counts for ${entries.length} unique SKU(s).`);
      setTally({});
      setPage(0);
      load();
    } catch (err) {
      setError(err.message.includes("does not exist") ? "Run schema_patch_2.sql in Supabase first to enable daily counts." : err.message);
    } finally {
      setBusy(false);
    }
  };

  const tallyEntries = Object.entries(tally);

  return (
    <div>
      <h2 className="text-base font-semibold text-slate-900 mb-4">Daily summary</h2>
      <Banner error={error} success={success} onClear={() => { setError(""); setSuccess(""); }} />

      <div className={`${card} max-w-lg mb-5`}>
        <p className="text-xs text-slate-500 mb-3">Count as many different SKUs as you need in one session — scan a unit and it tallies onto that SKU; scan a different SKU next and it starts its own tally. Open/close stock and variance are calculated automatically once you submit.</p>
        <div className="mb-3">
          <span className="block text-xs font-medium text-slate-500 mb-1">Scan a unit</span>
          <ScanField value={scanValue} onChange={setScanValue} onScan={handleScan} refocusKey={refocusTick} placeholder="Scan or type a SKU code, then press Enter" />
        </div>

        {tallyEntries.length > 0 && (
          <div className="bg-slate-50 border border-slate-200 rounded-md px-3 py-2 mb-3">
            <div className="text-xs font-medium text-slate-600 mb-2">{tallyEntries.length} unique SKU(s) counted this session</div>
            <div className="max-h-48 overflow-auto space-y-1">
              {tallyEntries.map(([sku, qty]) => (
                <div key={sku} className="flex items-center justify-between text-sm">
                  <span className="font-mono">{sku}</span>
                  <div className="flex items-center gap-2">
                    <input className="border border-slate-300 rounded px-1.5 py-0.5 w-16 text-right text-xs bg-white text-slate-900" type="text" inputMode="numeric" pattern="[0-9]*" value={qty} onChange={(e) => updateTallyQty(sku, e.target.value)} />
                    <button onClick={() => removeTallyEntry(sku)} className="text-slate-400 hover:text-red-600">&times;</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <button onClick={submitAllCounts} disabled={busy || tallyEntries.length === 0} className={btnPrimary}>{busy ? "Logging..." : `Log counts for ${tallyEntries.length || ""} SKU(s)`}</button>
      </div>

      <div className={card}>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-slate-500 border-b border-slate-200">
              <th className="py-1.5 font-medium">SKU</th>
              <th className="py-1.5 font-medium">Date</th>
              <th className="py-1.5 font-medium text-right">Open</th>
              <th className="py-1.5 font-medium text-right">Close</th>
              <th className="py-1.5 font-medium text-right">Counted</th>
              <th className="py-1.5 font-medium text-right">Difference</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={6} className="py-3 text-slate-400">No counts logged yet.</td></tr>}
            {rows.map((r) => (
              <tr key={`${r.sku_code}-${r.count_date}`} className="border-b border-slate-100 last:border-0">
                <td className="py-1.5 font-mono">{r.sku_code}</td>
                <td className="py-1.5 text-slate-500 text-xs">{r.count_date}</td>
                <td className="py-1.5 text-right">{r.open_stock}</td>
                <td className="py-1.5 text-right">{r.close_stock}</td>
                <td className="py-1.5 text-right">{r.counted_qty}</td>
                <td className={`py-1.5 text-right font-medium ${r.difference === 0 ? "text-emerald-700" : "text-red-600"}`}>{r.difference}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <Pager page={page} setPage={setPage} hasMore={hasMore} />
      </div>
    </div>
  );
}

// Parses either:
//  (a) the legacy "SKU Master List" export: columns include SKU CODE + COMBINED LOCATIONS
//      (a comma-separated list of location codes, repeats = extra units at that location)
//  (b) a flat format: columns sku_code, location_code, quantity (one row per sku+location)
function parseInventoryRows(rows) {
  if (!rows.length) return [];
  const headerKeys = Object.keys(rows[0]).map((k) => k.trim().toUpperCase());
  // Aggregate globally across the WHOLE file, not just within one row —
  // the same SKU can legitimately appear on multiple rows (or the same
  // SKU+location combination can repeat), and Postgres refuses to update
  // the same conflict target twice within a single batch insert.
  const tally = new Map(); // key `${sku}|${location}` -> summed quantity

  const bump = (sku, location, qty) => {
    if (!sku || !location) return;
    const key = `${sku}|${location}`;
    tally.set(key, (tally.get(key) || 0) + qty);
  };

  if (headerKeys.includes("SKU CODE") && headerKeys.includes("COMBINED LOCATIONS")) {
    for (const row of rows) {
      const sku = String(row["SKU CODE"] ?? "").trim();
      const combined = row["COMBINED LOCATIONS"];
      if (!sku || !combined) continue;
      String(combined).split(",").map((s) => s.trim()).filter(Boolean).forEach((loc) => bump(sku, loc, 1));
    }
  } else {
    // flat format - find columns case-insensitively
    const findKey = (target) => Object.keys(rows[0]).find((k) => k.trim().toLowerCase() === target);
    const skuKey = findKey("sku_code") || findKey("sku code");
    const locKey = findKey("location_code") || findKey("location");
    const qtyKey = findKey("quantity") || findKey("qty");
    if (!skuKey || !locKey) return [];
    for (const row of rows) {
      const sku = String(row[skuKey] ?? "").trim();
      const loc = String(row[locKey] ?? "").trim();
      if (!sku || !loc) continue;
      bump(sku, loc, Number(row[qtyKey] ?? 1) || 1);
    }
  }

  return [...tally.entries()].map(([key, quantity]) => {
    const [sku_code, location_code] = key.split("|");
    return { sku_code, location_code, quantity };
  });
}

function BulkUpload({ rest }) {
  const [fileName, setFileName] = useState("");
  const [parsed, setParsed] = useState([]);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [progress, setProgress] = useState(null); // {phase, done, total}
  const [busy, setBusy] = useState(false);

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(""); setSuccess(""); setParsed([]);
    setFileName(file.name);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const sheetName = wb.SheetNames.find((n) => n.toLowerCase().includes("master")) || wb.SheetNames[0];
      const sheet = wb.Sheets[sheetName];
      // Find the real header row (skip title rows that are common in exported sheets)
      const raw = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: null });
      let headerRowIdx = raw.findIndex((r) => r.some((c) => String(c ?? "").toUpperCase().includes("SKU")));
      if (headerRowIdx === -1) headerRowIdx = 0;
      const rows = XLSX.utils.sheet_to_json(sheet, { range: headerRowIdx, defval: null });
      const result = parseInventoryRows(rows);
      if (result.length === 0) setError("Couldn't find recognizable columns. Expected 'SKU CODE' + 'COMBINED LOCATIONS', or 'sku_code' + 'location_code' (+ optional 'quantity').");
      setParsed(result);
    } catch (err) {
      setError("Couldn't read that file: " + err.message);
    }
  };

  // Sends one array of objects per request with an upsert Prefer header —
  // this is a real bulk insert (one round trip per batch), not one call per row.
  const bulkUpsert = async (table, records, onConflict, batchSize) => {
    for (let i = 0; i < records.length; i += batchSize) {
      const batch = records.slice(i, i + batchSize);
      await rest(`${table}?on_conflict=${onConflict}`, {
        method: "POST",
        body: JSON.stringify(batch),
        prefer: "resolution=merge-duplicates,return=minimal",
      });
      setProgress((p) => ({ ...p, done: Math.min(i + batchSize, records.length) }));
    }
  };

  const runImport = async () => {
    setBusy(true); setError(""); setSuccess("");
    try {
      const uniqueSkuList = [...new Set(parsed.map((r) => r.sku_code))].map((sku_code) => ({ sku_code }));
      const uniqueLocList = [...new Set(parsed.map((r) => r.location_code))].map((location_code) => ({ location_code }));

      setProgress({ phase: `Uploading ${uniqueSkuList.length} unique SKUs`, done: 0, total: uniqueSkuList.length });
      await bulkUpsert("skus", uniqueSkuList, "sku_code", 2000);

      setProgress({ phase: `Uploading ${uniqueLocList.length} unique locations`, done: 0, total: uniqueLocList.length });
      await bulkUpsert("locations", uniqueLocList, "location_code", 2000);

      setProgress({ phase: `Uploading ${parsed.length} stock levels`, done: 0, total: parsed.length });
      await bulkUpsert("sku_stock", parsed, "sku_code,location_code", 1000);

      setSuccess(`Imported ${uniqueSkuList.length} SKUs across ${parsed.length} SKU/location rows.`);
      setParsed([]); setFileName(""); setProgress(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const uniqueSkus = new Set(parsed.map((r) => r.sku_code)).size;

  return (
    <div>
      <h2 className="text-base font-semibold text-slate-900 mb-4">Bulk upload SKUs</h2>
      <Banner error={error} success={success} onClear={() => { setError(""); setSuccess(""); }} />
      <div className={`${card} max-w-lg`}>
        <p className="text-xs text-slate-500 mb-3">
          Upload your SKU Master List export (.xlsx or .csv) directly — the "COMBINED LOCATIONS" column is understood automatically.
          Built for large files (150,000+ SKUs) using real batch inserts, not one row at a time.
          Existing SKUs are updated; new ones are created. Safe to re-run any time to sync your latest count.
        </p>
        <input type="file" accept=".xlsx,.xls,.csv" onChange={handleFile} className="text-sm mb-4" />
        {parsed.length > 0 && (
          <div className="bg-slate-50 border border-slate-200 rounded-md px-3 py-2 text-sm mb-4">
            Found <strong>{uniqueSkus}</strong> unique SKUs across <strong>{parsed.length}</strong> SKU/location rows in {fileName}.
          </div>
        )}
        {progress && (
          <div className="mb-4">
            <div className="text-xs text-slate-600 mb-1">{progress.phase}</div>
            <div className="w-full bg-slate-200 rounded-full h-2 mb-1">
              <div className="bg-blue-700 h-2 rounded-full transition-all" style={{ width: `${(progress.done / progress.total) * 100}%` }} />
            </div>
            <div className="text-xs text-slate-500">{progress.done} / {progress.total}</div>
          </div>
        )}
        <button disabled={parsed.length === 0 || busy} onClick={runImport} className={btnPrimary}>
          {busy ? "Importing..." : `Import ${parsed.length || ""} rows`}
        </button>
      </div>
    </div>
  );
}

function ManageLocations({ rest, rpc }) {
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [fileName, setFileName] = useState("");
  const [parsedCodes, setParsedCodes] = useState([]);
  const [uploadProgress, setUploadProgress] = useState(null);
  const [busy, setBusy] = useState(false);

  const [range, setRange] = useState({ prefix: "", start: "", end: "" });

  const [filterText, setFilterText] = useState("");
  const [previewRows, setPreviewRows] = useState(null);

  const [orphaned, setOrphaned] = useState([]);
  const [moveTarget, setMoveTarget] = useState({});

  const loadSummary = useCallback(async () => {
    try {
      const r = await rpc("location_summary", {});
      const row = Array.isArray(r) ? r[0] : r;
      setSummary({ active: Number(row?.active_count ?? 0), inactive: Number(row?.inactive_count ?? 0), empty: Number(row?.empty_count ?? 0) });
    } catch { /* summary is a nice-to-have, ignore failures */ }
  }, [rpc]);

  const loadOrphaned = useCallback(async () => {
    try {
      const rows = await rest("orphaned_stock?select=sku_code,location_code,quantity&order=location_code");
      setOrphaned(rows || []);
    } catch (err) {
      // don't surface as an error banner if the patch simply hasn't been run yet
      if (!err.message.includes("does not exist")) setError(err.message);
    }
  }, [rest]);

  useEffect(() => { loadSummary(); loadOrphaned(); }, [loadSummary, loadOrphaned]);

  const reactivateLocation = async (location_code) => {
    setError(""); setSuccess("");
    try {
      await rest(`locations?location_code=eq.${encodeURIComponent(location_code)}`, { method: "PATCH", body: JSON.stringify({ is_active: true }), prefer: "return=minimal" });
      setSuccess(`${location_code} reactivated — its stock is no longer flagged as orphaned.`);
      loadOrphaned(); loadSummary();
    } catch (err) { setError(err.message); }
  };

  const moveStock = async (row) => {
    const key = `${row.sku_code}|${row.location_code}`;
    const newLoc = (moveTarget[key] || "").trim();
    if (!newLoc) { setError("Enter a destination location first."); return; }
    setError(""); setSuccess("");
    try {
      await rpc("adjust_stock", { p_sku: row.sku_code, p_location: newLoc, p_new_qty: row.quantity, p_reason: `Relocated from inactive ${row.location_code}` });
      await rpc("adjust_stock", { p_sku: row.sku_code, p_location: row.location_code, p_new_qty: 0, p_reason: "Relocated off inactive location" });
      setSuccess(`Moved ${row.quantity} of ${row.sku_code} from ${row.location_code} to ${newLoc}.`);
      setMoveTarget((m) => { const c = { ...m }; delete c[key]; return c; });
      loadOrphaned(); loadSummary();
    } catch (err) { setError(err.message); }
  };

  // Reads either a proper location_code column, OR — matching your rack
  // sheet — a headerless grid where every non-blank cell is a location code.
  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(""); setSuccess(""); setParsedCodes([]);
    setFileName(file.name);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const asObjects = XLSX.utils.sheet_to_json(sheet, { defval: null });
      const headerKey = asObjects.length ? findColumn(asObjects[0], ["location_code", "location", "code"]) : null;
      let codes = [];
      if (headerKey) {
        codes = asObjects.map((r) => String(r[headerKey] ?? "").trim()).filter(Boolean);
      } else {
        const raw = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: null });
        raw.forEach((row) => row.forEach((cell) => { if (cell !== null && cell !== undefined && String(cell).trim()) codes.push(String(cell).trim()); }));
      }
      setParsedCodes([...new Set(codes)]);
    } catch (err) {
      setError("Couldn't read that file: " + err.message);
    }
  };

  const uploadCodes = async (codes, doneMsg) => {
    setBusy(true); setError(""); setSuccess("");
    setUploadProgress({ done: 0, total: codes.length });
    try {
      const records = codes.map((location_code) => ({ location_code }));
      const batchSize = 1000;
      for (let i = 0; i < records.length; i += batchSize) {
        const batch = records.slice(i, i + batchSize);
        await rest("locations?on_conflict=location_code", { method: "POST", body: JSON.stringify(batch), prefer: "resolution=merge-duplicates,return=minimal" });
        setUploadProgress({ done: Math.min(i + batchSize, records.length), total: records.length });
      }
      setSuccess(doneMsg(codes.length));
      setParsedCodes([]); setFileName(""); setUploadProgress(null);
      loadSummary();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const generateRangeCodes = () => {
    const start = Number(range.start), end = Number(range.end);
    if (!range.prefix || !start || !end || end < start) return [];
    const codes = [];
    for (let i = start; i <= end; i++) codes.push(`${range.prefix}${i}`);
    return codes;
  };

  const previewFilter = async () => {
    if (!filterText) { setError("Enter text to match against location codes first."); return; }
    setError("");
    try {
      const rows = await rest(`locations?select=location_code,is_active&location_code=ilike.*${encodeURIComponent(filterText)}*&order=location_code&limit=500`);
      setPreviewRows(rows || []);
    } catch (err) { setError(err.message); }
  };

  const applyFilter = async (activeValue) => {
    setError(""); setSuccess("");
    try {
      await rest(`locations?location_code=ilike.*${encodeURIComponent(filterText)}*`, { method: "PATCH", body: JSON.stringify({ is_active: activeValue }), prefer: "return=minimal" });
      setSuccess(`${activeValue ? "Activated" : "Deactivated"} all locations matching "${filterText}".`);
      setPreviewRows(null); setFilterText("");
      loadSummary();
    } catch (err) { setError(err.message); }
  };

  const generated = generateRangeCodes();

  return (
    <div>
      <h2 className="text-base font-semibold text-slate-900 mb-4">Manage locations</h2>
      <Banner error={error} success={success} onClear={() => { setError(""); setSuccess(""); }} />

      {summary && (
        <div className="grid grid-cols-3 gap-3 mb-5">
          <div className={card}><div className="text-xs text-slate-500">Active locations</div><div className="text-xl font-semibold text-slate-900">{summary.active}</div></div>
          <div className={card}><div className="text-xs text-slate-500">Inactive locations</div><div className="text-xl font-semibold text-slate-900">{summary.inactive}</div></div>
          <div className={card}><div className="text-xs text-slate-500">Currently empty (assignable)</div><div className="text-xl font-semibold text-slate-900">{summary.empty}</div></div>
        </div>
      )}

      <div className={`${card} mb-5`}>
        <h3 className="text-sm font-semibold text-slate-900 mb-1">Upload your location list</h3>
        <p className="text-xs text-slate-500 mb-3">Works with a proper spreadsheet (a "location_code" column) or a plain grid like your rack sheet — every non-blank cell is read as one location code. Safe to re-run any time; existing codes are left untouched.</p>
        <input type="file" accept=".xlsx,.xls,.csv" onChange={handleFile} className="text-sm mb-3" />
        {parsedCodes.length > 0 && <div className="bg-slate-50 border border-slate-200 rounded-md px-3 py-2 text-sm mb-3">Found <strong>{parsedCodes.length}</strong> unique location codes in {fileName}.</div>}
        {uploadProgress && (
          <div className="mb-3">
            <div className="w-full bg-slate-200 rounded-full h-2 mb-1"><div className="bg-blue-700 h-2 rounded-full transition-all" style={{ width: `${(uploadProgress.done / uploadProgress.total) * 100}%` }} /></div>
            <div className="text-xs text-slate-500">{uploadProgress.done} / {uploadProgress.total}</div>
          </div>
        )}
        <button disabled={parsedCodes.length === 0 || busy} onClick={() => uploadCodes(parsedCodes, (n) => `Added ${n} locations.`)} className={btnPrimary}>{busy ? "Uploading..." : `Add ${parsedCodes.length || ""} locations`}</button>
      </div>

      <div className={`${card} mb-5`}>
        <h3 className="text-sm font-semibold text-slate-900 mb-1">Generate a range of box/pallet codes</h3>
        <p className="text-xs text-slate-500 mb-3">For your supplier-box system (e.g. Aramex boxes 1–1000): enter a prefix and a number range instead of typing each one. These get reused automatically once fully picked, same as any other location.</p>
        <div className="grid grid-cols-3 gap-3 mb-3">
          <Field label="Prefix"><input className={inputCls} value={range.prefix} onChange={(e) => setRange({ ...range, prefix: e.target.value })} placeholder="e.g. ARX-B" /></Field>
          <Field label="Start #"><input className={inputCls} type="number" value={range.start} onChange={(e) => setRange({ ...range, start: e.target.value })} placeholder="1" /></Field>
          <Field label="End #"><input className={inputCls} type="number" value={range.end} onChange={(e) => setRange({ ...range, end: e.target.value })} placeholder="1000" /></Field>
        </div>
        {generated.length > 0 && <div className="bg-slate-50 border border-slate-200 rounded-md px-3 py-2 text-sm mb-3">Will create <strong>{generated.length}</strong> codes: {generated[0]} … {generated[generated.length - 1]}</div>}
        <button disabled={generated.length === 0 || busy} onClick={() => uploadCodes(generated, (n) => `Created ${n} box locations (${range.prefix}${range.start}–${range.prefix}${range.end}).`)} className={btnPrimary}>{busy ? "Creating..." : `Create ${generated.length || ""} codes`}</button>
      </div>

      <div className={card}>
        <h3 className="text-sm font-semibold text-slate-900 mb-1">Activate / deactivate by pattern</h3>
        <p className="text-xs text-slate-500 mb-3">Use this for bins that exist but currently can't be used — e.g. your L4/L5 rack levels without ladder access. Deactivated locations are skipped by auto-assignment everywhere, but nothing is deleted.</p>
        <Field label="Text to match in location code"><input className={inputCls} value={filterText} onChange={(e) => setFilterText(e.target.value)} placeholder="e.g. L4 or L5" /></Field>
        <button onClick={previewFilter} className={`${btnSecondary} mb-3`}>Preview matches</button>
        {previewRows && (
          <div className="mb-3">
            <div className="text-xs text-slate-600 mb-2">{previewRows.length} location(s) match "{filterText}"{previewRows.length > 0 ? ` — e.g. ${previewRows.slice(0, 6).map((r) => r.location_code).join(", ")}${previewRows.length > 6 ? "…" : ""}` : ""}</div>
            {previewRows.length > 0 && (
              <div className="flex gap-2">
                <button onClick={() => applyFilter(false)} className="text-sm px-3 py-1.5 rounded-md bg-amber-600 text-white hover:bg-amber-700">Deactivate these {previewRows.length}</button>
                <button onClick={() => applyFilter(true)} className="text-sm px-3 py-1.5 rounded-md bg-emerald-600 text-white hover:bg-emerald-700">Activate these {previewRows.length}</button>
              </div>
            )}
          </div>
        )}
      </div>

      <div className={card}>
        <h3 className="text-sm font-semibold text-slate-900 mb-1">Orphaned stock</h3>
        <p className="text-xs text-slate-500 mb-3">Stock still sitting on a location you've deactivated (like L4/L5) — it won't show up as a pick option, but it's still physically there and worth resolving deliberately: either reactivate the location, or move the stock to an active one.</p>
        {orphaned.length === 0 && <div className="text-sm text-slate-400">None — nothing is sitting on a deactivated location.</div>}
        {orphaned.length > 0 && (
          <table className="w-full text-sm">
            <thead><tr className="text-left text-slate-500 border-b border-slate-200"><th className="py-1 font-medium">SKU</th><th className="py-1 font-medium">Location</th><th className="py-1 font-medium text-right">Qty</th><th className="py-1 font-medium text-right">Fix</th></tr></thead>
            <tbody>
              {orphaned.map((r) => {
                const key = `${r.sku_code}|${r.location_code}`;
                return (
                  <tr key={key} className="border-b border-slate-100 last:border-0">
                    <td className="py-1.5 font-mono">{r.sku_code}</td>
                    <td className="py-1.5 font-mono text-xs">{r.location_code}</td>
                    <td className="py-1.5 text-right">{r.quantity}</td>
                    <td className="py-1.5 text-right">
                      <div className="flex justify-end gap-2 items-center">
                        <input className="border border-slate-300 rounded px-2 py-1 text-xs w-28" placeholder="Move to..." value={moveTarget[key] || ""} onChange={(e) => setMoveTarget((m) => ({ ...m, [key]: e.target.value }))} />
                        <button onClick={() => moveStock(r)} className="text-blue-700 text-xs hover:underline">Move</button>
                        <button onClick={() => reactivateLocation(r.location_code)} className="text-emerald-700 text-xs hover:underline">Reactivate bin</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function TeamAdmin({ rest }) {
  const [rows, setRows] = useState([]);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const load = useCallback(async () => {
    try {
      const data = await rest("profiles?select=id,email,role&order=email");
      setRows(data || []);
    } catch (err) { setError(err.message); }
  }, [rest]);

  useEffect(() => { load(); }, [load]);

  const changeRole = async (id, role) => {
    setError(""); setSuccess("");
    try {
      await rest(`profiles?id=eq.${id}`, { method: "PATCH", body: JSON.stringify({ role }), prefer: "return=minimal" });
      setSuccess("Role updated.");
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div>
      <h2 className="text-base font-semibold text-slate-900 mb-4">Team & permissions</h2>
      <Banner error={error} success={success} onClear={() => { setError(""); setSuccess(""); }} />
      <div className={card}>
        <p className="text-xs text-slate-500 mb-3">Everyone who has ever logged in appears here automatically as "picker" — promote trusted staff to supervisor or admin as needed. Only admin/supervisor can adjust stock, delete SKUs, or bulk-import the master SKU list.</p>
        <table className="w-full text-sm">
          <thead><tr className="text-left text-slate-500 border-b border-slate-200"><th className="py-1.5 font-medium">Email</th><th className="py-1.5 font-medium text-right">Role</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-slate-100 last:border-0">
                <td className="py-1.5">{r.email}</td>
                <td className="py-1.5 text-right">
                  <select className="border border-slate-300 rounded-md px-2 py-1 text-sm" value={r.role} onChange={(e) => changeRole(r.id, e.target.value)}>
                    <option value="picker">Picker</option>
                    <option value="supervisor">Supervisor</option>
                    <option value="admin">Admin</option>
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

class ErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { error: null }; }
  static getDerivedStateFromError(error) { return { error }; }
  render() {
    if (this.state.error) {
      return (
        <div className="max-w-md mx-auto mt-16 text-center">
          <div className="text-sm font-semibold text-slate-900 mb-1">This page hit a problem</div>
          <div className="text-xs text-slate-500 mb-4">{String(this.state.error.message || this.state.error)}</div>
          <button className="px-3 py-2 rounded-md bg-blue-600 text-white text-sm" onClick={() => this.setState({ error: null })}>Try again</button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [session, setSession] = useState(null);
  const [role, setRole] = useState(null);
  const { rest, rpc } = useSupabase(session?.access_token);
  const [page, setPage] = useState("overview");

  // Fetch the logged-in user's role once we have a session.
  useEffect(() => {
    if (!session) { setRole(null); return; }
    rest(`profiles?select=role&id=eq.${session.user.id}`)
      .then((rows) => setRole(rows?.[0]?.role || "picker"))
      .catch(() => setRole("picker"));
  }, [session, rest]);

  // Keep the session alive: Supabase access tokens expire (default ~1 hour).
  // Refresh a bit early using the refresh_token so a shift-long session
  // doesn't silently start failing requests.
  useEffect(() => {
    if (!session?.refresh_token) return;
    const expiresInMs = (session.expires_in || 3600) * 1000;
    const refreshInMs = Math.max(expiresInMs - 5 * 60 * 1000, 30 * 1000); // 5 min early
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
          method: "POST",
          headers: { apikey: ANON_KEY, "Content-Type": "application/json" },
          body: JSON.stringify({ refresh_token: session.refresh_token }),
        });
        const data = await res.json();
        if (res.ok) setSession(data);
      } catch { /* if this fails, the user will just be asked to log in again on next action */ }
    }, refreshInMs);
    return () => clearTimeout(t);
  }, [session]);

  if (!session) return <LoginScreen onLogin={setSession} />;

  const isPrivileged = role === "admin" || role === "supervisor";
  const isAdmin = role === "admin";

  const nav = [
    { id: "overview", label: "Stock overview", icon: LayoutDashboard },
    { id: "dashboard", label: "SKU lookup / add", icon: Search },
    { id: "replenishment", label: "Replenishment", icon: ClipboardList },
    { id: "inbound", label: "Inbound", icon: ArrowDownToLine },
    { id: "ledger", label: "Ledger", icon: ListTree },
    { id: "summary", label: "Summary", icon: ClipboardCheck },
    ...(isPrivileged ? [{ id: "bulk", label: "Bulk upload", icon: UploadCloud }] : []),
    ...(isPrivileged ? [{ id: "locations", label: "Locations", icon: MapPin }] : []),
    ...(isAdmin ? [{ id: "team", label: "Team", icon: ScanLine }] : []),
  ];

  return (
    <div className="min-h-[600px] bg-slate-50 flex">
      <div className="w-52 bg-white border-r border-slate-200 flex flex-col shrink-0">
        <div className="flex items-center gap-2 px-4 py-4 border-b border-slate-200">
          <Package className="w-5 h-5 text-blue-700" />
          <span className="font-semibold text-slate-900 text-sm">Inventory</span>
        </div>
        <nav className="flex-1 p-2 space-y-1">
          {nav.map((n) => (
            <button key={n.id} onClick={() => setPage(n.id)} className={`w-full flex items-center gap-2 px-3 py-2 rounded-md text-sm font-medium ${page === n.id ? "bg-blue-50 text-blue-700" : "text-slate-600 hover:bg-slate-50"}`}>
              <n.icon className="w-4 h-4" /> {n.label}
            </button>
          ))}
        </nav>
        <div className="p-3 border-t border-slate-200">
          <div className="text-xs text-slate-500 truncate">{session.user?.email}</div>
          <div className="text-xs text-slate-400 capitalize mb-2">{role || "..."}</div>
          <button onClick={() => setSession(null)} className="w-full flex items-center gap-2 px-3 py-2 rounded-md text-sm text-slate-600 hover:bg-slate-50">
            <LogOut className="w-4 h-4" /> Sign out
          </button>
        </div>
      </div>
      <div className="flex-1 p-6 overflow-auto">
        <ErrorBoundary key={page}>
        {page === "overview" && <StockOverview rest={rest} />}
        {page === "dashboard" && <Dashboard rest={rest} rpc={rpc} isPrivileged={isPrivileged} />}
        {page === "replenishment" && <Replenishment rest={rest} rpc={rpc} />}
        {page === "inbound" && <Inbound rest={rest} />}
        {page === "ledger" && <Ledger rest={rest} />}
        {page === "summary" && <Summary rest={rest} rpc={rpc} />}
        {page === "bulk" && isPrivileged && <BulkUpload rest={rest} />}
        {page === "locations" && isPrivileged && <ManageLocations rest={rest} rpc={rpc} />}
        {page === "team" && isAdmin && <TeamAdmin rest={rest} />}
        </ErrorBoundary>
      </div>
    </div>
  );
}
