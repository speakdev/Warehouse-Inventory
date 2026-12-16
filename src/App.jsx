import React, { useState, useEffect, useCallback, useRef } from "react";
import { LogOut, Search, Plus, Package, ArrowDownToLine, ClipboardList, LayoutDashboard, ScanLine, RefreshCw, AlertCircle, CheckCircle2, ListTree, UploadCloud, ClipboardCheck, ChevronLeft, ChevronRight, Trash2, Pencil, MapPin, BarChart3, Home as HomeIcon, ArrowLeftRight, ListChecks, History } from "lucide-react";
import * as XLSX from "xlsx";
import { parseQty, applyScan, downloadCsv, chunk, compareLocations } from "./scanLogic.js";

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
      let message = text;
      try { const j = JSON.parse(text); message = j.message || j.error_description || j.msg || text; } catch { /* not JSON, keep raw text */ }
      throw new Error(message || `Request failed (${res.status})`);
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
    <div className={`flex items-start gap-2 rounded-md px-3 py-2 text-sm mb-4 ${error ? "bg-red-50 text-red-900 border-2 border-red-300" : "bg-emerald-50 text-emerald-900 border-2 border-emerald-300"}`}>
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

const inputCls = "w-full border border-slate-300 rounded-lg px-3 py-2.5 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500";
const btnPrimary = "bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold px-5 py-2.5 rounded-lg shadow-sm disabled:opacity-50 disabled:cursor-not-allowed";
const btnSecondary = "bg-white hover:bg-slate-100 text-slate-800 text-sm font-semibold px-4 py-2.5 rounded-lg border border-slate-300 disabled:opacity-50";
const card = "bg-white border border-slate-200 rounded-xl p-5 shadow-sm";

// Audible + visual scan feedback so a picker never has to read the screen to know if a scan worked.
let audioCtx = null;
function beep(kind) {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audioCtx = audioCtx || new AC();
    const tones = kind === "ok" ? [[880, 0.08]] : kind === "warn" ? [[520, 0.12]] : [[220, 0.18], [180, 0.22]];
    let t = audioCtx.currentTime;
    for (const [f, d] of tones) {
      const o = audioCtx.createOscillator(); const g = audioCtx.createGain();
      o.frequency.value = f; o.type = kind === "ok" ? "sine" : "square"; g.gain.value = 0.15;
      o.connect(g); g.connect(audioCtx.destination); o.start(t); o.stop(t + d); t += d + 0.03;
    }
    if (kind === "error" && navigator.vibrate) navigator.vibrate(200);
  } catch { /* sound unavailable */ }
}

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
          <Package className="w-5 h-5 text-orange-700" />
          <h1 className="text-lg font-semibold text-slate-900">Tallybin</h1>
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
      className="w-full border-2 border-orange-300 bg-white rounded-xl px-4 py-4 text-xl font-mono tracking-wide focus:outline-none focus:ring-4 focus:ring-orange-100 focus:border-orange-500"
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

function usePersistentFlag(key, initial = false) {
  const [value, setValue] = useState(() => {
    try { const v = window.localStorage.getItem(key); return v === null ? initial : v === "1"; } catch { return initial; }
  });
  const set = (v) => {
    setValue(v);
    try { window.localStorage.setItem(key, v ? "1" : "0"); } catch { /* storage unavailable, setting just won't persist */ }
  };
  return [value, set];
}

// Scan-to-confirm: scan the bin label, then the item. A line is only ticked
// when the item is scanned at the bin the list says, so a wrong shelf or a
// wrong product is caught before stock is saved.
function ScanConfirm({ items, confirmed, setConfirmed, verb = "Confirm" }) {
  const [scanValue, setScanValue] = useState("");
  const [currentLoc, setCurrentLoc] = useState("");
  const [msg, setMsg] = useState(null);
  const [tick, setTick] = useState(0);

  const handleScan = (code) => {
    const r = applyScan({ items, confirmed, currentLoc, code });
    if (r.confirmed !== confirmed) setConfirmed(r.confirmed);
    setCurrentLoc(r.currentLoc);
    setMsg(r.msg);
    if (r.msg) beep(r.msg.type);
    setScanValue("");
    setTick((t) => t + 1);
  };

  const toggleByHand = (key) => {
    const next = new Set(confirmed);
    if (next.has(key)) next.delete(key); else next.add(key);
    setConfirmed(next);
  };

  const sorted = [...items].sort((a, b) => compareLocations(a.location_code, b.location_code) || a.sku_code.localeCompare(b.sku_code));
  const done = items.filter((it) => confirmed.has(it.key)).length;
  const flash = msg?.type === "error" ? "bg-red-600 text-white" : msg?.type === "warn" ? "bg-amber-500 text-white" : "bg-emerald-600 text-white";
  const next = sorted.find((it) => !confirmed.has(it.key));

  return (
    <div className="border-2 border-orange-200 bg-orange-50/50 rounded-xl p-4 mb-4 print:hidden">
      <div className="flex items-center justify-between mb-2">
        <span className="text-sm font-semibold text-slate-900">Scan to confirm</span>
        <span className="text-xs text-slate-600">{done} of {items.length} confirmed</span>
      </div>
      <div className="h-2 bg-orange-100 rounded-full mb-3 overflow-hidden"><div className="h-full bg-emerald-500 transition-all" style={{ width: `${items.length ? (done / items.length) * 100 : 0}%` }} /></div>
      {next ? (
        <div className="bg-slate-900 text-white rounded-xl px-4 py-3 mb-3 flex items-center justify-between">
          <div>
            <div className="text-[11px] uppercase tracking-wider text-slate-400">Go to bin</div>
            <div className="text-3xl font-mono font-bold text-orange-400">{next.location_code || "?"}</div>
            <div className="text-sm font-mono mt-1 text-slate-200">{next.sku_code}</div>
          </div>
          <div className="text-right"><div className="text-[11px] uppercase tracking-wider text-slate-400">Pick</div><div className="text-5xl font-bold">{next.qty}</div></div>
        </div>
      ) : items.length > 0 && <div className="bg-emerald-600 text-white rounded-xl px-4 py-3 mb-3 text-center text-lg font-semibold">All lines confirmed</div>}
      <ScanField value={scanValue} onChange={setScanValue} onScan={handleScan} refocusKey={tick} placeholder="Scan the bin label, then the item" />
      <div className="flex items-center gap-2 mt-2 text-xs">
        <span className="text-slate-500">Current bin:</span>
        <span className="font-mono font-medium">{currentLoc || "none yet"}</span>
      </div>
      {msg && <div className={`text-sm font-medium mt-2 rounded-lg px-3 py-2 ${flash}`}>{msg.text}</div>}
      <div className="max-h-56 overflow-auto mt-3 border-t border-blue-100">
        {sorted.map((it) => {
          const ok = confirmed.has(it.key);
          return (
            <div key={it.key} className={`flex items-center justify-between py-1 text-xs border-b border-blue-100/60 last:border-0 ${ok ? "text-slate-400" : "text-slate-800"}`}>
              <span><span className="font-mono">{it.location_code || "?"}</span> &middot; <span className="font-mono">{it.sku_code}</span> &times;{it.qty}</span>
              <button type="button" onClick={() => toggleByHand(it.key)} className={ok ? "text-emerald-700" : "text-slate-400 hover:text-orange-700"} title={ok ? "Tap to undo" : "Confirm by hand (label won't scan)"}>
                {ok ? "✓ done" : `${verb} by hand`}
              </button>
            </div>
          );
        })}
      </div>
    </div>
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
              {isPrivileged && <ReorderLevel rest={rest} rpc={rpc} skuCode={sku.sku_code} />}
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
                      <button onClick={() => { setEditingLoc(r.location_code); setEditQty(String(r.quantity)); }} className="text-slate-400 hover:text-orange-700">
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

function BulkReplenishRequest({ rpc, stores, onDone }) {
  const [fileName, setFileName] = useState("");
  const [rawRows, setRawRows] = useState(null);
  const [storeChoice, setStoreChoice] = useState(""); // "" = read store from the file's STORE column
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [progress, setProgress] = useState(null);
  const [busy, setBusy] = useState(false);
  const [createMissing, setCreateMissing] = useState(true);

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(""); setSuccess(""); setRawRows(null);
    setFileName(file.name);
    try {
      const rows = await readSheetRows(file);
      if (!rows.length) { setError("That file has no rows."); return; }
      setRawRows(rows);
    } catch (err) {
      setError("Couldn't read that file: " + err.message);
    }
  };

  // Work out the order lines from the file plus the chosen store. Derived, so
  // changing the store dropdown instantly re-reads the same file.
  const { parsed, unmatchedStore, problem, headerless } = React.useMemo(() => {
    const none = { parsed: [], unmatchedStore: "", problem: "", headerless: false };
    if (!rawRows) return none;
    let rows = rawRows;
    let skuKey = findColumn(rows[0], ["sku_code", "sku code", "sku", "barcode", "bar code", "item code", "ean", "upc"]);
    let qtyKey = findColumn(rows[0], ["quantity", "qty", "qty_requested", "qty requested", "units"]);
    const storeKey = findColumn(rows[0], ["store", "store_name", "store name", "destination", "shop", "branch"]);
    let noHeader = false;
    if (!skuKey) {
      // No header row: the first row is really data (a barcode where a heading should be).
      const keys = Object.keys(rows[0]);
      if (/^\d{6,}$/.test(String(keys[0]).trim())) {
        noHeader = true;
        const first = {}; const rest = rows.map((r) => ({ c0: r[keys[0]], c1: keys[1] !== undefined ? r[keys[1]] : undefined }));
        first.c0 = keys[0]; first.c1 = keys[1] !== undefined && !String(keys[1]).startsWith("__EMPTY") ? keys[1] : undefined;
        rows = [first, ...rest];
        skuKey = "c0";
        // second column counts as quantity only if every filled cell in it is a plain number
        const c1 = rows.map((r) => r.c1).filter((v) => v !== undefined && v !== "" && v !== null);
        qtyKey = c1.length > 0 && c1.every((v) => /^\d+$/.test(String(v).trim())) ? "c1" : null;
      }
    }
    if (!skuKey) return { ...none, problem: "Couldn't find a SKU / Barcode column. Found: " + Object.keys(rows[0]).join(", ") };
    if (!storeChoice && !storeKey) return { ...none, headerless: noHeader, problem: "This file has no STORE column - choose the store above." };
    const storeByName = new Map(stores.map((st) => [st.name.trim().toLowerCase(), st.id]));
    const tally = new Map();
    let firstUnmatched = "";
    for (const row of rows) {
      const sku = String(row[skuKey] ?? "").trim();
      if (!sku) continue;
      let storeId;
      if (storeChoice) storeId = Number(storeChoice);
      else {
        const storeName = String(row[storeKey] ?? "").trim();
        if (!storeName) continue;
        storeId = storeByName.get(storeName.toLowerCase());
        if (!storeId) { if (!firstUnmatched) firstUnmatched = storeName; continue; }
      }
      const qty = qtyKey ? parseQty(row[qtyKey]) : 1;
      if (qty <= 0) continue;
      const key = `${sku}|${storeId}`;
      tally.set(key, (tally.get(key) || 0) + qty);
    }
    const out = [...tally.entries()].map(([key, qty_requested]) => {
      const [sku_code, storeId] = key.split("|");
      return { sku_code, store_id: Number(storeId), qty_requested };
    });
    return { parsed: out, unmatchedStore: firstUnmatched, problem: "", headerless: noHeader };
  }, [rawRows, storeChoice, stores]);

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
      const createdSkus = [];
      for (const [storeId, lines] of byStore.entries()) {
        // One call per store: the order and every line are saved together, or
        // not at all - a failed upload can never leave half an order behind.
        const res = await rpc("create_replenishment_order", { p_store_id: storeId, p_lines: lines.map((l) => ({ sku_code: l.sku_code, qty: l.qty_requested })), p_create_missing: createMissing });
        (res?.created_skus || []).forEach((c) => createdSkus.push(c));
        done += lines.length;
        setProgress({ done, total });
        ordersCreated += 1;
      }
      setSuccess(`Created ${ordersCreated} order(s) covering ${total} SKU lines.` + (createdSkus.length > 0 ? ` ${createdSkus.length} new SKU(s) were added to the master list (they have no stock yet, so they will show as not available): ${createdSkus.slice(0, 8).join(", ")}${createdSkus.length > 8 ? ", ..." : ""}.` : ""));
      setRawRows(null); setFileName(""); setProgress(null);
      onDone?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`${card} max-w-lg`}>
      <p className="text-xs text-slate-500 mb-3">
        Upload a replenishment list (.xlsx or .csv). For a single store, pick the store below and the file only needs a Barcode / SKU column (and a Quantity column if you have one). If the same SKU is repeated, repeats are counted as quantity. For several stores in one file, leave the store as "from the file" and include a STORE column. Each store becomes one order.
      </p>
      <Field label="Store">
        <select className={inputCls} value={storeChoice} onChange={(e) => setStoreChoice(e.target.value)}>
          <option value="">Read the store from the file's STORE column</option>
          {stores.map((st) => <option key={st.id} value={st.id}>{st.name}</option>)}
        </select>
      </Field>
      <label className="flex items-start gap-2 text-xs text-slate-600 mb-3">
        <input type="checkbox" className="mt-0.5" checked={createMissing} onChange={(e) => setCreateMissing(e.target.checked)} />
        <span>Add SKUs that aren't in the master list yet. They are created with no stock, so they show as "not available" until stock arrives. Untick this if you want unknown codes rejected, which catches typos.</span>
      </label>
      <Banner error={error || (rawRows ? problem : "")} success={success} onClear={() => { setError(""); setSuccess(""); }} />
      {headerless && !problem && <div className="text-xs text-sky-700 bg-sky-50 border border-sky-200 rounded-md px-3 py-2 mb-3">No heading row found, so the first column was read as the barcode{"."} Add headings Barcode / Quantity to avoid this.</div>}
      <input type="file" accept=".xlsx,.xls,.csv" onChange={handleFile} className="text-sm mb-4" />
      {unmatchedStore && <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-3 py-2 mb-3">Some rows use a store name that doesn't match your store list (e.g. "{unmatchedStore}") — those rows were skipped. Store names must match exactly: {stores.map((s) => s.name).join(", ")}.</div>}
      {parsed.length > 0 && <div className="bg-slate-50 border border-slate-200 rounded-md px-3 py-2 text-sm mb-4">Found <strong>{parsed.length}</strong> valid line item(s) across <strong>{new Set(parsed.map((r) => r.store_id)).size}</strong> store order(s) in {fileName}.</div>}
      {progress && (
        <div className="mb-4">
          <div className="w-full bg-slate-200 rounded-full h-2 mb-1"><div className="bg-orange-500 h-2 rounded-full transition-all" style={{ width: `${(progress.done / progress.total) * 100}%` }} /></div>
          <div className="text-xs text-slate-500">{progress.done} / {progress.total}</div>
        </div>
      )}
      <button disabled={parsed.length === 0 || busy} onClick={runImport} className={btnPrimary}>{busy ? "Creating..." : `Create order(s) from ${parsed.length || ""} lines`}</button>
    </div>
  );
}

async function planPutaway(rpc, lines) {
  // The database does this in one pass, so a 1,000-SKU shipment works (the old
  // browser version hit URL-length and 1,000-row limits).
  const res = (await rpc("plan_putaway", { p_lines: lines.map((l) => ({ sku_code: l.sku_code, qty: l.qty })) })) || [];
  return res.map((r) => ({ sku_code: r.sku_code, qty: r.qty, location_code: r.location_code, isNew: r.is_new, sku_known: r.sku_known }));
}

async function planPickAllocations(rpc, lines) {
  // One call for the whole order. Lines for the same SKU are planned one after
  // another, so they can never be planned from the same units.
  const res = (await rpc("plan_picks", { p_lines: lines.map((l) => ({ request_id: l.request_id, sku_code: l.sku_code, qty: l.qty_remaining })) })) || [];
  const byId = new Map(res.map((r) => [r.request_id, r]));
  return lines.map((line) => {
    const r = byId.get(line.request_id);
    return { ...line, allocations: r?.allocations || [], shortage: r ? r.shortage : line.qty_remaining };
  });
}

function DeliveryNote({ note }) {
  const when = note.last_dispatch ? new Date(note.last_dispatch).toLocaleDateString("en-GB", { timeZone: "Africa/Lagos" }) : "";
  const lines = note.lines || [];
  const sentTotal = lines.reduce((sum, l) => sum + Number(l.sent || 0), 0);
  const orderedTotal = lines.reduce((sum, l) => sum + Number(l.ordered || 0), 0);
  const partial = lines.some((l) => Number(l.sent) < Number(l.ordered));
  const exportNote = () => downloadCsv(`delivery-note-${note.order_id}.csv`, lines.map((l) => ({ order_no: note.order_id, store: note.store, sku_code: l.sku_code, description: l.description || "", ordered: l.ordered, sent: l.sent })));
  return (
    <div className="bg-white border border-slate-200 rounded-lg p-6 max-w-2xl print:border-0 print:p-0">
      <div className="flex items-start justify-between mb-4">
        <div>
          <div className="text-lg font-semibold text-slate-900">Delivery note</div>
          <div className="text-sm text-slate-600">No. {note.order_id}</div>
        </div>
        <div className="text-right text-sm text-slate-600">
          <div>Date: {when || "-"}</div>
          <div>Status: {note.complete ? "Complete" : "Part delivery"}</div>
        </div>
      </div>
      <div className="text-sm mb-1"><span className="text-slate-500">Deliver to:</span> <strong>{note.store || "-"}</strong></div>
      <div className="text-sm mb-4"><span className="text-slate-500">Picked by:</span> {(note.picked_by || []).join(", ") || "-"}</div>
      <table className="w-full text-sm mb-3">
        <thead><tr className="text-left text-slate-500 border-b border-slate-300"><th className="py-1 font-medium">SKU</th><th className="py-1 font-medium">Description</th><th className="py-1 font-medium text-right">Ordered</th><th className="py-1 font-medium text-right">Sent</th></tr></thead>
        <tbody>
          {lines.map((l) => (
            <tr key={l.sku_code} className="border-b border-slate-100">
              <td className="py-1 font-mono">{l.sku_code}</td>
              <td className="py-1">{l.description || ""}</td>
              <td className="py-1 text-right">{l.ordered}</td>
              <td className={`py-1 text-right font-medium ${Number(l.sent) < Number(l.ordered) ? "text-amber-700" : ""}`}>{l.sent}</td>
            </tr>
          ))}
        </tbody>
        <tfoot><tr className="border-t border-slate-300 font-medium"><td className="py-1" colSpan={2}>Total units</td><td className="py-1 text-right">{orderedTotal}</td><td className="py-1 text-right">{sentTotal}</td></tr></tfoot>
      </table>
      {partial && <div className="text-xs text-amber-700 mb-3">Some items were not available in full. The balance will follow when stock is available.</div>}
      <div className="grid grid-cols-3 gap-6 mt-10 text-xs text-slate-500">
        <div className="border-t border-slate-400 pt-1">Dispatched by</div>
        <div className="border-t border-slate-400 pt-1">Received by (name &amp; signature)</div>
        <div className="border-t border-slate-400 pt-1">Date received</div>
      </div>
      <div className="flex gap-2 mt-5 print:hidden">
        <button type="button" onClick={() => window.print()} className={btnPrimary}>Print</button>
        <button type="button" onClick={exportNote} className={btnSecondary}>Download CSV</button>
      </div>
    </div>
  );
}

// Verify an order before it leaves: choose the order, scan every unit, and the screen
// shows the whole pick list with what is complete, missing, over, or not on the order.
function VerifyOrder({ rpc, isPrivileged, canManageOrders, orders, dispatches, loadOrders, loadDispatches, setError, setSuccess }) {
  const [source, setSource] = useState(""); // "open:<key>" or "sent:<orderId>"
  const [expected, setExpected] = useState([]); // [{sku_code, qty, request_ids, allocs}] - what is being dispatched
  const [backorder, setBackorder] = useState([]); // [{sku_code, qty}] - not available now, stays open
  const [title, setTitle] = useState("");
  const [orderId, setOrderId] = useState(null);
  const [scans, setScans] = useState([]);
  const [scanValue, setScanValue] = useState("");
  const [tick, setTick] = useState(0);
  const [flash, setFlash] = useState(null);
  const [saving, setSaving] = useState(false);
  const [subPick, setSubPick] = useState({}); // extra sku -> missing sku chosen for the swap
  const reselect = useRef(null);

  useEffect(() => { loadOrders(); loadDispatches(); }, [loadOrders, loadDispatches]);

  const choose = async (value, keepScans = false, ordersNow = orders) => {
    setSource(value);
    if (!keepScans) { setScans([]); setFlash(null); }
    setExpected([]); setBackorder([]); setTitle(""); setOrderId(null);
    if (!value) return;
    setError("");
    try {
      if (value.startsWith("open:")) {
        const o = ordersNow.find((x) => String(x.key) === value.slice(5));
        if (!o) { setSource(""); return; }
        // Verify what is being dispatched today (what the pick list allocates). Anything that
        // cannot be supplied now stays open on the order as a balance.
        const planned = await planPickAllocations(rpc, o.lines);
        const bySku = new Map(); const back = new Map();
        planned.forEach((l) => {
          const alloc = Number(l.qty_remaining) - Number(l.shortage);
          if (alloc > 0) {
            const e = bySku.get(l.sku_code) || { sku_code: l.sku_code, qty: 0, request_ids: [], allocs: [] };
            e.qty += alloc; e.request_ids.push(l.request_id);
            l.allocations.forEach((a) => e.allocs.push({ request_id: l.request_id, location_code: a.location_code, qty: a.qty }));
            bySku.set(l.sku_code, e);
          }
          if (Number(l.shortage) > 0) back.set(l.sku_code, (back.get(l.sku_code) || 0) + Number(l.shortage));
        });
        setExpected([...bySku.values()]);
        setBackorder([...back.entries()].map(([sku_code, qty]) => ({ sku_code, qty })));
        setTitle(`${o.storeName || "Order"}${o.orderId ? ` #${o.orderId}` : ""} - to be dispatched`);
        setOrderId(o.orderId ?? null);
      } else {
        const id = Number(value.slice(5));
        const n = await rpc("delivery_note", { p_order_id: id });
        setExpected((n.lines || []).filter((l) => Number(l.sent) > 0).map((l) => ({ sku_code: l.sku_code, qty: Number(l.sent), request_ids: [], allocs: [] })));
        setTitle(`${n.store || "Order"} #${id} - dispatched`);
        setOrderId(id);
      }
      setTick((t) => t + 1);
    } catch (err) { setError(err.message); }
  };

  // After a fix (short-pick report, line dropped, substitution) the orders list is reloaded and
  // the same order is re-planned, keeping the units already scanned.
  useEffect(() => {
    if (reselect.current) { const v = reselect.current; reselect.current = null; choose(v, true, orders); }
  }, [orders]); // eslint-disable-line react-hooks/exhaustive-deps
  const refreshAfterFix = async () => { reselect.current = source; await loadOrders(); };

  const expectedBySku = new Map(expected.map((e) => [e.sku_code, e]));
  const scannedBySku = new Map();
  scans.forEach((c) => scannedBySku.set(c, (scannedBySku.get(c) || 0) + 1));

  const rows = expected.map((e) => {
    const got = scannedBySku.get(e.sku_code) || 0;
    return { sku: e.sku_code, exp: e.qty, got, diff: got - e.qty, e };
  });
  const extras = [...scannedBySku.entries()].filter(([sku]) => !expectedBySku.has(sku)).map(([sku, got]) => ({ sku, got, onBackorder: backorder.some((b) => b.sku_code === sku) }));
  const missingRows = rows.filter((r) => r.diff < 0);
  const missingUnits = rows.reduce((n, r) => n + Math.max(0, -r.diff), 0);
  const overUnits = rows.reduce((n, r) => n + Math.max(0, r.diff), 0);
  const extraUnits = extras.reduce((n, r) => n + r.got, 0);
  const allGood = expected.length > 0 && missingUnits === 0 && overUnits === 0 && extraUnits === 0;
  const totalExp = rows.reduce((n, r) => n + r.exp, 0);
  const canFix = source.startsWith("open:");

  const onScan = (code) => {
    const e = expectedBySku.get(code);
    const got = scannedBySku.get(code) || 0;
    let msg;
    if (!e) msg = { type: "error", text: backorder.some((b) => b.sku_code === code) ? `${code} is on the order but has no stock to send now.` : `${code} is NOT on this order - wrong item.` };
    else if (got + 1 > e.qty) msg = { type: "warn", text: `${code}: too many - only ${e.qty} are being sent.` };
    else msg = { type: "ok", text: `${code}: ${got + 1} of ${e.qty}.` };
    beep(msg.type);
    setFlash(msg);
    setScans((prev) => [...prev, code]);
    setScanValue(""); setTick((t) => t + 1);
  };
  const undoLast = () => { setScans((prev) => prev.slice(0, -1)); setFlash(null); setTick((t) => t + 1); };
  const clearSku = (sku) => setScans((prev) => prev.filter((c) => c !== sku));
  const reset = () => { setScans([]); setFlash(null); setTick((t) => t + 1); };

  const stage = source.startsWith("sent:") ? "sent" : "open";
  const send = async (overrideReason) => {
    setSaving(true); setError(""); setSuccess("");
    try {
      const lines = rows.map((r) => ({ sku_code: r.sku, expected: r.exp, scanned: r.got }));
      const ex = extras.map((x) => ({ sku_code: x.sku, scanned: x.got }));
      const r = await rpc("log_verification", { p_order_id: orderId, p_stage: stage, p_lines: lines, p_extras: ex, p_override_reason: overrideReason || null });
      if (r.result === "matched") setSuccess(backorder.length > 0 ? "Verified. The items not available now stay open on the order for the balance." : "Order verified - every item matches. It can now be dispatched.");
      else if (r.result === "override") setSuccess("Override recorded. This order can now be dispatched.");
      else setSuccess("Mismatch saved and flagged for a supervisor. Fix the order, then scan it again.");
      setScans([]); setFlash(null);
    } catch (err) {
      setError(err.message.includes("does not exist") ? "Run schema_patch_14.sql in Supabase first." : err.message);
    } finally { setSaving(false); }
  };
  const log = () => send(null);
  const override = () => {
    const why = window.prompt(`Approve dispatch even though ${missingUnits} unit(s) are missing and ${overUnits + extraUnits} are extra / wrong?\n\nReason (required):`, "");
    if (!why || !why.trim()) return;
    send(why.trim());
  };

  // --- fixes on the same screen ---
  const reportShort = async (r) => {
    const a = r.e.allocs[0];
    if (!a) return;
    const raw = window.prompt(`The list sends ${a.qty} from ${a.location_code}. How many did you actually find there?`, String(Math.min(r.got, a.qty - 1) < 0 ? 0 : Math.min(r.got, a.qty - 1)));
    if (raw === null) return;
    const n = Number(String(raw).trim());
    if (!Number.isInteger(n) || n < 0 || n >= a.qty) { setError(`Enter a whole number from 0 to ${a.qty - 1}.`); return; }
    setError(""); setSuccess("");
    try {
      await rpc("report_short_pick", { p_request_id: a.request_id, p_sku: r.sku, p_location: a.location_code, p_expected: a.qty, p_found: n, p_note: "reported from Verify scan" });
      setSuccess(`Short pick reported for ${r.sku} at ${a.location_code}. A supervisor will count that bin.`);
      await refreshAfterFix();
    } catch (err) { setError(err.message); }
  };
  const dropLine = async (r) => {
    if (!window.confirm(`Drop ${r.sku} from this order?\n\nThe unsent quantity (including any balance waiting for stock) is removed and logged. Stock is not affected.`)) return;
    const why = window.prompt("Reason (optional):", "not available");
    if (why === null) return;
    setError(""); setSuccess("");
    try {
      await rpc("close_replenishment_lines", { p_request_ids: r.e.request_ids, p_reason: why });
      setSuccess(`${r.sku} removed from the order.`);
      await refreshAfterFix();
    } catch (err) { setError(err.message.includes("does not exist") ? "Run schema_patch_12.sql in Supabase first." : err.message); }
  };
  const substitute = async (x) => {
    const missingSku = subPick[x.sku] || (missingRows[0] && missingRows[0].sku);
    const target = missingRows.find((r) => r.sku === missingSku);
    if (!target) { setError("There is no missing item for this to replace."); return; }
    const qty = Math.min(x.got, -target.diff);
    const why = window.prompt(`Substitute ${qty} x ${x.sku} for ${target.sku}?\n\nThe store will receive ${x.sku} instead, and the swap is logged. Reason:`, "store agreed");
    if (why === null) return;
    setError(""); setSuccess("");
    try {
      await rpc("substitute_line", { p_order_id: orderId, p_missing_sku: target.sku, p_sub_sku: x.sku, p_qty: qty, p_reason: why });
      setSuccess(`${x.sku} now replaces ${target.sku} on order #${orderId}.`);
      await refreshAfterFix();
    } catch (err) { setError(err.message.includes("does not exist") ? "Run schema_patch_15.sql in Supabase first." : err.message); }
  };

  const flashCls = flash?.type === "error" ? "bg-red-600 text-white" : flash?.type === "warn" ? "bg-amber-500 text-white" : "bg-emerald-600 text-white";
  const openList = orders.filter((o) => o.orderId);

  return (
    <div className="max-w-4xl">
      <div className={`${card} mb-4`}>
        <p className="text-xs text-slate-500 mb-3">Choose the order, then scan every unit you have gathered for it. The list shows what is being sent now. Anything with no stock stays open on the order as a balance, so it doesn't need an override.</p>
        <Field label="Order to verify">
          <select className={inputCls} value={source} onChange={(e) => choose(e.target.value)}>
            <option value="">Select an order...</option>
            {openList.length > 0 && <optgroup label="Open orders (waiting to be dispatched)">{openList.map((o) => <option key={`o${o.key}`} value={`open:${o.key}`}>#{o.orderId} - {o.storeName} ({o.lines.length} lines)</option>)}</optgroup>}
            {dispatches.length > 0 && <optgroup label="Already dispatched (recent)">{dispatches.map((d) => <option key={`s${d.order_id}`} value={`sent:${d.order_id}`}>#{d.order_id} - {d.store_name} ({d.units_sent} units sent)</option>)}</optgroup>}
          </select>
        </Field>
      </div>

      {source && expected.length === 0 && backorder.length > 0 && (
        <div className="text-sm text-amber-800 bg-amber-50 border border-amber-300 rounded-lg px-3 py-2 mb-4">Nothing on this order can be sent right now - none of its items have stock available.</div>
      )}

      {expected.length > 0 && (
        <div className={card}>
          <div className="flex items-center justify-between mb-3">
            <div className="text-sm font-semibold text-slate-900">{title}</div>
            <div className="text-xs text-slate-500">{scans.length} scanned of {totalExp} being sent</div>
          </div>
          <ScanField value={scanValue} onChange={setScanValue} onScan={onScan} refocusKey={tick} placeholder="Scan a unit, then press Enter" />
          {flash && <div className={`text-sm font-medium mt-2 rounded-lg px-3 py-2 ${flashCls}`}>{flash.text}</div>}

          <div className={`mt-3 rounded-lg px-3 py-2 text-sm font-medium ${allGood ? "bg-emerald-50 text-emerald-800 border border-emerald-300" : scans.length === 0 ? "bg-slate-50 text-slate-600 border border-slate-200" : "bg-amber-50 text-amber-800 border border-amber-300"}`}>
            {allGood ? "Everything being sent has been scanned - no omissions, no wrong items." : scans.length === 0 ? "Nothing scanned yet." : `${missingUnits} unit(s) still missing${overUnits + extraUnits > 0 ? `, ${overUnits + extraUnits} too many / wrong` : ""}.`}
          </div>

          <table className="w-full text-sm mt-3">
            <thead><tr className="text-left text-slate-500 border-b border-slate-200"><th className="py-1.5 font-medium">SKU</th><th className="py-1.5 font-medium text-right">Sending</th><th className="py-1.5 font-medium text-right">Scanned</th><th className="py-1.5 font-medium">Status</th><th /></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.sku} className={`border-b border-slate-100 ${r.diff === 0 ? "bg-emerald-50/50" : r.diff > 0 ? "bg-amber-50" : ""}`}>
                  <td className="py-1.5 font-mono">{r.sku}</td>
                  <td className="py-1.5 text-right">{r.exp}</td>
                  <td className="py-1.5 text-right font-semibold">{r.got}</td>
                  <td className="py-1.5 text-xs">{r.diff === 0 ? <span className="text-emerald-700 font-medium">Complete</span> : r.diff < 0 ? <span className="text-red-600 font-medium">{-r.diff} missing</span> : <span className="text-amber-700 font-medium">{r.diff} too many</span>}</td>
                  <td className="py-1.5 text-right whitespace-nowrap">
                    {r.diff < 0 && canFix && r.e.allocs.length > 0 && <button onClick={() => reportShort(r)} className="text-xs text-orange-700 hover:underline mr-3">Report short</button>}
                    {r.diff < 0 && canFix && canManageOrders && <button onClick={() => dropLine(r)} className="text-xs text-red-600 hover:underline mr-3">Drop from order</button>}
                    {r.got > 0 && <button onClick={() => clearSku(r.sku)} className="text-xs text-slate-400 hover:text-red-600" title="Clear scans for this SKU">clear</button>}
                  </td>
                </tr>
              ))}
              {extras.map((x) => (
                <tr key={x.sku} className="border-b border-slate-100 bg-red-50">
                  <td className="py-1.5 font-mono">{x.sku}</td>
                  <td className="py-1.5 text-right">0</td>
                  <td className="py-1.5 text-right font-semibold">{x.got}</td>
                  <td className="py-1.5 text-xs text-red-700 font-medium">{x.onBackorder ? "On order, no stock to send" : "NOT on this order"}</td>
                  <td className="py-1.5 text-right whitespace-nowrap">
                    {canFix && !x.onBackorder && (isPrivileged
                      ? (missingRows.length > 0
                          ? <span className="inline-flex items-center gap-1">
                              <select className="border border-slate-300 rounded px-1 py-0.5 text-xs bg-white" value={subPick[x.sku] || missingRows[0].sku} onChange={(e) => setSubPick((p) => ({ ...p, [x.sku]: e.target.value }))}>
                                {missingRows.map((r) => <option key={r.sku} value={r.sku}>replaces {r.sku}</option>)}
                              </select>
                              <button onClick={() => substitute(x)} className="text-xs text-orange-700 font-medium hover:underline mr-2">Substitute</button>
                            </span>
                          : null)
                      : <span className="text-xs text-slate-400 mr-2">ask a supervisor to approve a substitute</span>)}
                    <button onClick={() => clearSku(x.sku)} className="text-xs text-slate-400 hover:text-red-600">remove</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {backorder.length > 0 && (
            <div className="mt-3 text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-600">
              <div className="font-medium text-slate-700 mb-1">Not available now - stays open on the order as a balance</div>
              <div className="font-mono">{backorder.map((b) => `${b.sku_code} x${b.qty}`).join(", ")}</div>
            </div>
          )}

          <div className="flex gap-2 mt-4 flex-wrap">
            {allGood
              ? <button onClick={log} disabled={saving} className={btnPrimary}>{saving ? "Saving..." : "Log verified order"}</button>
              : <button onClick={log} disabled={saving || scans.length === 0} className={btnSecondary}>{saving ? "Saving..." : "Save as mismatch"}</button>}
            {!allGood && isPrivileged && scans.length > 0 && <button onClick={override} disabled={saving} className={`${btnSecondary} !border-amber-400 !text-amber-800`}>Approve anyway...</button>}
            <button onClick={undoLast} disabled={scans.length === 0} className={btnSecondary}>Undo last scan</button>
            <button onClick={reset} disabled={scans.length === 0} className={btnSecondary}>Start over</button>
          </div>
        </div>
      )}
    </div>
  );
}

function Replenishment({ rest, rpc, isPrivileged, canManageOrders }) {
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
  const [requireScan, setRequireScan] = usePersistentFlag("scanConfirmPick", false);
  const [confirmedPicks, setConfirmedPicks] = useState(() => new Set());
  const [batchKeys, setBatchKeys] = useState(() => new Set());
  const [shortFound, setShortFound] = useState({}); // "request|bin" -> quantity actually found
  const [justDispatched, setJustDispatched] = useState([]);
  const [dispatches, setDispatches] = useState([]);
  const [note, setNote] = useState(null);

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
        groups.get(key).lines.push({ storeName: r.store_name, request_id: r.request_id, sku_code: r.sku_code, qty_requested: r.qty_requested, qty_picked: r.qty_picked, qty_remaining: r.qty_remaining });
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
      // Order and lines are saved together or not at all; duplicate SKU lines are merged.
      await rpc("create_replenishment_order", { p_store_id: Number(orderStoreId), p_lines: validLines.map((l) => ({ sku_code: l.sku_code, qty: Number(l.qty) })) });
      setSuccess(`Order created with ${validLines.length} line(s).`);
      setOrderLines([{ sku_code: "", qty: "" }]); setOrderStoreId("");
    } catch (err) { setError(err.message); }
  };

  const selectOrder = async (order) => {
    setSelectedOrder(order);
    setPlan([]);
    setConfirmedPicks(new Set());
    setShortFound({});
    setError("");
    setPlanLoading(true);
    try {
      const result = await planPickAllocations(rpc, order.lines);
      setPlan(result);
    } catch (err) { setError(err.message); } finally { setPlanLoading(false); }
  };

  // One row per bin to visit, in walking order (rack, section, level), so a single
  // trip through the warehouse covers the whole list - for one order or several.
  const pickRows = plan.flatMap((line) => line.allocations.map((a) => ({
    key: `${line.request_id}|${a.location_code}`, request_id: line.request_id, sku_code: line.sku_code,
    location_code: a.location_code, planned: a.qty, store: line.storeName || selectedOrder?.storeName || "",
  }))).sort((x, y) => compareLocations(x.location_code, y.location_code) || x.sku_code.localeCompare(y.sku_code));
  const effQty = (r) => (shortFound[r.key] !== undefined ? shortFound[r.key] : r.planned);
  const pickItems = pickRows.filter((r) => effQty(r) > 0).map((r) => ({ key: r.key, sku_code: r.sku_code, location_code: r.location_code, qty: effQty(r) }));
  const allPicksConfirmed = pickItems.every((it) => confirmedPicks.has(it.key));

  const reportShort = (r) => {
    const raw = window.prompt(`How many did you actually find at ${r.location_code}? (the list says ${r.planned})`, "0");
    if (raw === null) return;
    const n = Number(String(raw).trim());
    if (!Number.isInteger(n) || n < 0 || n >= r.planned) { setError(`Enter a whole number from 0 to ${r.planned - 1}.`); return; }
    setError("");
    setShortFound((prev) => ({ ...prev, [r.key]: n }));
  };
  const clearShort = (key) => setShortFound((prev) => { const next = { ...prev }; delete next[key]; return next; });

  const toggleBatch = (key) => setBatchKeys((prev) => { const next = new Set(prev); if (next.has(key)) next.delete(key); else next.add(key); return next; });
  const pickBatch = () => {
    const chosen = orders.filter((o) => batchKeys.has(o.key));
    if (chosen.length < 2) { setError("Tick at least two orders to build a combined pick list."); return; }
    selectOrder({ key: "batch", orderId: null, isBatch: true, storeName: `${chosen.length} orders combined`, orderIds: chosen.map((o) => o.orderId).filter(Boolean), lines: chosen.flatMap((o) => o.lines.map((l) => ({ ...l, storeName: o.storeName }))) });
  };

  const exportPickList = () => {
    const rows = pickRows.map((r) => ({ pick_from: r.location_code, sku_code: r.sku_code, qty: effQty(r), store: r.store, order_id: selectedOrder?.isBatch ? "" : (selectedOrder?.orderId ?? "") }));
    if (rows.length === 0) { setError("Nothing to export - no stock allocated."); return; }
    downloadCsv(`pick-list-${selectedOrder?.isBatch ? "combined" : (selectedOrder?.orderId ?? "order")}.csv`, rows);
  };

  const loadDispatches = useCallback(async () => {
    try { setDispatches((await rpc("recent_dispatches", { p_limit: 50, p_offset: 0 })) || []); }
    catch (err) { setError(err.message.includes("does not exist") ? "Run schema_patch_11.sql in Supabase first." : err.message); }
  }, [rpc]);
  useEffect(() => { if (tab === "notes") loadDispatches(); }, [tab, loadDispatches]);
  const openNote = async (orderId) => {
    setTab("notes"); setError(""); setSuccess("");
    try { setNote(await rpc("delivery_note", { p_order_id: orderId })); } catch (err) { setError(err.message); }
  };

  // Cancels an order that has had nothing picked. Stock is never touched, and a
  // permanent log entry (who, when, which lines, why) is kept.
  const cancelOrder = async () => {
    if (!selectedOrder) return;
    const count = selectedOrder.lines.length;
    const label = `${selectedOrder.storeName || "this order"} (${count} item${count > 1 ? "s" : ""})`;
    if (!window.confirm(`Cancel ${label}?\n\nNothing has been picked, so stock is not affected. The order will disappear from the list. This cannot be undone, but a log entry is kept.`)) return;
    const reason = window.prompt("Reason for cancelling (optional):", "");
    if (reason === null) return;
    setError(""); setSuccess("");
    try {
      await rpc("cancel_replenishment_lines", { p_request_ids: selectedOrder.lines.map((l) => l.request_id), p_reason: reason });
      setSuccess(`Cancelled ${label}. Stock was not affected.`);
      setSelectedOrder(null); setPlan([]); setConfirmedPicks(new Set()); setShortFound({});
      loadOpenOrders();
    } catch (err) {
      setError(err.message.includes("does not exist") && err.message.includes("function") ? "Run schema_patch_10.sql in Supabase first." : err.message);
      loadOpenOrders();
    }
  };

  // Closes the lines this order cannot supply (no stock, or not enough). Whatever was
  // already dispatched stays dispatched; the unsent rest is dropped and logged. Stock is never touched.
  const shortLines = plan.filter((l) => l.shortage > 0);
  const closeShort = async () => {
    if (!selectedOrder || shortLines.length === 0) return;
    const list = shortLines.map((l) => `${l.sku_code} (${l.shortage} not available)`).join(", ");
    if (!window.confirm(`Close these lines short?\n\n${list}\n\nThe unsent quantity of each is dropped from the order and logged. Stock is not affected.\n\nIf part of a line is on the shelf and you want to send it, Cancel, dispatch it first with "Confirm pick", then close the rest.`)) return;
    const reason = window.prompt("Reason (optional):", "no stock");
    if (reason === null) return;
    setError(""); setSuccess("");
    try {
      const r = await rpc("close_replenishment_lines", { p_request_ids: shortLines.map((l) => l.request_id), p_reason: reason });
      setSuccess(`Closed ${shortLines.length} line(s) short (${r.units_not_supplied} unit(s) not supplied). Stock was not affected.`);
      setSelectedOrder(null); setPlan([]); setConfirmedPicks(new Set()); setShortFound({});
      loadOpenOrders();
    } catch (err) {
      setError(err.message.includes("does not exist") && err.message.includes("function") ? "Run schema_patch_12.sql in Supabase first." : err.message);
      loadOpenOrders();
    }
  };

  const confirmPick = async () => {
    if (!selectedOrder || plan.length === 0) return;
    if (requireScan && !allPicksConfirmed) { setError("Scan or confirm every line before dispatching."); return; }
    const txns = pickRows.filter((r) => effQty(r) > 0).map((r) => ({
      request_id: r.request_id, sku_code: r.sku_code, source_location: r.location_code, qty_picked: effQty(r), qty_packed: effQty(r), party_name: pickMeta.party_name,
    }));
    const shorts = pickRows.filter((r) => shortFound[r.key] !== undefined);
    if (txns.length === 0 && shorts.length === 0) { setError("Nothing allocated — no stock available for any line."); return; }
    setError(""); setSuccess("");
    try {
      // All picks are saved in one request: together or not at all.
      if (txns.length > 0) await rest("replenishment_transactions", { method: "POST", body: JSON.stringify(txns), prefer: "return=minimal" });
      // The database marks each request "issued" itself once fully picked, and refuses any over-pick.
      let warn = "";
      for (const r of shorts) {
        try {
          await rpc("report_short_pick", { p_request_id: r.request_id, p_sku: r.sku_code, p_location: r.location_code, p_expected: r.planned, p_found: shortFound[r.key], p_note: null });
        } catch (e) { warn = ` The pick was saved, but a short-pick report failed: ${e.message}`; }
      }
      const shortLines = plan.filter((l) => l.shortage > 0).length;
      const parts = [txns.length > 0 ? `${txns.length} pick(s) logged, stock updated.` : "No stock moved."];
      if (shorts.length > 0) parts.push(`${shorts.length} short-pick report(s) sent to a supervisor; those bins won't be offered again until counted.`);
      if (shortLines > 0 || shorts.length > 0) parts.push("Lines not fully picked stay open for the balance.");
      setSuccess(parts.join(" ") + warn);
      const ids = selectedOrder.isBatch ? selectedOrder.orderIds : [selectedOrder.orderId];
      setJustDispatched(txns.length > 0 ? ids.filter((x) => x != null) : []);
      setSelectedOrder(null); setPlan([]); setPickMeta({ party_name: "" }); setConfirmedPicks(new Set()); setShortFound({}); setBatchKeys(new Set());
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
  const tabBtn = (id, label) => (
    <button onClick={() => { setTab(id); setError(""); setSuccess(""); }} className={`px-3 py-1.5 text-sm rounded-md font-medium ${tab === id ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-200"}`}>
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
        {tabBtn("notes", "Delivery notes")}
      </div>

      <Banner error={error} success={success} onClear={() => { setError(""); setSuccess(""); }} />

      {tab === "pick" && justDispatched.length > 0 && (
        <div className="text-sm text-slate-700 mb-3 print:hidden">
          Delivery note ready:{" "}
          {justDispatched.map((id) => <button key={id} type="button" onClick={() => openNote(id)} className="text-orange-700 hover:underline mr-2">Order {id}</button>)}
        </div>
      )}

      {tab === "bulk" && <BulkReplenishRequest rpc={rpc} stores={stores} onDone={loadOpenOrders} />}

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
          <div className={`${card} print:hidden`}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-900">Open orders</h3>
              <button onClick={loadOpenOrders} className="text-slate-400 hover:text-slate-700"><RefreshCw className="w-4 h-4" /></button>
            </div>
            {batchKeys.size >= 2 && (
              <button type="button" onClick={pickBatch} className={`${btnPrimary} w-full mb-2`}>Pick {batchKeys.size} ticked orders together</button>
            )}
            {orders.length > 1 && batchKeys.size < 2 && <div className="text-xs text-slate-400 mb-2">Tick two or more orders to pick them in one trip.</div>}
            <div className="space-y-1 max-h-96 overflow-auto">
              {orders.length === 0 && <div className="text-sm text-slate-400">No open orders.</div>}
              {orders.map((o) => (
                <div key={o.key} className="flex items-start gap-2">
                  <input type="checkbox" className="mt-3" checked={batchKeys.has(o.key)} onChange={() => toggleBatch(o.key)} title="Tick to combine with other orders" />
                  <button onClick={() => { setBatchKeys(new Set()); selectOrder(o); }} className={`flex-1 min-w-0 text-left px-3 py-2 rounded-md text-sm border ${selectedOrder?.key === o.key ? "border-orange-500 bg-orange-50" : "border-slate-200 hover:bg-slate-50"}`}>
                    <div className="font-medium text-slate-900">{o.storeName || "—"} &middot; {o.lines.length} item{o.lines.length > 1 ? "s" : ""}</div>
                    <div className="text-xs text-slate-500">{o.lines.map((l) => `${l.sku_code} (${l.qty_remaining}${l.qty_picked > 0 ? ` left of ${l.qty_requested}` : ""})`).join(", ")}</div>
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className={card}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-900">Pick list {selectedOrder ? `— ${selectedOrder.storeName || "order"}` : ""}</h3>
              {selectedOrder && canManageOrders && !selectedOrder.isBatch && (
                <div className="flex gap-3 print:hidden">
                  {shortLines.length > 0 && <button type="button" onClick={closeShort} className="text-xs text-amber-700 hover:text-amber-900 font-medium">Close unavailable lines</button>}
                  <button type="button" onClick={cancelOrder} className="text-xs text-red-600 hover:text-red-800">Cancel order</button>
                </div>
              )}
            </div>
            {!selectedOrder && <div className="text-sm text-slate-400">Select an order to auto-generate its pick list.</div>}
            {selectedOrder && planLoading && <div className="text-sm text-slate-400">Finding pick locations...</div>}
            {selectedOrder && !planLoading && (
              <>
                <div className="text-xs text-slate-500 mb-2">Walking order: follow the list from the top, rack by rack.</div>
                <table className="w-full text-sm mb-3">
                  <thead><tr className="text-left text-slate-500 border-b border-slate-200"><th className="py-1 font-medium">Bin</th><th className="py-1 font-medium">SKU</th>{selectedOrder.isBatch && <th className="py-1 font-medium">Store</th>}<th className="py-1 font-medium text-right">Qty</th><th className="print:hidden" /></tr></thead>
                  <tbody>
                    {pickRows.map((r) => {
                      const short = shortFound[r.key] !== undefined;
                      return (
                        <tr key={r.key} className="border-b border-slate-100 last:border-0 align-top">
                          <td className="py-1 font-mono text-xs">{r.location_code}</td>
                          <td className="py-1 font-mono">{r.sku_code}</td>
                          {selectedOrder.isBatch && <td className="py-1 text-xs">{r.store}</td>}
                          <td className="py-1 text-right">
                            {short ? <span className="text-amber-700">{shortFound[r.key]}<span className="text-xs text-slate-500"> of {r.planned}</span></span> : r.planned}
                          </td>
                          <td className="py-1 text-right print:hidden">
                            {short
                              ? <button type="button" onClick={() => clearShort(r.key)} className="text-xs text-slate-400 hover:underline">undo</button>
                              : r.planned > 0 && <button type="button" onClick={() => reportShort(r)} className="text-xs text-amber-700 hover:underline" title="Fewer units here than the list says">Short?</button>}
                          </td>
                        </tr>
                      );
                    })}
                    {plan.filter((l) => l.shortage > 0).map((l) => (
                      <tr key={`short-${l.request_id}`} className="border-b border-slate-100 last:border-0">
                        <td className="py-1 text-xs text-red-600" colSpan={2}>No stock for <span className="font-mono">{l.sku_code}</span></td>
                        {selectedOrder.isBatch && <td className="py-1 text-xs">{l.storeName}</td>}
                        <td className="py-1 text-right text-red-600">short {l.shortage}</td><td className="print:hidden" />
                      </tr>
                    ))}
                  </tbody>
                </table>
                {selectedOrder.isBatch && (
                  <div className="mb-4">
                    <div className="text-xs font-medium text-slate-500 mb-1">Sort into stores after picking</div>
                    <table className="w-full text-xs">
                      <tbody>
                        {Object.entries(pickRows.reduce((acc, r) => { const k = r.store || "-"; (acc[k] = acc[k] || {}); acc[k][r.sku_code] = (acc[k][r.sku_code] || 0) + effQty(r); return acc; }, {})).map(([store, skus]) => (
                          <tr key={store} className="border-b border-slate-100 align-top"><td className="py-1 pr-3 font-medium">{store}</td><td className="py-1 font-mono">{Object.entries(skus).map(([k, q]) => `${k} x${q}`).join(", ")}</td></tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <div className="flex flex-wrap gap-2 mb-3 print:hidden">
                  <button type="button" onClick={exportPickList} className={btnSecondary}>Download CSV</button>
                  <button type="button" onClick={() => window.print()} className={btnSecondary}>Print</button>
                </div>
                <label className="flex items-center gap-2 text-sm text-slate-700 mb-3 print:hidden">
                  <input type="checkbox" checked={requireScan} onChange={(e) => { setRequireScan(e.target.checked); setConfirmedPicks(new Set()); }} />
                  Require scan confirmation (bin, then item) before dispatch
                </label>
                {requireScan && pickItems.length > 0 && <ScanConfirm items={pickItems} confirmed={confirmedPicks} setConfirmed={setConfirmedPicks} verb="Pick" />}
                <Field label="Picked/packed by"><input className={inputCls} value={pickMeta.party_name} onChange={(e) => setPickMeta({ party_name: e.target.value })} /></Field>
                <button onClick={confirmPick} disabled={requireScan && !allPicksConfirmed} className={`${btnPrimary} print:hidden`}>{selectedOrder.isBatch ? "Confirm combined pick & dispatch" : "Confirm pick & dispatch order"}</button>
              </>
            )}
          </div>
        </div>
      )}

      {tab === "notes" && (
        <div className="grid grid-cols-3 gap-5">
          <div className={`${card} print:hidden col-span-1`}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-900">Dispatched orders</h3>
              <button onClick={loadDispatches} className="text-slate-400 hover:text-slate-700"><RefreshCw className="w-4 h-4" /></button>
            </div>
            <div className="space-y-1 max-h-[32rem] overflow-auto">
              {dispatches.length === 0 && <div className="text-sm text-slate-400">Nothing dispatched yet.</div>}
              {dispatches.map((d) => (
                <button key={d.order_id} onClick={() => openNote(d.order_id)} className={`w-full text-left px-3 py-2 rounded-md text-sm border ${note?.order_id === d.order_id ? "border-orange-500 bg-orange-50" : "border-slate-200 hover:bg-slate-50"}`}>
                  <div className="font-medium text-slate-900">Order {d.order_id} &middot; {d.store_name || "-"}</div>
                  <div className="text-xs text-slate-500">{d.units_sent} unit(s) &middot; {new Date(d.last_dispatch).toLocaleDateString("en-GB", { timeZone: "Africa/Lagos" })}{d.fully_sent ? "" : " · part delivery"}</div>
                </button>
              ))}
            </div>
          </div>
          <div className="col-span-2">
            {!note && <div className="text-sm text-slate-400">Choose an order to see its delivery note.</div>}
            {note && <DeliveryNote note={note} />}
          </div>
        </div>
      )}

      {tab === "verify" && <VerifyOrder rpc={rpc} isPrivileged={isPrivileged} canManageOrders={canManageOrders} orders={orders} dispatches={dispatches} loadOrders={loadOpenOrders} loadDispatches={loadDispatches} setError={setError} setSuccess={setSuccess} />}
    </div>
  );
}

function Inbound({ rest, rpc, isPrivileged }) {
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
  const submittingRef = useRef(false);
  const [requireScan, setRequireScan] = usePersistentFlag("scanConfirmPutaway", false);
  const [confirmedIn, setConfirmedIn] = useState(() => new Set());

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
      const skuKey = findColumn(rows[0], ["sku_code", "sku code", "sku", "barcode", "bar code", "item code", "ean", "upc"]);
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
        const qty = qtyKey ? parseQty(row[qtyKey]) : 1;
        if (qty <= 0) continue;
        tally.set(sku, (tally.get(sku) || 0) + qty);
      }
      setLines([...tally.entries()].map(([sku_code, qty]) => ({ sku_code, qty: String(qty) })));
    } catch (err) {
      setError("Couldn't read that file: " + err.message);
    }
  };

  const generatePlan = async () => {
    // Merge repeated SKUs so each SKU gets one line (and one bin).
    const merged = new Map();
    lines.forEach((l) => {
      const code = String(l.sku_code || "").trim();
      const q = Number(l.qty);
      if (code && q > 0) merged.set(code, (merged.get(code) || 0) + q);
    });
    const validLines = [...merged.entries()].map(([sku_code, qty]) => ({ sku_code, qty }));
    if (!meta.party_name.trim()) { setError("Enter the supplier/vendor name for this shipment."); return; }
    if (validLines.length === 0) { setError("Scan or add at least one SKU, or upload a packing list."); return; }
    setError(""); setSuccess(""); setPlanLoading(true);
    try {
      const result = await planPutaway(rpc, validLines);
      setPlan(result);
      setConfirmedIn(new Set());
    } catch (err) {
      setError(err.message);
    } finally {
      setPlanLoading(false);
    }
  };

  const updatePlanLocation = (i, location_code) => setPlan((p) => p.map((l, idx) => (idx === i ? { ...l, location_code: location_code.trim() } : l)));

  const unknownLines = plan ? plan.filter((l) => !l.sku_known) : [];

  // Unknown SKU codes: a supervisor/admin can add them to the master list in one
  // click (code only - details can be filled in later); then the plan is rebuilt.
  const addUnknownToMaster = async () => {
    setBusy(true); setError("");
    try {
      const codes = [...new Set(unknownLines.map((l) => l.sku_code))].map((sku_code) => ({ sku_code }));
      for (const batch of chunk(codes, 2000)) {
        await rest("skus?on_conflict=sku_code", { method: "POST", body: JSON.stringify(batch), prefer: "resolution=merge-duplicates,return=minimal" });
      }
      const keep = plan.map((l) => ({ sku_code: l.sku_code, qty: l.qty }));
      const result = await planPutaway(rpc, keep);
      setPlan(result);
      setConfirmedIn(new Set());
      setSuccess(`Added ${codes.length} new SKU code(s) to the master list.`);
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  const removeUnknownLines = () => { setPlan((p) => p.filter((l) => l.sku_known)); setConfirmedIn(new Set()); };

  const planItems = plan ? plan.map((l, i) => ({ key: `${i}|${l.sku_code}|${l.location_code}`, sku_code: l.sku_code, location_code: l.location_code, qty: l.qty })) : [];

  const exportPutaway = () => {
    const rows = [...plan].sort((x, y) => (x.location_code || "").localeCompare(y.location_code || "", undefined, { numeric: true }))
      .map((l) => ({ supplier: meta.party_name, put_away_at: l.location_code, sku_code: l.sku_code, qty: l.qty, new_bin: l.isNew ? "yes" : "no" }));
    downloadCsv(`putaway-${meta.party_name.replace(/[^a-z0-9]+/gi, "-") || "shipment"}.csv`, rows);
  };

  const confirmPutaway = async () => {
    if (!plan || submittingRef.current) return;
    if (unknownLines.length > 0) { setError(`${unknownLines.length} line(s) have SKU codes that aren't in the master list. Add or remove them first.`); return; }
    const missing = plan.filter((l) => !l.location_code);
    if (missing.length > 0) { setError(`${missing.length} line(s) have no assigned location — fill them in manually before confirming (you may be out of empty locations).`); return; }
    if (requireScan && !planItems.every((it) => confirmedIn.has(it.key))) { setError("Scan or confirm every line before saving."); return; }
    submittingRef.current = true;
    setBusy(true); setError(""); setSuccess("");
    try {
      // One call: every line is saved together, or none are (no half-received shipments).
      await rpc("receive_shipment", {
        p_party: meta.party_name.trim(),
        p_type: meta.txn_type,
        p_lines: plan.map((l) => ({ sku_code: l.sku_code, qty: l.qty, location_code: l.location_code })),
      });
      const units = plan.reduce((sum, l) => sum + l.qty, 0);
      setSuccess(`Put away ${plan.length} SKU line(s), ${units} unit(s), from ${meta.party_name}. Stock updated at every assigned location.`);
      setPlan(null); setLines([]); setFileName(""); setMeta({ party_name: "", txn_type: "purchase" }); setConfirmedIn(new Set());
    } catch (err) {
      setError(err.message);
    } finally {
      submittingRef.current = false;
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
            <button onClick={() => setEntryMode("scan")} className={`px-3 py-1.5 text-sm rounded-md font-medium ${entryMode === "scan" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-200"}`}>Scan mode</button>
            <button onClick={() => setEntryMode("manual")} className={`px-3 py-1.5 text-sm rounded-md font-medium ${entryMode === "manual" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-200"}`}>Manual entry</button>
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
          <p className="text-xs text-slate-500 mb-3 print:hidden">Review the assigned locations below (edit any that need correcting), then confirm to log receipt and update stock.</p>
          {unknownLines.length > 0 && (
            <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-3 py-2 mb-3 print:hidden">
              <div className="font-medium mb-1">{unknownLines.length} SKU code(s) aren't in the master list: {unknownLines.slice(0, 8).map((l) => l.sku_code).join(", ")}{unknownLines.length > 8 ? ", ..." : ""}</div>
              <div className="flex flex-wrap gap-2 mt-2">
                {isPrivileged
                  ? <button type="button" onClick={addUnknownToMaster} disabled={busy} className={btnSecondary}>Add these to the master list</button>
                  : <span>Ask a supervisor to add them, or remove those lines.</span>}
                <button type="button" onClick={removeUnknownLines} className={btnSecondary}>Remove these lines</button>
              </div>
            </div>
          )}
          <table className="w-full text-sm mb-4">
            <thead><tr className="text-left text-slate-500 border-b border-slate-200"><th className="py-1 font-medium">SKU</th><th className="py-1 font-medium text-right">Qty</th><th className="py-1 font-medium">Put away at</th></tr></thead>
            <tbody>
              {plan.map((l, i) => (
                <tr key={i} className="border-b border-slate-100 last:border-0">
                  <td className="py-1 font-mono">{l.sku_code}</td>
                  <td className="py-1 text-right">{l.qty}</td>
                  <td className="py-1">
                    <input className={`${inputCls} font-mono text-xs py-1`} value={l.location_code} onChange={(e) => updatePlanLocation(i, e.target.value)} placeholder={!l.location_code ? "No empty location found — enter one" : ""} />
                    {l.isNew && l.sku_known && <span className="text-xs text-blue-600 ml-1">new bin</span>}
                    {!l.sku_known && <span className="text-xs text-amber-700 ml-1">unknown SKU</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex flex-wrap gap-2 mb-3 print:hidden">
            <button type="button" onClick={exportPutaway} className={btnSecondary}>Download CSV</button>
            <button type="button" onClick={() => window.print()} className={btnSecondary}>Print</button>
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700 mb-3 print:hidden">
            <input type="checkbox" checked={requireScan} onChange={(e) => { setRequireScan(e.target.checked); setConfirmedIn(new Set()); }} />
            Require scan confirmation (bin, then item) before saving
          </label>
          {requireScan && planItems.length > 0 && <ScanConfirm items={planItems} confirmed={confirmedIn} setConfirmed={setConfirmedIn} verb="Put away" />}
          <div className="flex gap-2 print:hidden">
            <button onClick={confirmPutaway} disabled={busy || unknownLines.length > 0 || (requireScan && !planItems.every((it) => confirmedIn.has(it.key)))} className={btnPrimary}>{busy ? "Confirming..." : "Confirm putaway"}</button>
            <button onClick={() => { setPlan(null); setConfirmedIn(new Set()); }} className={btnSecondary}>Back to edit</button>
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

  // Download everything (or everything matching the search box) as an Excel file: one sheet laid out
  // exactly like this screen, and a second sheet with one row per SKU per bin for filtering and pivots.
  const [exporting, setExporting] = useState(false);
  const [exportCount, setExportCount] = useState(0);
  const downloadExcel = async () => {
    setExporting(true); setExportCount(0); setError("");
    try {
      const filter = search ? `&sku_code=ilike.*${encodeURIComponent(search)}*` : "";
      const all = [];
      for (let offset = 0; offset < 1000000; offset += 1000) {
        const chunkRows = (await rest(`sku_totals?select=sku_code,total_qty,location_breakdown&order=sku_code${filter}&limit=1000&offset=${offset}`)) || [];
        all.push(...chunkRows);
        setExportCount(all.length);
        if (chunkRows.length < 1000) break;
      }
      const main = [["SKU code", "Total qty", "Locations (code:qty)"], ...all.map((r) => [String(r.sku_code), Number(r.total_qty), r.location_breakdown || ""])];
      const detail = [["SKU code", "Location", "Qty"]];
      for (const r of all) {
        for (const part of String(r.location_breakdown || "").split(", ")) {
          const i = part.lastIndexOf(":");
          if (i > 0) detail.push([String(r.sku_code), part.slice(0, i), Number(part.slice(i + 1))]);
        }
      }
      const wb = XLSX.utils.book_new();
      const ws1 = XLSX.utils.aoa_to_sheet(main); ws1["!cols"] = [{ wch: 18 }, { wch: 11 }, { wch: 70 }];
      const ws2 = XLSX.utils.aoa_to_sheet(detail); ws2["!cols"] = [{ wch: 18 }, { wch: 18 }, { wch: 8 }];
      XLSX.utils.book_append_sheet(wb, ws1, "Stock on hand");
      XLSX.utils.book_append_sheet(wb, ws2, "By location");
      const day = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Lagos" });
      XLSX.writeFile(wb, `tallybin-stock-on-hand-${day}${search ? "-filtered" : ""}.xlsx`);
    } catch (err) {
      setError(err.message);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-base font-semibold text-slate-900">Stock on hand</h2>
        <button onClick={downloadExcel} disabled={exporting} className={btnPrimary}>{exporting ? `Preparing... ${exportCount.toLocaleString()} SKUs` : search ? "Download these results (Excel)" : "Download all (Excel)"}</button>
      </div>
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
                  <span className={`text-xs px-1.5 py-0.5 rounded ${r.txn_kind === "inbound" ? "bg-emerald-50 text-emerald-700" : r.txn_kind === "adjustment" ? "bg-amber-50 text-amber-700" : "bg-sky-50 text-sky-700"}`}>{r.txn_kind === "inbound" && r.txn_type ? `in: ${r.txn_type}` : r.txn_kind}</span>
                </td>
                <td className="py-1.5 font-mono">{r.sku_code}</td>
                <td className="py-1.5 text-slate-500 text-xs">{r.txn_date}</td>
                <td className="py-1.5">{r.party_name}</td>
                <td className="py-1.5 font-mono text-xs">{r.location}</td>
                <td className={`py-1.5 text-right font-medium ${r.txn_kind === "replenishment" ? "text-red-600" : r.quantity < 0 ? "text-red-600" : "text-emerald-700"}`}>{r.txn_kind === "replenishment" ? `-${r.quantity}` : r.quantity > 0 && r.txn_kind === "adjustment" ? `+${r.quantity}` : r.quantity}</td>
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
      // One call for the whole session: every SKU's count is saved together, or none.
      await rpc("record_daily_counts", { p_counts: entries.map(([sku_code, qty]) => ({ sku_code, qty })) });
      setSuccess(`Logged counts for ${entries.length} unique SKU(s).`);
      setTally({});
      setPage(0);
      load();
    } catch (err) {
      setError(err.message.includes("does not exist") ? "Run schema_patch_9.sql in Supabase first to enable daily counts." : err.message);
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
    if (!sku || !location || !(qty > 0)) return;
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
    const skuKey = findKey("sku_code") || findKey("sku code") || findKey("barcode") || findKey("sku");
    const locKey = findKey("location_code") || findKey("location");
    const qtyKey = findKey("quantity") || findKey("qty");
    if (!skuKey || !locKey) return [];
    for (const row of rows) {
      const sku = String(row[skuKey] ?? "").trim();
      const loc = String(row[locKey] ?? "").trim();
      if (!sku || !loc) continue;
      bump(sku, loc, parseQty(row[qtyKey]));
    }
  }

  return [...tally.entries()].map(([key, quantity]) => {
    const [sku_code, location_code] = key.split("|");
    return { sku_code, location_code, quantity };
  });
}

function BulkUpload({ rpc, isAdmin }) {
  const [fileName, setFileName] = useState("");
  const [parsed, setParsed] = useState([]);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [progress, setProgress] = useState(null); // {phase, done, total}
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState("new_only"); // "new_only" | "overwrite"
  const [createLocs, setCreateLocs] = useState(false);
  const [preview, setPreview] = useState(null);
  const [checking, setChecking] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const BATCH = 5000;

  // Batches never split one SKU across two calls, so per-batch counts add up exactly.
  const makeBatches = (rows) => {
    const sorted = [...rows].sort((x, y) => (x.sku_code < y.sku_code ? -1 : x.sku_code > y.sku_code ? 1 : 0));
    const batches = [];
    let cur = [];
    for (const r of sorted) {
      if (cur.length >= BATCH && r.sku_code !== cur[cur.length - 1].sku_code) { batches.push(cur); cur = []; }
      cur.push(r);
    }
    if (cur.length) batches.push(cur);
    return batches;
  };

  const runPreview = async (rows) => {
    setChecking(true); setPreview(null); setError("");
    try {
      const batches = makeBatches(rows);
      const totals = { rows: 0, ignored_zero: 0, new_skus: 0, new_stock_rows: 0, unchanged_rows: 0, would_change_rows: 0, missing_location_rows: 0 };
      const missing = new Set();
      setProgress({ phase: "Checking the file against your current stock", done: 0, total: rows.length });
      let done = 0;
      for (const batch of batches) {
        const r = await rpc("stock_import_preview", { p_rows: batch });
        Object.keys(totals).forEach((k) => { totals[k] += Number(r?.[k] || 0); });
        (r?.missing_locations || []).forEach((c) => missing.add(c));
        done += batch.length;
        setProgress({ phase: "Checking the file against your current stock", done, total: rows.length });
      }
      setPreview({ ...totals, missing: [...missing] });
    } catch (err) {
      setError(err.message.includes("does not exist") ? "Run schema_patch_9.sql in Supabase first." : err.message);
    } finally {
      setChecking(false); setProgress(null);
    }
  };

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(""); setSuccess("");  setPreview(null); setConfirmText("");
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
      if (result.length === 0) { setError("Couldn't find recognizable columns. Expected 'SKU CODE' + 'COMBINED LOCATIONS', or 'sku_code' + 'location_code' (+ optional 'quantity')."); return; }
      setParsed(result);
      runPreview(result);
    } catch (err) {
      setError("Couldn't read that file: " + err.message);
    }
  };

  const needsTypedConfirm = mode === "overwrite" && (preview?.would_change_rows || 0) > 0;
  const confirmOk = !needsTypedConfirm || confirmText.trim() === "OVERWRITE";

  const runImport = async () => {
    if (!preview || !confirmOk) return;
    setBusy(true); setError(""); setSuccess("");
    const batches = makeBatches(parsed);
    const sum = { inserted: 0, updated: 0, skipped_existing: 0, rejected_unknown_location: 0 };
    let done = 0;
    try {
      setProgress({ phase: `Importing ${parsed.length} stock rows`, done: 0, total: parsed.length });
      for (const batch of batches) {
        const r = await rpc("apply_stock_import", { p_rows: batch, p_mode: mode, p_create_locations: createLocs });
        Object.keys(sum).forEach((k) => { sum[k] += Number(r?.[k] || 0); });
        done += batch.length;
        setProgress({ phase: `Importing ${parsed.length} stock rows`, done, total: parsed.length });
      }
      const parts = [`${sum.inserted} new stock row(s) added`];
      if (sum.updated) parts.push(`${sum.updated} changed to match the file`);
      if (sum.skipped_existing) parts.push(`${sum.skipped_existing} existing row(s) left alone (different quantity)`);
      if (sum.rejected_unknown_location) parts.push(`${sum.rejected_unknown_location} row(s) skipped because their location doesn't exist`);
      setSuccess("Import finished: " + parts.join(", ") + ". Every change is in the Ledger.");
       setFileName(""); setPreview(null); setConfirmText("");
    } catch (err) {
      setError(`${err.message} - ${done} of ${parsed.length} rows were already saved before this stopped. It is safe to upload the same file again; saved rows won't be repeated.`);
    } finally {
      setBusy(false); setProgress(null);
    }
  };

  const uniqueSkus = new Set(parsed.map((r) => r.sku_code)).size;

  return (
    <div>
      <h2 className="text-base font-semibold text-slate-900 mb-4">Bulk upload SKUs and stock</h2>
      <Banner error={error} success={success} onClear={() => { setError(""); setSuccess(""); }} />
      <div className={`${card} max-w-xl`}>
        <p className="text-xs text-slate-500 mb-3">
          Upload your SKU Master List export (.xlsx or .csv). The "COMBINED LOCATIONS" column is understood automatically, and
          so is a flat file with sku_code, location_code and quantity. The file is checked against your live stock before anything is saved.
        </p>

        <div className="mb-3 space-y-2">
          <label className="flex items-start gap-2 text-sm text-slate-800">
            <input type="radio" name="importmode" className="mt-1" checked={mode === "new_only"} onChange={() => setMode("new_only")} />
            <span><strong>Add new rows only</strong> (safe). Existing stock is never changed. Use this for the first load and for adding new SKUs.</span>
          </label>
          <label className={`flex items-start gap-2 text-sm ${isAdmin ? "text-slate-800" : "text-slate-400"}`}>
            <input type="radio" name="importmode" className="mt-1" disabled={!isAdmin} checked={mode === "overwrite"} onChange={() => setMode("overwrite")} />
            <span><strong>Overwrite existing quantities</strong> (admin only). Sets stock to what the file says and logs every change. Stock not in the file is left alone.</span>
          </label>
          <label className="flex items-start gap-2 text-xs text-slate-600 pt-1">
            <input type="checkbox" className="mt-0.5" checked={createLocs} onChange={(e) => setCreateLocs(e.target.checked)} />
            <span>Also create locations that don't exist yet. Leave this off unless you are sure, because a typo in a location code would create a junk bin.</span>
          </label>
        </div>

        <input type="file" accept=".xlsx,.xls,.csv" onChange={handleFile} className="text-sm mb-4" />

        {parsed.length > 0 && (
          <div className="bg-slate-50 border border-slate-200 rounded-md px-3 py-2 text-sm mb-3">
            Found <strong>{uniqueSkus}</strong> unique SKUs across <strong>{parsed.length}</strong> SKU/location rows in {fileName}.
          </div>
        )}

        {preview && (
          <div className="border border-slate-200 rounded-md px-3 py-2 text-sm mb-3 space-y-1">
            <div className="font-medium text-slate-900">What this upload will do</div>
            <div>New SKUs: <strong>{preview.new_skus}</strong></div>
            <div>New stock rows: <strong>{preview.new_stock_rows}</strong></div>
            <div>Already in the system with the same quantity: <strong>{preview.unchanged_rows}</strong></div>
            <div className={preview.would_change_rows > 0 ? "text-amber-700" : ""}>
              Already in the system with a different quantity: <strong>{preview.would_change_rows}</strong>
              {preview.would_change_rows > 0 && (mode === "new_only" ? " - these will be left alone." : " - these WILL be changed to match the file.")}
            </div>
            {preview.ignored_zero > 0 && <div className="text-slate-500">Rows with quantity 0 ignored: {preview.ignored_zero}</div>}
            {preview.missing_location_rows > 0 && (
              <div className="text-red-700 text-xs pt-1">
                {preview.missing_location_rows} row(s) point at locations that don't exist{createLocs ? " and will be created" : " and will be skipped"}:{" "}
                <span className="font-mono">{preview.missing.slice(0, 12).join(", ")}{preview.missing.length > 12 ? ", ..." : ""}</span>
                {!createLocs && <div>Add those under Locations first, or tick "create locations" above.</div>}
              </div>
            )}
          </div>
        )}

        {needsTypedConfirm && (
          <div className="mb-3">
            <span className="block text-xs font-medium text-red-700 mb-1">Type OVERWRITE to confirm changing {preview.would_change_rows} existing stock row(s)</span>
            <input className={inputCls} value={confirmText} onChange={(e) => setConfirmText(e.target.value)} placeholder="OVERWRITE" />
          </div>
        )}

        {progress && (
          <div className="mb-4">
            <div className="text-xs text-slate-600 mb-1">{progress.phase}</div>
            <div className="w-full bg-slate-200 rounded-full h-2 mb-1">
              <div className="bg-orange-500 h-2 rounded-full transition-all" style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%` }} />
            </div>
            <div className="text-xs text-slate-500">{progress.done} / {progress.total}</div>
          </div>
        )}

        <button disabled={!preview || busy || checking || !confirmOk} onClick={runImport} className={btnPrimary}>
          {busy ? "Importing..." : checking ? "Checking file..." : `Import ${parsed.length || ""} rows`}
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
            <div className="w-full bg-slate-200 rounded-full h-2 mb-1"><div className="bg-orange-500 h-2 rounded-full transition-all" style={{ width: `${(uploadProgress.done / uploadProgress.total) * 100}%` }} /></div>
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
                        <button onClick={() => moveStock(r)} className="text-orange-700 text-xs hover:underline">Move</button>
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

function Tile({ label, value, sub, tone = "slate", onClick }) {
  const tones = {
    slate: ["border-slate-200 bg-white", "text-slate-900", "border-l-slate-300"],
    green: ["border-emerald-200 bg-emerald-50", "text-emerald-700", "border-l-emerald-500"],
    blue: ["border-sky-200 bg-sky-50", "text-sky-700", "border-l-sky-500"],
    amber: ["border-amber-200 bg-amber-50", "text-amber-700", "border-l-amber-500"],
    red: ["border-red-200 bg-red-50", "text-red-700", "border-l-red-500"],
  };
  const [box, text, bar] = tones[tone];
  const Tag = onClick ? "button" : "div";
  return (
    <Tag onClick={onClick} className={`text-left rounded-xl border border-l-4 p-4 shadow-sm ${box} ${bar} ${onClick ? "hover:shadow-md cursor-pointer" : ""}`}>
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500 mb-1">{label}</div>
      <div className={`text-4xl font-bold tabular-nums ${text}`}>{value}</div>
      {sub && <div className="text-xs text-slate-500 mt-1">{sub}</div>}
    </Tag>
  );
}

function Home({ rest, rpc, setPage, isPrivileged }) {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [mismatches, setMismatches] = useState(0);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      setStats(await rpc("dashboard_stats", {}));
      try { setMismatches(((await rest("order_verifications?select=id&result=eq.mismatch&resolved=eq.false&limit=1000")) || []).length); } catch { setMismatches(0); }
    }
    catch (err) { setError(err.message.includes("does not exist") ? "Run schema_patch_11.sql in Supabase first." : err.message); }
    finally { setLoading(false); }
  }, [rpc, rest]);
  useEffect(() => { load(); }, [load]);

  const n = (v) => Number(v || 0).toLocaleString();
  const days = stats?.last_7_days || [];
  const peak = Math.max(1, ...days.map((d) => Math.max(Number(d.received), Number(d.dispatched))));

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-base font-semibold text-slate-900">Home</h2>
        <button onClick={load} className="text-slate-400 hover:text-slate-700" title="Refresh"><RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} /></button>
      </div>
      <Banner error={error} success="" onClear={() => setError("")} />
      {!stats && !error && <div className="text-sm text-slate-400">Loading...</div>}
      {stats && (
        <>
          <div className="text-xs font-medium text-slate-500 mb-2">Today</div>
          <div className="grid grid-cols-3 gap-4 mb-6">
            <Tile label="Received today" value={n(stats.received_today)} sub="units from suppliers" tone="green" onClick={() => setPage("inbound")} />
            <Tile label="Dispatched today" value={n(stats.dispatched_today)} sub="units picked for stores" tone="blue" onClick={() => setPage("replenishment")} />
            <Tile label="Returns today" value={n(stats.returns_today)} sub="units back in" onClick={() => setPage("ledger")} />
          </div>

          <div className="text-xs font-medium text-slate-500 mb-2">Needs attention</div>
          <div className="grid grid-cols-5 gap-4 mb-6">
            <Tile label="Open orders" value={n(stats.open_orders)} sub={`${n(stats.open_units)} units to pick`} tone={Number(stats.open_orders) > 0 ? "amber" : "slate"} onClick={() => setPage("replenishment")} />
            <Tile label="Low stock SKUs" value={n(stats.low_stock)} sub="below reorder level or short for orders" tone={Number(stats.low_stock) > 0 ? "red" : "slate"} onClick={() => setPage("reports")} />
            <Tile label="Short-pick reports" value={n(stats.open_short_picks)} sub="waiting for a bin count" tone={Number(stats.open_short_picks) > 0 ? "red" : "slate"} onClick={isPrivileged ? () => setPage("audit") : undefined} />
            <Tile label="Unresolved mismatches" value={n(mismatches)} sub="orders verified with errors" tone={mismatches > 0 ? "red" : "green"} onClick={isPrivileged ? () => setPage("audit") : undefined} />
            <Tile label="Bins never counted" value={`${n(stats.bins_never_counted)}`} sub={`of ${n(stats.bins_with_stock)} bins holding stock`} tone={Number(stats.bins_never_counted) > 0 ? "amber" : "green"} onClick={isPrivileged ? () => setPage("count") : undefined} />
          </div>

          <div className="text-xs font-medium text-slate-500 mb-2">Warehouse</div>
          <div className="grid grid-cols-4 gap-4 mb-6">
            <Tile label="Units on hand" value={n(stats.units_on_hand)} onClick={() => setPage("overview")} />
            <Tile label="SKUs in stock" value={n(stats.skus_in_stock)} onClick={() => setPage("overview")} />
            <Tile label="Empty locations" value={n(stats.empty_locations)} sub={`of ${n(stats.active_locations)} active`} />
            <Tile label="Stock accuracy check" value="Run" sub="compare history with shelves" onClick={() => setPage("reports")} />
          </div>

          <div className={card}>
            <div className="flex items-center justify-between mb-3">
              <div className="text-sm font-semibold text-slate-900">Last 7 days</div>
              <div className="flex gap-3 text-xs text-slate-500"><span><span className="inline-block w-2 h-2 bg-emerald-500 rounded-sm mr-1" />Received</span><span><span className="inline-block w-2 h-2 bg-sky-600 rounded-sm mr-1" />Dispatched</span></div>
            </div>
            <div className="flex items-end gap-3 h-32">
              {days.map((d) => (
                <div key={d.day} className="flex-1 flex flex-col items-center justify-end h-full">
                  <div className="flex items-end gap-1 h-24 w-full justify-center">
                    <div className="w-3 bg-emerald-500 rounded-t" style={{ height: `${(Number(d.received) / peak) * 100}%`, minHeight: Number(d.received) > 0 ? 2 : 0 }} title={`Received ${d.received}`} />
                    <div className="w-3 bg-sky-600 rounded-t" style={{ height: `${(Number(d.dispatched) / peak) * 100}%`, minHeight: Number(d.dispatched) > 0 ? 2 : 0 }} title={`Dispatched ${d.dispatched}`} />
                  </div>
                  <div className="text-[10px] text-slate-500 mt-1">{new Date(d.day + "T12:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric" })}</div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// Stock take by bin: count everything physically in a bin, compare with what the
// system says, then post the differences as logged adjustments.
function StockTake({ rest, rpc, preset, clearPreset }) {
  const [step, setStep] = useState("choose"); // choose | count | review
  const [bins, setBins] = useState([]);
  const [binInput, setBinInput] = useState("");
  const [bin, setBin] = useState("");
  const [lines, setLines] = useState([]); // [{sku_code, qty}]
  const [scanValue, setScanValue] = useState("");
  const [tick, setTick] = useState(0);
  const [review, setReview] = useState([]);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);

  const loadBins = useCallback(async () => {
    try { setBins((await rpc("bins_to_count", { p_limit: 40 })) || []); }
    catch (err) { setError(err.message.includes("does not exist") ? "Run schema_patch_11.sql in Supabase first." : err.message); }
  }, [rpc]);
  useEffect(() => { loadBins(); }, [loadBins]);

  const startCount = useCallback(async (code) => {
    const value = String(code || "").trim();
    if (!value) { setError("Enter or scan a bin code."); return; }
    setError(""); setSuccess("");
    try {
      const rows = await rest(`locations?select=location_code&location_code=eq.${encodeURIComponent(value)}`);
      if (!rows || rows.length === 0) { setError(`Location ${value} not found.`); return; }
      setBin(value); setLines([]); setReview([]); setNote(""); setStep("count"); setTick((t) => t + 1);
    } catch (err) { setError(err.message); }
  }, [rest]);

  useEffect(() => { if (preset) { startCount(preset); clearPreset(); } }, [preset, startCount, clearPreset]);

  const addScan = (code) => {
    setLines((prev) => {
      const i = prev.findIndex((l) => l.sku_code === code);
      if (i >= 0) return prev.map((l, idx) => (idx === i ? { ...l, qty: l.qty + 1 } : l));
      return [...prev, { sku_code: code, qty: 1 }];
    });
    setScanValue(""); setTick((t) => t + 1);
  };
  const setQty = (sku, v) => setLines((prev) => prev.map((l) => (l.sku_code === sku ? { ...l, qty: Math.max(0, Number(String(v).replace(/[^0-9]/g, "")) || 0) } : l)));
  const removeLine = (sku) => setLines((prev) => prev.filter((l) => l.sku_code !== sku));

  const countsPayload = () => lines.filter((l) => l.qty > 0).map((l) => ({ sku_code: l.sku_code, qty: l.qty }));

  const goReview = async () => {
    setError(""); setBusy(true);
    try {
      setReview((await rpc("bin_count_preview", { p_location: bin, p_counts: countsPayload() })) || []);
      setStep("review");
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  const post = async () => {
    setError(""); setBusy(true);
    try {
      const r = await rpc("post_bin_count", { p_location: bin, p_counts: countsPayload(), p_note: note });
      const changed = Number(r?.changed_lines || 0);
      setSuccess(changed === 0 ? `Bin ${bin} counted - everything matched.` : `Bin ${bin} counted: ${changed} line(s) corrected (${r.variance_units} unit(s) of difference). Every change is in the ledger.`);
      setStep("choose"); setBin(""); setBinInput(""); setLines([]); setReview([]);
      loadBins();
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  const unknown = review.filter((r) => !r.known);
  const diffs = review.filter((r) => r.diff !== 0);

  return (
    <div>
      <h2 className="text-base font-semibold text-slate-900 mb-4">Stock take by bin</h2>
      <Banner error={error} success={success} onClear={() => { setError(""); setSuccess(""); }} />

      {step === "choose" && (
        <div className="grid grid-cols-2 gap-5">
          <div className={card}>
            <p className="text-xs text-slate-500 mb-3">Count every item physically in one bin. Anything the system thinks is there but you don't count is treated as missing. Differences are posted as logged adjustments.</p>
            <Field label="Bin to count"><input className={inputCls} value={binInput} onChange={(e) => setBinInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); startCount(binInput); } }} placeholder="Scan or type a bin code" /></Field>
            <button onClick={() => startCount(binInput)} className={btnPrimary}>Start counting</button>
          </div>
          <div className={card}>
            <div className="flex items-center justify-between mb-2">
              <div className="text-sm font-semibold text-slate-900">Count these next</div>
              <button onClick={loadBins} className="text-slate-400 hover:text-slate-700"><RefreshCw className="w-4 h-4" /></button>
            </div>
            <div className="text-xs text-slate-500 mb-2">Bins holding stock, never-counted first, then the oldest count.</div>
            <div className="max-h-96 overflow-auto">
              {bins.length === 0 && <div className="text-sm text-slate-400">No bins with stock.</div>}
              {bins.map((b) => (
                <button key={b.location_code} onClick={() => startCount(b.location_code)} className="w-full text-left flex items-center justify-between py-1.5 px-2 text-sm hover:bg-slate-50 rounded border-b border-slate-100">
                  <span><span className="font-mono">{b.location_code}</span> <span className="text-xs text-slate-500">{b.skus} SKU, {b.units} units</span></span>
                  <span className={`text-xs ${b.last_counted ? "text-slate-500" : "text-amber-700"}`}>{b.last_counted ? new Date(b.last_counted).toLocaleDateString("en-GB", { timeZone: "Africa/Lagos" }) : "never counted"}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {step === "count" && (
        <div className={`${card} max-w-xl`}>
          <div className="flex items-center justify-between mb-3">
            <div className="text-sm font-semibold text-slate-900">Counting <span className="font-mono">{bin}</span></div>
            <button onClick={() => { setStep("choose"); setBin(""); setLines([]); }} className="text-xs text-slate-400 hover:underline">Cancel</button>
          </div>
          <p className="text-xs text-slate-500 mb-2">Scan each unit in the bin. Scanning the same SKU again adds one. You can also correct a quantity by typing.</p>
          <ScanField value={scanValue} onChange={setScanValue} onScan={addScan} refocusKey={tick} placeholder="Scan an item" />
          <div className="mt-3 max-h-72 overflow-auto">
            {lines.length === 0 && <div className="text-sm text-slate-400">Nothing counted yet. An empty bin is valid - go straight to review.</div>}
            {lines.map((l) => (
              <div key={l.sku_code} className="flex items-center justify-between py-1 border-b border-slate-100 text-sm">
                <span className="font-mono">{l.sku_code}</span>
                <span className="flex items-center gap-2">
                  <input className={`${inputCls} !w-20`} type="text" inputMode="numeric" value={l.qty} onChange={(e) => setQty(l.sku_code, e.target.value)} />
                  <button onClick={() => removeLine(l.sku_code)} className="text-slate-400 hover:text-red-600">&times;</button>
                </span>
              </div>
            ))}
          </div>
          <div className="mt-4"><button onClick={goReview} disabled={busy} className={btnPrimary}>{busy ? "Checking..." : "Review differences"}</button></div>
        </div>
      )}

      {step === "review" && (
        <div className={`${card} max-w-xl`}>
          <div className="text-sm font-semibold text-slate-900 mb-2">Review - <span className="font-mono">{bin}</span></div>
          {diffs.length === 0
            ? <div className="text-sm text-emerald-700 mb-3">Everything matches the system.</div>
            : <div className="text-sm text-amber-700 mb-3">{diffs.length} line(s) differ. Posting will correct the system to your count.</div>}
          <table className="w-full text-sm mb-3">
            <thead><tr className="text-left text-slate-500 border-b border-slate-200"><th className="py-1 font-medium">SKU</th><th className="py-1 font-medium text-right">System</th><th className="py-1 font-medium text-right">Counted</th><th className="py-1 font-medium text-right">Difference</th></tr></thead>
            <tbody>
              {review.map((r) => (
                <tr key={r.sku_code} className="border-b border-slate-100 last:border-0">
                  <td className="py-1 font-mono">{r.sku_code}{!r.known && <span className="text-xs text-red-600 ml-2">not in master list</span>}</td>
                  <td className="py-1 text-right">{r.system_qty}</td><td className="py-1 text-right">{r.counted_qty}</td>
                  <td className={`py-1 text-right font-medium ${r.diff < 0 ? "text-red-600" : r.diff > 0 ? "text-emerald-700" : "text-slate-400"}`}>{r.diff > 0 ? `+${r.diff}` : r.diff}</td>
                </tr>
              ))}
              {review.length === 0 && <tr><td colSpan={4} className="py-2 text-slate-400">Bin is empty in the system and nothing was counted.</td></tr>}
            </tbody>
          </table>
          {unknown.length > 0 && <div className="text-xs text-red-600 mb-3">Some scanned codes aren't in the master list. Go back and remove them (or add them under SKU lookup / add) before posting.</div>}
          <Field label="Note (optional)"><input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. monthly cycle count" /></Field>
          <div className="flex gap-2">
            <button onClick={post} disabled={busy || unknown.length > 0} className={btnPrimary}>{busy ? "Posting..." : "Post count"}</button>
            <button onClick={() => setStep("count")} className={btnSecondary}>Back to counting</button>
          </div>
        </div>
      )}
    </div>
  );
}

function MoveStock({ rest, rpc }) {
  const [mode, setMode] = useState("sku");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);
  // single SKU
  const [skuQuery, setSkuQuery] = useState("");
  const [sku, setSku] = useState("");
  const [holdings, setHoldings] = useState([]);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [qty, setQty] = useState("");
  const [note, setNote] = useState("");
  // whole bin
  const [binFrom, setBinFrom] = useState("");
  const [binTo, setBinTo] = useState("");

  const loadHoldings = async (code) => {
    try {
      const rows = await rest(`sku_stock?select=location_code,quantity&sku_code=eq.${encodeURIComponent(code)}&quantity=gt.0&order=quantity.desc&limit=50`);
      setHoldings(rows || []);
      if (rows && rows.length === 1) { setFrom(rows[0].location_code); setQty(String(rows[0].quantity)); } else { setFrom(""); setQty(""); }
    } catch (err) { setError(err.message); }
  };

  const chooseSku = (r) => { setSku(r.sku_code); setSkuQuery(r.sku_code); setTo(""); setSuccess(""); setError(""); loadHoldings(r.sku_code); };
  const chooseFrom = (h) => { setFrom(h.location_code); setQty(String(h.quantity)); };

  const submitMove = async (e) => {
    e.preventDefault();
    const q = Number(qty);
    if (!sku || !from || !to.trim() || !(q > 0)) { setError("Choose a SKU, the bin it's in, the destination bin and a quantity."); return; }
    setBusy(true); setError(""); setSuccess("");
    try {
      await rpc("move_stock", { p_sku: sku, p_from: from, p_to: to.trim(), p_qty: q, p_note: note });
      setSuccess(`Moved ${q} x ${sku} from ${from} to ${to.trim()}.`);
      setTo(""); setNote("");
      loadHoldings(sku);
    } catch (err) {
      setError(err.message.includes("does not exist") && err.message.includes("function") ? "Run schema_patch_11.sql in Supabase first." : err.message);
    } finally { setBusy(false); }
  };

  const submitBin = async (e) => {
    e.preventDefault();
    if (!binFrom.trim() || !binTo.trim()) { setError("Enter both bins."); return; }
    if (!window.confirm(`Move EVERYTHING in ${binFrom.trim()} to ${binTo.trim()}?`)) return;
    setBusy(true); setError(""); setSuccess("");
    try {
      const n = await rpc("move_bin", { p_from: binFrom.trim(), p_to: binTo.trim(), p_note: null });
      setSuccess(`Moved ${n} SKU line(s) from ${binFrom.trim()} to ${binTo.trim()}. ${binFrom.trim()} is now empty and can be reused.`);
      setBinFrom(""); setBinTo("");
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  const modeBtn = (id, label) => (
    <button onClick={() => { setMode(id); setError(""); setSuccess(""); }} className={`px-3 py-1.5 text-sm rounded-md font-medium ${mode === id ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-200"}`}>{label}</button>
  );

  return (
    <div>
      <h2 className="text-base font-semibold text-slate-900 mb-4">Move stock</h2>
      <div className="flex gap-1 mb-4">{modeBtn("sku", "Move a SKU")}{modeBtn("bin", "Move a whole bin")}</div>
      <Banner error={error} success={success} onClear={() => { setError(""); setSuccess(""); }} />

      {mode === "sku" && (
        <form onSubmit={submitMove} className={`${card} max-w-xl`}>
          <p className="text-xs text-slate-500 mb-3">Move units from one bin to another. It's logged as one move, so stock totals don't change.</p>
          <Field label="SKU"><SkuSearchInput rest={rest} value={skuQuery} onChange={(v) => { setSkuQuery(v); if (v !== sku) { setSku(""); setHoldings([]); setFrom(""); } }} onSelect={chooseSku} placeholder="Search or scan the SKU" /></Field>
          {sku && (
            <div className="mb-3">
              <span className="block text-xs font-medium text-slate-500 mb-1">Currently in</span>
              {holdings.length === 0 && <div className="text-sm text-slate-400">No stock recorded for this SKU.</div>}
              <div className="flex flex-wrap gap-2">
                {holdings.map((h) => (
                  <button type="button" key={h.location_code} onClick={() => chooseFrom(h)} className={`px-2 py-1 rounded border text-xs font-mono ${from === h.location_code ? "border-orange-500 bg-orange-50" : "border-slate-200 hover:bg-slate-50"}`}>{h.location_code} <span className="text-slate-500">x{h.quantity}</span></button>
                ))}
              </div>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field label="To bin"><input className={inputCls} value={to} onChange={(e) => setTo(e.target.value)} placeholder="Scan or type the new bin" /></Field>
            <Field label="Quantity"><input className={inputCls} type="text" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value.replace(/[^0-9]/g, ""))} /></Field>
          </div>
          <Field label="Note (optional)"><input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          <button type="submit" disabled={busy} className={btnPrimary}>{busy ? "Moving..." : "Move"}</button>
        </form>
      )}

      {mode === "bin" && (
        <form onSubmit={submitBin} className={`${card} max-w-xl`}>
          <p className="text-xs text-slate-500 mb-3">Move everything in one bin to another - useful for consolidating partly empty boxes. The old bin becomes empty and can be reused.</p>
          <div className="grid grid-cols-2 gap-3">
            <Field label="From bin"><input className={inputCls} value={binFrom} onChange={(e) => setBinFrom(e.target.value)} /></Field>
            <Field label="To bin"><input className={inputCls} value={binTo} onChange={(e) => setBinTo(e.target.value)} /></Field>
          </div>
          <button type="submit" disabled={busy} className={btnPrimary}>{busy ? "Moving..." : "Move everything"}</button>
        </form>
      )}
    </div>
  );
}

function Audit({ rest, rpc, goCount, isAdmin }) {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Lagos" });
  const [tab, setTab] = useState("activity");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [staff, setStaff] = useState([]);
  const [stores, setStores] = useState([]);
  // activity
  const [rows, setRows] = useState([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [userId, setUserId] = useState("");
  const [kind, setKind] = useState("");
  const [from, setFrom] = useState(today.slice(0, 8) + "01");
  const [to, setTo] = useState(today);
  const [hideImports, setHideImports] = useState(true);
  // short picks / cancelled
  const [exceptions, setExceptions] = useState([]);
  const [onlyOpen, setOnlyOpen] = useState(true);
  const [cancelled, setCancelled] = useState([]);
  const AUDIT_PAGE = 50;
  const [verifs, setVerifs] = useState([]);
  const [onlyMismatch, setOnlyMismatch] = useState(true);
  const [gateOn, setGateOn] = useState(false);
  const [expanded, setExpanded] = useState(null);
  const [subs, setSubs] = useState([]);
  const emailOf = (id) => staff.find((s) => s.id === id)?.email || (id ? "unknown user" : "-");

  useEffect(() => {
    rpc("staff_directory", {}).then((r) => setStaff(r || [])).catch((e) => setError(e.message.includes("does not exist") ? "Run schema_patch_11.sql in Supabase first." : e.message));
    rest("stores?select=id,name").then((r) => setStores(r || [])).catch(() => {});
  }, [rpc, rest]);

  const loadActivity = useCallback(async () => {
    if (!from || !to || from > to) { setError("Pick a valid date range."); return; }
    setLoading(true); setError("");
    try {
      const start = new Date(`${from}T00:00:00+01:00`).toISOString();
      const end = new Date(new Date(`${to}T00:00:00+01:00`).getTime() + 24 * 3600 * 1000).toISOString();
      let q = `activity_log?select=*&order=at.desc&limit=${AUDIT_PAGE + 1}&offset=${page * AUDIT_PAGE}&at=gte.${encodeURIComponent(start)}&at=lt.${encodeURIComponent(end)}`;
      if (userId) q += `&user_id=eq.${userId}`;
      if (kind) q += `&kind=eq.${encodeURIComponent(kind)}`;
      if (hideImports) q += `&detail=not.like.${encodeURIComponent("import*")}&detail=not.like.${encodeURIComponent("ledger baseline*")}`;
      const data = (await rest(q)) || [];
      setHasMore(data.length > AUDIT_PAGE);
      setRows(data.slice(0, AUDIT_PAGE));
    } catch (err) {
      setError(err.message.includes("does not exist") ? "Run schema_patch_11.sql in Supabase first." : err.message);
    } finally { setLoading(false); }
  }, [rest, from, to, userId, kind, hideImports, page]);

  const loadExceptions = useCallback(async () => {
    try {
      setExceptions((await rest(`pick_exceptions?select=*&order=reported_at.desc&limit=100${onlyOpen ? "&resolved=eq.false" : ""}`)) || []);
    } catch (err) { setError(err.message); }
  }, [rest, onlyOpen]);

  const loadCancelled = useCallback(async () => {
    try { setCancelled((await rest("cancelled_orders?select=*&order=cancelled_at.desc&limit=100")) || []); }
    catch (err) { setError(err.message.includes("does not exist") ? "Run schema_patch_10.sql in Supabase first." : err.message); }
  }, [rest]);

  const loadVerifs = useCallback(async () => {
    try {
      const q = onlyMismatch ? "&result=eq.mismatch&resolved=eq.false" : "";
      setVerifs((await rest(`order_verifications?select=*&order=id.desc&limit=100${q}`)) || []);
      try { setSubs((await rest("order_substitutions?select=*&order=id.desc&limit=50")) || []); } catch { setSubs([]); }
      const st = await rest("app_settings?select=value&key=eq.require_verification");
      setGateOn(!!(st && st[0] && st[0].value === "on"));
    } catch (err) { setError(err.message.includes("does not exist") ? "Run schema_patch_14.sql in Supabase first." : err.message); }
  }, [rest, onlyMismatch]);
  useEffect(() => { if (tab === "verify") loadVerifs(); }, [tab, loadVerifs]);
  const toggleGate = async () => {
    const next = gateOn ? "off" : "on";
    if (!window.confirm(next === "on" ? "Turn ON: no order can be dispatched until it has a matching verification (or a supervisor override)?" : "Turn OFF the verification requirement?")) return;
    try { await rpc("set_setting", { p_key: "require_verification", p_value: next }); setGateOn(next === "on"); setSuccess(next === "on" ? "Dispatch now requires a verified order." : "Verification is optional again."); }
    catch (err) { setError(err.message); }
  };
  const resolveVerif = async (id) => {
    const note = window.prompt("What was done about it? (optional)", "");
    if (note === null) return;
    try { await rpc("resolve_verification", { p_id: id, p_note: note }); setSuccess("Marked as resolved."); loadVerifs(); }
    catch (err) { setError(err.message); }
  };
  useEffect(() => { if (tab === "activity") loadActivity(); }, [tab, loadActivity]);
  useEffect(() => { if (tab === "short") loadExceptions(); }, [tab, loadExceptions]);
  useEffect(() => { if (tab === "cancelled") loadCancelled(); }, [tab, loadCancelled]);
  useEffect(() => { setPage(0); }, [from, to, userId, kind, hideImports]);

  const resolve = async (id) => {
    const reason = window.prompt("What was the outcome? (optional)", "");
    if (reason === null) return;
    setError(""); setSuccess("");
    try { await rpc("resolve_pick_exception", { p_id: id, p_note: reason }); setSuccess("Marked as resolved."); loadExceptions(); }
    catch (err) { setError(err.message); }
  };

  const fmt = (t) => new Date(t).toLocaleString("en-GB", { timeZone: "Africa/Lagos", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
  const kinds = ["receive", "pick", "adjustment", "move", "bin count", "short pick", "order created", "order cancelled"];
  const tabBtn = (id, label) => (
    <button onClick={() => { setTab(id); setError(""); setSuccess(""); }} className={`px-3 py-1.5 text-sm rounded-md font-medium ${tab === id ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-200"}`}>{label}</button>
  );

  return (
    <div>
      <h2 className="text-base font-semibold text-slate-900 mb-4">Audit</h2>
      <div className="flex gap-1 mb-4">{tabBtn("activity", "Who did what")}{tabBtn("verify", "Verifications")}{tabBtn("short", "Short picks")}{tabBtn("cancelled", "Cancelled orders")}</div>
      <Banner error={error} success={success} onClear={() => { setError(""); setSuccess(""); }} />

      {tab === "activity" && (
        <div>
          <div className={`${card} mb-4`}>
            <div className="grid grid-cols-4 gap-3">
              <Field label="From"><input type="date" className={inputCls} value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
              <Field label="To"><input type="date" className={inputCls} value={to} onChange={(e) => setTo(e.target.value)} /></Field>
              <Field label="Person">
                <select className={inputCls} value={userId} onChange={(e) => setUserId(e.target.value)}>
                  <option value="">Everyone</option>
                  {staff.map((s) => <option key={s.id} value={s.id}>{s.email}</option>)}
                </select>
              </Field>
              <Field label="Action">
                <select className={inputCls} value={kind} onChange={(e) => setKind(e.target.value)}>
                  <option value="">All actions</option>
                  {kinds.map((k) => <option key={k} value={k}>{k}</option>)}
                </select>
              </Field>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" checked={hideImports} onChange={(e) => setHideImports(e.target.checked)} />Hide bulk-import and baseline entries</label>
          </div>
          <div className={card}>
            <table className="w-full text-sm">
              <thead><tr className="text-left text-slate-500 border-b border-slate-200"><th className="py-1.5 font-medium">When</th><th className="py-1.5 font-medium">Who</th><th className="py-1.5 font-medium">Action</th><th className="py-1.5 font-medium">SKU</th><th className="py-1.5 font-medium">Bin</th><th className="py-1.5 font-medium text-right">Qty</th><th className="py-1.5 font-medium">Detail</th></tr></thead>
              <tbody>
                {loading && <tr><td colSpan={7} className="py-3 text-slate-400">Loading...</td></tr>}
                {!loading && rows.length === 0 && <tr><td colSpan={7} className="py-3 text-slate-400">Nothing in this range.</td></tr>}
                {rows.map((r, i) => (
                  <tr key={`${r.at}-${i}`} className="border-b border-slate-100 last:border-0 align-top">
                    <td className="py-1.5 text-xs whitespace-nowrap">{fmt(r.at)}</td>
                    <td className="py-1.5 text-xs">{emailOf(r.user_id)}</td>
                    <td className="py-1.5"><span className="text-xs px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">{r.kind}</span></td>
                    <td className="py-1.5 font-mono text-xs">{r.sku_code || ""}</td>
                    <td className="py-1.5 font-mono text-xs">{r.location_code || ""}</td>
                    <td className="py-1.5 text-right">{r.quantity ?? ""}</td>
                    <td className="py-1.5 text-xs text-slate-600">{r.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Pager page={page} setPage={setPage} hasMore={hasMore} />
          </div>
        </div>
      )}

      {tab === "verify" && (
        <div>
          <div className={`${card} mb-4 flex items-center justify-between`}>
            <div className="text-xs text-slate-600 max-w-xl">
              <div className="font-semibold text-slate-900 text-sm mb-1">Require verification before dispatch: <span className={gateOn ? "text-emerald-700" : "text-slate-500"}>{gateOn ? "ON" : "OFF"}</span></div>
              When ON, an order can only be dispatched after Verify scan shows a match, or a supervisor approves an override. Orders with a mismatch are blocked.
            </div>
            {isAdmin && <button onClick={toggleGate} className={gateOn ? btnSecondary : btnPrimary}>{gateOn ? "Turn off" : "Turn on"}</button>}
          </div>
          <div className={card}>
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs text-slate-500">Every order verification. Mismatches stay flagged until someone marks them resolved.</p>
              <label className="flex items-center gap-2 text-xs text-slate-600 shrink-0"><input type="checkbox" checked={onlyMismatch} onChange={(e) => setOnlyMismatch(e.target.checked)} />Unresolved mismatches only</label>
            </div>
            <table className="w-full text-sm">
              <thead><tr className="text-left text-slate-500 border-b border-slate-200"><th className="py-1.5 font-medium">When</th><th className="py-1.5 font-medium">By</th><th className="py-1.5 font-medium">Order</th><th className="py-1.5 font-medium">Result</th><th className="py-1.5 font-medium text-right">Missing</th><th className="py-1.5 font-medium text-right">Extra / wrong</th><th /></tr></thead>
              <tbody>
                {verifs.length === 0 && <tr><td colSpan={7} className="py-3 text-slate-400">{onlyMismatch ? "No unresolved mismatches." : "No verifications yet."}</td></tr>}
                {verifs.map((v) => (
                  <React.Fragment key={v.id}>
                    <tr className="border-b border-slate-100 align-top">
                      <td className="py-1.5 text-xs whitespace-nowrap">{fmt(v.verified_at)}</td>
                      <td className="py-1.5 text-xs">{emailOf(v.verified_by)}</td>
                      <td className="py-1.5">{v.order_id ?? "-"} <span className="text-xs text-slate-400">{v.stage === "sent" ? "(after dispatch)" : ""}</span></td>
                      <td className="py-1.5 text-xs">
                        {v.result === "matched" && <span className="text-emerald-700 font-medium">Matched</span>}
                        {v.result === "mismatch" && (v.resolved ? <span className="text-slate-500">Mismatch - resolved{v.resolution ? `: ${v.resolution}` : ""}</span> : <span className="text-red-600 font-medium">Mismatch</span>)}
                        {v.result === "override" && <span className="text-amber-700 font-medium">Override: {v.override_reason}</span>}
                      </td>
                      <td className="py-1.5 text-right">{v.missing_units}</td>
                      <td className="py-1.5 text-right">{v.extra_units}</td>
                      <td className="py-1.5 text-right whitespace-nowrap">
                        <button onClick={() => setExpanded(expanded === v.id ? null : v.id)} className="text-xs text-slate-500 hover:underline mr-3">{expanded === v.id ? "Hide" : "Details"}</button>
                        {v.result === "mismatch" && !v.resolved && <button onClick={() => resolveVerif(v.id)} className="text-xs text-orange-700 hover:underline">Mark resolved</button>}
                      </td>
                    </tr>
                    {expanded === v.id && (
                      <tr className="bg-slate-50"><td colSpan={7} className="px-3 py-2 text-xs font-mono">
                        {(v.lines || []).filter((l) => l.expected !== l.scanned).map((l) => <div key={l.sku_code}>{l.sku_code}: ordered {l.expected}, scanned {l.scanned}</div>)}
                        {(v.extras || []).map((x) => <div key={x.sku_code} className="text-red-700">{x.sku_code}: not on order, scanned {x.scanned}</div>)}
                        {(v.lines || []).every((l) => l.expected === l.scanned) && (v.extras || []).length === 0 && <div className="text-emerald-700">All lines matched.</div>}
                      </td></tr>
                    )}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "verify" && subs.length > 0 && (
        <div className={`${card} mt-4`}>
          <div className="text-sm font-semibold text-slate-900 mb-2">Approved substitutions</div>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-slate-500 border-b border-slate-200"><th className="py-1.5 font-medium">When</th><th className="py-1.5 font-medium">Approved by</th><th className="py-1.5 font-medium">Order</th><th className="py-1.5 font-medium">Swap</th><th className="py-1.5 font-medium text-right">Qty</th><th className="py-1.5 font-medium">Reason</th></tr></thead>
            <tbody>{subs.map((x) => (
              <tr key={x.id} className="border-b border-slate-100 last:border-0">
                <td className="py-1.5 text-xs whitespace-nowrap">{fmt(x.created_at)}</td><td className="py-1.5 text-xs">{emailOf(x.approved_by)}</td><td className="py-1.5">{x.order_id}</td>
                <td className="py-1.5 font-mono text-xs">{x.missing_sku} &rarr; {x.sub_sku}</td><td className="py-1.5 text-right">{x.qty}</td><td className="py-1.5 text-xs text-slate-600">{x.reason || ""}</td>
              </tr>))}</tbody>
          </table>
        </div>
      )}

      {tab === "short" && (
        <div className={card}>
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs text-slate-500 max-w-xl">Pickers report these when a bin held fewer items than the pick list said. Until a supervisor counts the bin, pickers aren't sent back to it. Posting a bin count settles the report automatically.</p>
            <label className="flex items-center gap-2 text-xs text-slate-600 shrink-0"><input type="checkbox" checked={onlyOpen} onChange={(e) => setOnlyOpen(e.target.checked)} />Open only</label>
          </div>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-slate-500 border-b border-slate-200"><th className="py-1.5 font-medium">When</th><th className="py-1.5 font-medium">Reported by</th><th className="py-1.5 font-medium">SKU</th><th className="py-1.5 font-medium">Bin</th><th className="py-1.5 font-medium text-right">Expected</th><th className="py-1.5 font-medium text-right">Found</th><th className="py-1.5 font-medium">Status</th><th /></tr></thead>
            <tbody>
              {exceptions.length === 0 && <tr><td colSpan={8} className="py-3 text-slate-400">No short-pick reports.</td></tr>}
              {exceptions.map((x) => (
                <tr key={x.id} className="border-b border-slate-100 last:border-0 align-top">
                  <td className="py-1.5 text-xs whitespace-nowrap">{fmt(x.reported_at)}</td>
                  <td className="py-1.5 text-xs">{emailOf(x.reported_by)}</td>
                  <td className="py-1.5 font-mono text-xs">{x.sku_code}</td>
                  <td className="py-1.5 font-mono text-xs">{x.location_code}</td>
                  <td className="py-1.5 text-right">{x.expected_qty}</td>
                  <td className="py-1.5 text-right text-red-600">{x.found_qty}</td>
                  <td className="py-1.5 text-xs">{x.resolved ? <span className="text-emerald-700">{x.resolution || "resolved"}</span> : <span className="text-amber-700">open</span>}</td>
                  <td className="py-1.5 text-right whitespace-nowrap">
                    {!x.resolved && <><button onClick={() => goCount(x.location_code)} className="text-xs text-orange-700 hover:underline mr-3">Count this bin</button><button onClick={() => resolve(x.id)} className="text-xs text-slate-500 hover:underline">Mark resolved</button></>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "cancelled" && (
        <div className={card}>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-slate-500 border-b border-slate-200"><th className="py-1.5 font-medium">When</th><th className="py-1.5 font-medium">By</th><th className="py-1.5 font-medium">Order</th><th className="py-1.5 font-medium">Store</th><th className="py-1.5 font-medium">Lines</th><th className="py-1.5 font-medium">Reason</th></tr></thead>
            <tbody>
              {cancelled.length === 0 && <tr><td colSpan={6} className="py-3 text-slate-400">No cancelled orders.</td></tr>}
              {cancelled.map((c) => (
                <tr key={c.id} className="border-b border-slate-100 last:border-0 align-top">
                  <td className="py-1.5 text-xs whitespace-nowrap">{fmt(c.cancelled_at)}</td>
                  <td className="py-1.5 text-xs">{emailOf(c.cancelled_by)}</td>
                  <td className="py-1.5">{c.order_id ?? "-"}</td>
                  <td className="py-1.5 text-xs">{stores.find((s) => s.id === c.store_id)?.name || "-"}</td>
                  <td className="py-1.5 text-xs font-mono">{(c.lines || []).map((l) => `${l.sku_code} x${l.qty}`).join(", ")}</td>
                  <td className="py-1.5 text-xs text-slate-600">{c.reason || ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function ReorderLevel({ rest, rpc, skuCode }) {
  const [val, setVal] = useState("");
  const [msg, setMsg] = useState("");
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(false); setMsg("");
    rest(`skus?select=reorder_level&sku_code=eq.${encodeURIComponent(skuCode)}`)
      .then((r) => { setVal(r && r[0] && r[0].reorder_level != null ? String(r[0].reorder_level) : ""); setReady(true); })
      .catch(() => setReady(false));
  }, [rest, skuCode]);
  if (!ready) return null;
  const save = async () => {
    try { await rpc("set_reorder_levels", { p_rows: [{ sku_code: skuCode, reorder_level: val }] }); setMsg("Saved"); }
    catch (err) { setMsg(err.message); }
  };
  return (
    <div className="flex items-center gap-2 mt-2 text-xs text-slate-500">
      Reorder level
      <input className={`${inputCls} !w-20`} type="text" inputMode="numeric" value={val} onChange={(e) => { setVal(e.target.value.replace(/[^0-9]/g, "")); setMsg(""); }} placeholder="none" />
      <button onClick={save} className={`${btnSecondary} !py-1 !px-2`}>Save</button>
      <span>{msg}</span>
    </div>
  );
}

function LowStock({ rpc, isPrivileged }) {
  const [rows, setRows] = useState([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);
  const N = 50;
  const load = useCallback(async () => {
    try {
      const d = (await rpc("low_stock", { p_limit: N + 1, p_offset: page * N })) || [];
      setHasMore(d.length > N); setRows(d.slice(0, N));
    } catch (err) { setError(err.message.includes("does not exist") ? "Run schema_patch_11.sql in Supabase first." : err.message); }
  }, [rpc, page]);
  useEffect(() => { load(); }, [load]);

  const exportAll = async () => {
    try {
      const all = [];
      for (let o = 0; o < 100000; o += 1000) {
        const d = (await rpc("low_stock", { p_limit: 1000, p_offset: o })) || [];
        all.push(...d); if (d.length < 1000) break;
      }
      downloadCsv("low-stock.csv", [["sku_code", "description", "reorder_level", "on_hand", "committed", "short_for_orders"], ...all.map((r) => [r.sku_code, r.description, r.reorder_level, r.on_hand, r.committed, r.short_for_orders])]);
    } catch (err) { setError(err.message); }
  };

  const upload = async (e) => {
    const file = e.target.files && e.target.files[0]; e.target.value = "";
    if (!file) return;
    setBusy(true); setError(""); setSuccess("");
    try {
      const data = await readSheetRows(file);
      if (!data.length) throw new Error("The file has no rows.");
      const skuCol = findColumn(data[0], ["sku_code", "sku code", "sku", "barcode"]);
      const lvlCol = findColumn(data[0], ["reorder_level", "reorder level", "reorder", "min", "minimum"]);
      if (!skuCol || !lvlCol) throw new Error("Expected columns: sku_code and reorder_level (or min / reorder).");
      const out = data.map((r) => ({ sku_code: String(r[skuCol] ?? "").trim(), reorder_level: String(r[lvlCol] ?? "").trim() })).filter((r) => r.sku_code);
      let updated = 0; const unknown = [];
      for (const part of chunk(out, 2000)) {
        const r = await rpc("set_reorder_levels", { p_rows: part });
        updated += Number(r.updated || 0); if (r.unknown_sample) unknown.push(r.unknown_sample);
      }
      setSuccess(`Updated ${updated} SKU(s).${unknown.length ? ` Not in master list (sample): ${unknown[0]}` : ""}`);
      load();
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  return (
    <div>
      <Banner error={error} success={success} onClear={() => { setError(""); setSuccess(""); }} />
      <div className={`${card} mb-4`}>
        <p className="text-xs text-slate-500 mb-2">SKUs whose free stock is below their reorder level, or that open orders need more of than is on the shelf.</p>
        <div className="flex gap-2 items-center">
          <button onClick={exportAll} className={btnSecondary}>Export CSV</button>
          {isPrivileged && <label className={`${btnSecondary} cursor-pointer`}>{busy ? "Uploading..." : "Upload reorder levels"}<input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={upload} disabled={busy} /></label>}
        </div>
      </div>
      <div className={card}>
        <table className="w-full text-sm">
          <thead><tr className="text-left text-slate-500 border-b border-slate-200"><th className="py-1.5 font-medium">SKU</th><th className="py-1.5 font-medium">Description</th><th className="py-1.5 font-medium text-right">Reorder level</th><th className="py-1.5 font-medium text-right">On hand</th><th className="py-1.5 font-medium text-right">Committed</th><th className="py-1.5 font-medium text-right">Short for orders</th></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={6} className="py-3 text-slate-400">Nothing is low.</td></tr>}
            {rows.map((r) => (
              <tr key={r.sku_code} className="border-b border-slate-100 last:border-0">
                <td className="py-1.5 font-mono">{r.sku_code}</td><td className="py-1.5 text-xs text-slate-600">{r.description}</td>
                <td className="py-1.5 text-right">{r.reorder_level ?? "-"}</td><td className="py-1.5 text-right">{r.on_hand}</td><td className="py-1.5 text-right">{r.committed}</td>
                <td className={`py-1.5 text-right ${Number(r.short_for_orders) > 0 ? "text-red-600 font-medium" : ""}`}>{r.short_for_orders}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <Pager page={page} setPage={setPage} hasMore={hasMore} />
      </div>
    </div>
  );
}

function Reports({ rpc, isAdmin, isPrivileged }) {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Lagos" });
  const [tab, setTab] = useState("period");
  const [from, setFrom] = useState(today.slice(0, 8) + "01");
  const [to, setTo] = useState(today);
  const [skuFilter, setSkuFilter] = useState("");
  const [rows, setRows] = useState([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [checkRows, setCheckRows] = useState(null);
  const [checking, setChecking] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const REPORT_PAGE = 50;

  const loadReport = useCallback(async () => {
    if (!from || !to || from > to) { setError("Pick a valid date range (from must not be after to)."); return; }
    setLoading(true); setError("");
    try {
      const data = (await rpc("period_report", { p_from: from, p_to: to, p_sku: skuFilter.trim() || null, p_limit: REPORT_PAGE + 1, p_offset: page * REPORT_PAGE })) || [];
      setHasMore(data.length > REPORT_PAGE);
      setRows(data.slice(0, REPORT_PAGE));
    } catch (err) {
      setError(err.message.includes("does not exist") ? "Run schema_patch_9.sql in Supabase first." : err.message);
    } finally { setLoading(false); }
  }, [rpc, from, to, skuFilter, page]);

  useEffect(() => { if (tab === "period") loadReport(); }, [tab, loadReport]);
  useEffect(() => { setPage(0); }, [from, to, skuFilter]);

  const exportReport = async () => {
    setError("");
    try {
      const all = [];
      const PAGES = 20;
      let truncated = false;
      for (let p = 0; p < PAGES; p++) {
        const data = (await rpc("period_report", { p_from: from, p_to: to, p_sku: skuFilter.trim() || null, p_limit: 1000, p_offset: p * 1000 })) || [];
        all.push(...data);
        if (data.length < 1000) break;
        if (p === PAGES - 1) truncated = true;
      }
      if (all.length === 0) { setError("No activity in that range to export."); return; }
      downloadCsv(`stock-movement-${from}-to-${to}.csv`, all.map((r) => ({ sku_code: r.sku_code, opening: r.opening, received: r.received, returns: r.returned, dispatched: r.dispatched, adjusted: r.adjusted, closing: r.closing })));
      if (truncated) setSuccess("Exported the first 20,000 SKUs. Narrow the date range or filter by SKU for the rest.");
    } catch (err) { setError(err.message); }
  };

  const runCheck = async () => {
    setChecking(true); setError(""); setSuccess(""); setConfirmText("");
    try {
      setCheckRows((await rpc("ledger_check", { p_limit: 500 })) || []);
    } catch (err) {
      setError(err.message.includes("does not exist") ? "Run schema_patch_9.sql in Supabase first." : err.message);
    } finally { setChecking(false); }
  };

  const baseline = async () => {
    setChecking(true); setError("");
    try {
      const n = await rpc("ledger_baseline", {});
      setSuccess(`Baseline recorded for ${n} stock row(s). The ledger now adds up to your current stock.`);
      setConfirmText("");
      setCheckRows((await rpc("ledger_check", { p_limit: 500 })) || []);
    } catch (err) { setError(err.message); } finally { setChecking(false); }
  };

  const tabBtn = (id, label) => (
    <button onClick={() => setTab(id)} className={`px-3 py-1.5 text-sm rounded-md font-medium ${tab === id ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-200"}`}>{label}</button>
  );

  return (
    <div>
      <h2 className="text-base font-semibold text-slate-900 mb-4">Reports</h2>
      <div className="flex gap-1 mb-4 print:hidden">{tabBtn("period", "Stock movement")}{tabBtn("check", "Ledger check")}{tabBtn("low", "Low stock")}</div>
      <Banner error={error} success={success} onClear={() => { setError(""); setSuccess(""); }} />

      {tab === "period" && (
        <div>
          <div className={`${card} mb-4 print:hidden`}>
            <p className="text-xs text-slate-500 mb-3">Opening, received, returns, dispatched, adjustments and closing for every SKU with activity in the range, calculated from the transaction history.</p>
            <div className="grid grid-cols-3 gap-3">
              <Field label="From"><input type="date" className={inputCls} value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
              <Field label="To"><input type="date" className={inputCls} value={to} onChange={(e) => setTo(e.target.value)} /></Field>
              <Field label="SKU contains"><input className={inputCls} value={skuFilter} onChange={(e) => setSkuFilter(e.target.value)} placeholder="optional" /></Field>
            </div>
            <div className="flex gap-2 mt-3">
              <button onClick={exportReport} className={btnSecondary}>Download CSV</button>
              <button onClick={() => window.print()} className={btnSecondary}>Print</button>
            </div>
          </div>
          <div className={card}>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-slate-500 border-b border-slate-200">
                  <th className="py-1.5 font-medium">SKU</th>
                  <th className="py-1.5 font-medium text-right">Opening</th>
                  <th className="py-1.5 font-medium text-right">Received</th>
                  <th className="py-1.5 font-medium text-right">Returns</th>
                  <th className="py-1.5 font-medium text-right">Dispatched</th>
                  <th className="py-1.5 font-medium text-right">Adjusted</th>
                  <th className="py-1.5 font-medium text-right">Closing</th>
                </tr>
              </thead>
              <tbody>
                {loading && <tr><td colSpan={7} className="py-3 text-slate-400">Loading...</td></tr>}
                {!loading && rows.length === 0 && <tr><td colSpan={7} className="py-3 text-slate-400">No activity in this range.</td></tr>}
                {rows.map((r) => (
                  <tr key={r.sku_code} className="border-b border-slate-100 last:border-0">
                    <td className="py-1.5 font-mono">{r.sku_code}</td>
                    <td className="py-1.5 text-right">{r.opening}</td>
                    <td className="py-1.5 text-right text-emerald-700">{r.received}</td>
                    <td className="py-1.5 text-right text-emerald-700">{r.returned}</td>
                    <td className="py-1.5 text-right text-red-600">{r.dispatched}</td>
                    <td className="py-1.5 text-right">{r.adjusted}</td>
                    <td className="py-1.5 text-right font-medium">{r.closing}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Pager page={page} setPage={setPage} hasMore={hasMore} />
          </div>
        </div>
      )}

      {tab === "low" && <LowStock rpc={rpc} isPrivileged={isPrivileged} />}

      {tab === "check" && (
        <div className={`${card} max-w-3xl`}>
          <p className="text-xs text-slate-500 mb-3">
            Compares what the transaction history adds up to against the stock actually recorded, for every SKU and location.
            A row here means stock changed without a record - for example stock loaded before the history was complete.
          </p>
          <button onClick={runCheck} disabled={checking} className={`${btnPrimary} mb-4`}>{checking ? "Checking..." : "Run check"}</button>
          {checkRows && checkRows.length === 0 && <div className="text-sm text-emerald-700">Everything adds up. No mismatches.</div>}
          {checkRows && checkRows.length > 0 && (
            <>
              <div className="text-sm text-amber-700 mb-2">{checkRows.length >= 500 ? "500+" : checkRows.length} mismatch(es){checkRows.length >= 500 ? " (showing the first 500)" : ""}.</div>
              <table className="w-full text-sm mb-4">
                <thead><tr className="text-left text-slate-500 border-b border-slate-200"><th className="py-1 font-medium">SKU</th><th className="py-1 font-medium">Location</th><th className="py-1 font-medium text-right">History says</th><th className="py-1 font-medium text-right">Stock shows</th><th className="py-1 font-medium text-right">Difference</th></tr></thead>
                <tbody>
                  {checkRows.slice(0, 100).map((r) => (
                    <tr key={`${r.sku_code}|${r.location_code}`} className="border-b border-slate-100 last:border-0">
                      <td className="py-1 font-mono">{r.sku_code}</td><td className="py-1 font-mono text-xs">{r.location_code}</td>
                      <td className="py-1 text-right">{r.ledger_qty}</td><td className="py-1 text-right">{r.stock_qty}</td>
                      <td className={`py-1 text-right font-medium ${r.diff < 0 ? "text-red-600" : "text-amber-700"}`}>{r.diff}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {checkRows.length > 100 && <div className="text-xs text-slate-500 mb-3">Showing the first 100 of the list.</div>}
              {isAdmin ? (
                <div className="border border-slate-200 rounded-md p-3">
                  <div className="text-sm font-medium text-slate-900 mb-1">Accept current stock as the starting point</div>
                  <p className="text-xs text-slate-500 mb-2">Writes one "ledger baseline" adjustment for every mismatch (including any beyond the list above) so the history matches stock from now on. Review the list first - this hides the differences rather than explaining them.</p>
                  <input className={`${inputCls} mb-2`} value={confirmText} onChange={(e) => setConfirmText(e.target.value)} placeholder="Type BASELINE to confirm" />
                  <button onClick={baseline} disabled={checking || confirmText.trim() !== "BASELINE"} className={btnPrimary}>Record baseline</button>
                </div>
              ) : <div className="text-xs text-slate-500">Only an admin can record a baseline.</div>}
            </>
          )}
        </div>
      )}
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
        <p className="text-xs text-slate-500 mb-3">Everyone who has ever logged in appears here automatically as "picker" — promote trusted staff to supervisor or admin as needed. An "order manager" is a picker who can also close unavailable order lines and cancel orders. Only admin/supervisor can adjust stock, delete SKUs, or bulk-import the master SKU list.</p>
        <table className="w-full text-sm">
          <thead><tr className="text-left text-slate-500 border-b border-slate-200"><th className="py-1.5 font-medium">Email</th><th className="py-1.5 font-medium text-right">Role</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-slate-100 last:border-0">
                <td className="py-1.5">{r.email}</td>
                <td className="py-1.5 text-right">
                  <select className="border border-slate-300 rounded-md px-2 py-1 text-sm" value={r.role} onChange={(e) => changeRole(r.id, e.target.value)}>
                    <option value="picker">Picker</option>
                    <option value="order_manager">Order manager</option>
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
          <button className="px-3 py-2 rounded-md bg-sky-600 text-white text-sm" onClick={() => this.setState({ error: null })}>Try again</button>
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
  const [page, setPage] = useState("home");
  const [countPreset, setCountPreset] = useState("");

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
  const canManageOrders = isPrivileged || role === "order_manager";
  const isAdmin = role === "admin";

  const nav = [
    { id: "home", label: "Home", icon: HomeIcon },
    { id: "overview", label: "Stock overview", icon: LayoutDashboard },
    { id: "dashboard", label: "SKU lookup / add", icon: Search },
    { id: "replenishment", label: "Replenishment", icon: ClipboardList },
    { id: "inbound", label: "Inbound", icon: ArrowDownToLine },
    { id: "ledger", label: "Ledger", icon: ListTree },
    { id: "summary", label: "Summary", icon: ClipboardCheck },
    { id: "move", label: "Move stock", icon: ArrowLeftRight },
    { id: "reports", label: "Reports", icon: BarChart3 },
    ...(isPrivileged ? [{ id: "count", label: "Stock take", icon: ListChecks }] : []),
    ...(isPrivileged ? [{ id: "audit", label: "Audit", icon: History }] : []),
    ...(isPrivileged ? [{ id: "bulk", label: "Bulk upload", icon: UploadCloud }] : []),
    ...(isPrivileged ? [{ id: "locations", label: "Locations", icon: MapPin }] : []),
    ...(isAdmin ? [{ id: "team", label: "Team", icon: ScanLine }] : []),
  ];

  return (
    <div className="min-h-screen bg-slate-100 flex">
      <div className="w-56 bg-slate-900 flex flex-col shrink-0 print:hidden">
        <div className="flex items-center gap-2 px-4 py-5 border-b border-slate-800">
          <div className="w-8 h-8 rounded-lg bg-orange-500 flex items-center justify-center"><Package className="w-5 h-5 text-white" /></div>
          <span className="font-bold text-white tracking-wide">Tallybin</span>
        </div>
        <nav className="flex-1 p-2 space-y-0.5 overflow-auto">
          {nav.map((n) => (
            <button key={n.id} onClick={() => setPage(n.id)} className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${page === n.id ? "bg-orange-500 text-white" : "text-slate-300 hover:bg-slate-800 hover:text-white"}`}>
              <n.icon className="w-4 h-4" /> {n.label}
            </button>
          ))}
        </nav>
        <div className="p-3 border-t border-slate-800">
          <div className="text-xs text-slate-300 truncate">{session.user?.email}</div>
          <div className="text-xs text-orange-400 capitalize mb-2">{role ? role.replace("_", " ") : "..."}</div>
          <button onClick={() => setSession(null)} className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-slate-300 hover:bg-slate-800">
            <LogOut className="w-4 h-4" /> Sign out
          </button>
        </div>
      </div>
      <div className="flex-1 p-6 overflow-auto">
        <ErrorBoundary key={page}>
        {page === "home" && <Home rest={rest} rpc={rpc} setPage={setPage} isPrivileged={isPrivileged} />}
        {page === "move" && <MoveStock rest={rest} rpc={rpc} />}
        {page === "count" && isPrivileged && <StockTake rest={rest} rpc={rpc} preset={countPreset} clearPreset={() => setCountPreset("")} />}
        {page === "audit" && isPrivileged && <Audit isAdmin={isAdmin} rest={rest} rpc={rpc} goCount={(b) => { setCountPreset(b); setPage("count"); }} />}
        {page === "overview" && <StockOverview rest={rest} />}
        {page === "dashboard" && <Dashboard rest={rest} rpc={rpc} isPrivileged={isPrivileged} />}
        {page === "replenishment" && <Replenishment rest={rest} rpc={rpc} isPrivileged={isPrivileged} canManageOrders={canManageOrders} />}
        {page === "inbound" && <Inbound rest={rest} rpc={rpc} isPrivileged={isPrivileged} />}
        {page === "ledger" && <Ledger rest={rest} />}
        {page === "summary" && <Summary rest={rest} rpc={rpc} />}
        {page === "reports" && <Reports rpc={rpc} isAdmin={isAdmin} isPrivileged={isPrivileged} />}
        {page === "bulk" && isPrivileged && <BulkUpload rpc={rpc} isAdmin={isAdmin} />}
        {page === "locations" && isPrivileged && <ManageLocations rest={rest} rpc={rpc} />}
        {page === "team" && isAdmin && <TeamAdmin rest={rest} />}
        </ErrorBoundary>
      </div>
    </div>
  );
}
