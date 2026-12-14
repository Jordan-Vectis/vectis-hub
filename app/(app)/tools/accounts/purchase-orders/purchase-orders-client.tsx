"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import {
  PO_STATUS_LABEL, OPEN_PO_STATUSES, VAT_RATES, VAT_RATE_LABEL, prRef, poRef, sumLines, money, parsePence, limitLabel,
  actionsFor, limitCovers, type PoStatus, type PoAction, type PoActor,
} from "@/lib/purchase-orders-shared"

const box   = "rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900"
const input = "w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 px-3 py-2.5 text-sm text-gray-900 dark:text-white placeholder:text-gray-400 dark:placeholder:text-gray-500 focus:outline-none focus:border-teal-500 dark:[color-scheme:dark]"
const btn   = "min-h-11 px-3.5 py-2 text-sm rounded-lg border border-gray-300 dark:border-gray-700 text-gray-800 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
const btnGo = "min-h-11 px-4 py-2 text-sm font-semibold rounded-lg bg-teal-600 hover:bg-teal-500 text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
const btnBad = "min-h-11 px-3.5 py-2 text-sm rounded-lg border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors disabled:opacity-40"
const label = "block text-[11px] uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1"
const muted = "text-gray-500 dark:text-gray-400"
const heading = "text-xs tracking-widest font-semibold text-gray-500 dark:text-gray-400 uppercase"

type Item = {
  id: string; ref: number; poNumber: number | null; status: PoStatus; title: string; department: string; supplierName: string
  neededBy: string | null; netPence: number; vatPence: number; totalPence: number
  requestedById: string | null; requestedByName: string; submittedAt: string | null
  decidedByName: string | null; decidedAt: string | null; orderedAt: string | null; receivedAt: string | null
  createdAt: string; updatedAt: string; closedAt: string | null; fileKeys: string[]; _count: { lines: number }
}
type Line = { description: string; qty: number; unitPence: number; vatRate: number; netPence: number; vatPence: number }
type Ev = { id: string; kind: string; text: string; byName: string; at: string }
type Full = Item & {
  reason: string; nominalCode: string; deliverTo: string
  supplierContact: string; supplierEmail: string; supplierPhone: string; supplierAddress: string; quoteRef: string
  pricesIncVat: boolean; decisionNote: string | null; approvedTotalPence: number | null
  orderedByName: string | null; orderRef: string; receivedByName: string | null
  lines: Line[]; events: Ev[]
}
type Me = PoActor & { name: string }
type Approver = { userId: string; name: string; limitPence: number | null; hasApp: boolean }

const fileUrl = (key: string) => `/api/purchase-orders/file?key=${encodeURIComponent(key)}`
const iso = (d: string | null) => (d ? d.slice(0, 10) : "")
const todayIso = () => new Date().toLocaleDateString("en-CA")
const dayLabel = (d: string | null) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "")
const when = (d: string) => {
  const x = new Date(d)
  const t = x.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })
  return x.toDateString() === new Date().toDateString() ? `${t} today` : `${t}, ${x.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`
}
const refs = (r: { ref: number; poNumber: number | null }) => [prRef(r.ref), poRef(r.poNumber)].filter(Boolean).join(" · ")

async function api(url: string, body: any, method = "POST") {
  const r = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.error ?? "Something went wrong. Please try again.")
  return j
}

// Each colour carries its words, so no separate key is needed.
const STATUS_TONE: Record<PoStatus, string> = {
  DRAFT:     "bg-gray-200 text-gray-700 dark:bg-gray-800 dark:text-gray-300",
  PENDING:   "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
  APPROVED:  "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300",
  ORDERED:   "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300",
  RECEIVED:  "bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300",
  REJECTED:  "bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300",
  CANCELLED: "bg-gray-200 text-gray-500 dark:bg-gray-800 dark:text-gray-400 line-through",
}
function StatusPill({ status }: { status: PoStatus }) {
  return <span className={`text-xs px-2 py-0.5 rounded whitespace-nowrap ${STATUS_TONE[status] ?? STATUS_TONE.DRAFT}`}>{PO_STATUS_LABEL[status] ?? status}</span>
}

const sentBack = (r: Item) => r.status === "DRAFT" && !!r.decidedAt

const FILTERS = [
  { key: "waiting",  label: "Waiting for my approval" },
  { key: "mine",     label: "My requests" },
  { key: "open",     label: "Open" },
  { key: "pending",  label: "Waiting for approval" },
  { key: "approved", label: "Approved, not ordered" },
  { key: "ordered",  label: "Ordered" },
  { key: "received", label: "Received" },
  { key: "closed",   label: "Rejected or cancelled" },
  { key: "all",      label: "All" },
] as const
type FilterKey = typeof FILTERS[number]["key"]

export default function PurchaseOrdersClient({ initialId, initialFilter }: { initialId: string; initialFilter?: string }) {
  const [requests, setRequests] = useState<Item[]>([])
  const [approvers, setApprovers] = useState<Approver[]>([])
  const [departments, setDepartments] = useState<string[]>([])
  const [suppliers, setSuppliers] = useState<string[]>([])
  const [me, setMe] = useState<Me>({ userId: "", name: "", isAdmin: false, isApprover: false, limitPence: null })
  const [loading, setLoading] = useState(true)
  const [needsMigration, setNeedsMigration] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [filter, setFilter] = useState<FilterKey | null>(FILTERS.some(f => f.key === initialFilter) ? (initialFilter as FilterKey) : null)
  const [q, setQ] = useState("")
  const [openId, setOpenId] = useState(initialId)
  const [creating, setCreating] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [showApprovers, setShowApprovers] = useState(false)

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/purchase-orders")
      const j = await r.json()
      if (!r.ok) throw new Error(j.error ?? "Couldn't load the purchase orders")
      setNeedsMigration(!!j.needsMigration)
      setRequests(j.requests ?? []); setApprovers(j.approvers ?? [])
      setDepartments(j.departments ?? []); setSuppliers(j.suppliers ?? [])
      if (j.me) setMe(j.me)
    } catch (e: any) { setError(e.message) }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { void load() }, [load])

  useEffect(() => {
    const url = new URL(window.location.href)
    if (openId) url.searchParams.set("id", openId); else url.searchParams.delete("id")
    window.history.replaceState(null, "", url.toString())
  }, [openId])

  const leaveOk = () => !dirty || confirm("You have changes on this request that aren't saved. Leave them?")
  function open(id: string) {
    if (id === openId || !leaveOk()) return
    setDirty(false); setCreating(false); setOpenId(id)
  }

  const counts = useMemo(() => ({
    waiting:  requests.filter(r => actionsFor(r, me).has("approve")).length,
    pending:  requests.filter(r => r.status === "PENDING").length,
    approved: requests.filter(r => r.status === "APPROVED").length,
    ordered:  requests.filter(r => r.status === "ORDERED").length,
    sentBack: requests.filter(r => sentBack(r) && r.requestedById === me.userId).length,
    drafts:   requests.filter(r => r.status === "DRAFT" && r.requestedById === me.userId).length,
  }), [requests, me])

  // Approvers land on what's waiting for them; everyone else on what's open.
  const active: FilterKey = filter ?? (counts.waiting ? "waiting" : "open")
  const filters = FILTERS.filter(f => f.key !== "waiting" || me.isApprover)

  const shown = useMemo(() => {
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
    return requests.filter(r => {
      if (active === "waiting" && !actionsFor(r, me).has("approve")) return false
      if (active === "mine" && r.requestedById !== me.userId) return false
      if (active === "open" && !OPEN_PO_STATUSES.includes(r.status)) return false
      if (active === "open" && r.status === "DRAFT" && r.requestedById !== me.userId && !sentBack(r)) return false
      if (active === "pending" && r.status !== "PENDING") return false
      if (active === "approved" && r.status !== "APPROVED") return false
      if (active === "ordered" && r.status !== "ORDERED") return false
      if (active === "received" && r.status !== "RECEIVED") return false
      if (active === "closed" && r.status !== "REJECTED" && r.status !== "CANCELLED") return false
      if (!words.length) return true
      const hay = [prRef(r.ref), poRef(r.poNumber), r.title, r.supplierName, r.department, r.requestedByName, r.decidedByName ?? ""].join(" ").toLowerCase()
      return words.every(w => hay.includes(w))
    })
  }, [requests, active, q, me])

  const usableApprovers = approvers.filter(a => a.hasApp)
  const selected = requests.find(r => r.id === openId) ?? null
  const split = !!(openId || creating)

  return (
    <div className="space-y-4 pb-16">
      {needsMigration && (
        <div className="rounded-lg border border-amber-500 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 px-4 py-3 text-sm">
          A database update is waiting. The purchase order tables aren&apos;t there yet: an admin presses <strong>Run Migrations</strong> on the Admin page, then reload.
        </div>
      )}
      {!loading && !needsMigration && usableApprovers.length === 0 && (
        <div className="rounded-lg border border-amber-500 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 px-4 py-3 text-sm flex flex-wrap items-center gap-3">
          <span className="flex-1 min-w-48">Nobody can approve requests yet. {me.isAdmin ? "Add the approvers and their limits under ⚙ Approvers." : "An admin needs to add the approvers."} Requests can still be made and sent, and will wait.</span>
          {me.isAdmin && <button className={btn} onClick={() => setShowApprovers(true)}>⚙ Approvers</button>}
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-red-400 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 px-4 py-3 text-sm flex items-start gap-3">
          <span className="flex-1">{error}</span>
          <button className="text-xs underline" onClick={() => setError(null)}>dismiss</button>
        </div>
      )}
      {notice && (
        <div className="rounded-lg border border-teal-500 bg-teal-50 dark:bg-teal-950/30 text-teal-800 dark:text-teal-200 px-4 py-3 text-sm flex items-start gap-3">
          <span className="flex-1">{notice}</span>
          <button className="text-xs underline" onClick={() => setNotice(null)}>dismiss</button>
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        {me.isApprover && <Stat n={counts.waiting} label="Waiting for your approval" tone={counts.waiting ? "text-amber-600 dark:text-amber-400" : ""} onClick={() => setFilter("waiting")} />}
        <Stat n={counts.pending} label="Waiting for approval" onClick={() => setFilter("pending")} />
        <Stat n={counts.approved} label="Approved, not ordered yet" tone={counts.approved ? "text-green-700 dark:text-green-400" : ""} onClick={() => setFilter("approved")} />
        <Stat n={counts.ordered} label="Ordered, not received yet" onClick={() => setFilter("ordered")} />
        <Stat n={counts.drafts} label="Your drafts" onClick={() => setFilter("mine")} />
        <Stat n={counts.sentBack} label="Sent back to you for changes" tone={counts.sentBack ? "text-red-600 dark:text-red-400" : ""} onClick={() => setFilter("mine")} />
      </div>

      {showApprovers && <ApproversPanel me={me} onClose={() => setShowApprovers(false)} onChanged={load} onError={setError} />}

      <div className={split ? "grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-start" : ""}>
        <div className={`space-y-3 ${split ? "hidden xl:block xl:sticky xl:top-4 xl:max-h-[calc(100vh-6rem)] xl:overflow-y-auto xl:pr-1" : ""}`}>
          <div className="flex flex-wrap items-center gap-2">
            {filters.map(f => (
              <button key={f.key} onClick={() => setFilter(f.key)}
                className={`min-h-11 px-3 text-sm rounded-lg border transition-colors ${active === f.key
                  ? "border-teal-500 bg-teal-50 text-teal-800 dark:bg-teal-900/30 dark:text-teal-300"
                  : "border-gray-300 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"}`}>
                {f.label}{f.key === "waiting" ? ` (${counts.waiting})` : ""}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <input value={q} onChange={e => setQ(e.target.value)} className={`${input} flex-1 min-w-48`} placeholder="Search PR or PO number, what it's for, supplier, who asked…" />
            <button className={btn} onClick={() => setShowApprovers(s => !s)}>⚙ Approvers</button>
            <button className={btnGo} onClick={() => { if (!leaveOk()) return; setDirty(false); setOpenId(""); setCreating(true) }}>+ New request</button>
          </div>

          {loading ? <p className={`text-sm ${muted}`}>Loading…</p>
            : shown.length === 0 ? (
              <p className={`text-sm ${muted} ${box} px-4 py-6 text-center`}>
                {requests.length === 0 ? "No purchase requests yet. Press + New request to make the first." : `Nothing under “${FILTERS.find(f => f.key === active)?.label}”${q ? " matching that search" : ""}.`}
              </p>
            ) : (
              <div className="space-y-2">
                <p className={`text-xs ${muted}`}>{shown.length} request{shown.length === 1 ? "" : "s"}, {money(shown.reduce((s, r) => s + r.totalPence, 0))} in all</p>
                {shown.map(r => <Row key={r.id} r={r} me={me} active={r.id === openId} onOpen={() => open(r.id)} />)}
              </div>
            )}
        </div>

        {split && (
          <div className="min-w-0">
            <button className={`${btn} mb-3 xl:hidden`} onClick={() => { if (!leaveOk()) return; setDirty(false); setOpenId(""); setCreating(false) }}>← All requests</button>
            {creating ? (
              <NewRequest departments={departments} suppliers={suppliers} onCancel={() => { setCreating(false); setDirty(false) }} onError={setError} onDirty={setDirty}
                onCreated={(id, warning) => { setCreating(false); setDirty(false); setOpenId(id); if (warning) setNotice(warning); void load() }} />
            ) : openId && (
              <Detail key={openId} id={openId} summary={selected} me={me} departments={departments} suppliers={suppliers}
                onListChanged={load} onError={setError} onNotice={setNotice} onDirty={setDirty} onOpen={id => { setDirty(false); setOpenId(id) }}
                onClose={() => { if (!leaveOk()) return; setDirty(false); setOpenId("") }}
                onDeleted={() => { setDirty(false); setOpenId(""); void load() }} />
            )}
          </div>
        )}
      </div>
    </div>
  )
}

function Stat({ n, label: l, tone, onClick }: { n: number; label: string; tone?: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className={`${box} px-3 py-2.5 text-left hover:border-teal-500 transition-colors`}>
      <span className={`block text-2xl font-bold ${tone || "text-gray-900 dark:text-white"}`}>{n}</span>
      <span className={`block text-xs ${muted}`}>{l}</span>
    </button>
  )
}

function Row({ r, me, active, onOpen }: { r: Item; me: Me; active: boolean; onOpen: () => void }) {
  const can = actionsFor(r, me)
  const overLimit = r.status === "PENDING" && me.isApprover && r.requestedById !== me.userId && !limitCovers(me.limitPence, r.totalPence)

  return (
    <button onClick={onOpen} className={`w-full text-left ${box} px-4 py-3 transition-colors hover:border-teal-500 ${active ? "border-teal-500 ring-1 ring-teal-500" : ""}`}>
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-mono text-xs text-gray-500 dark:text-gray-400">{refs(r)}</span>
        <StatusPill status={r.status} />
        {sentBack(r) && <span className="text-xs px-2 py-0.5 rounded bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300">Sent back for changes</span>}
        {can.has("approve") && <span className="text-xs px-2 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 font-semibold">Waiting for you</span>}
        <span className="ml-auto font-semibold text-gray-900 dark:text-white">{money(r.totalPence)}</span>
      </span>
      <span className="mt-1 block font-semibold text-gray-900 dark:text-white">{r.title || <span className={muted}>Nothing said about what it&apos;s for yet</span>}</span>
      <span className={`mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs ${muted}`}>
        <span>🏪 {r.supplierName || "no supplier"}</span>
        <span>🙋 {r.requestedById === me.userId ? "You" : r.requestedByName || "—"}</span>
        {r.department && <span>🏷 {r.department}</span>}
        {r.neededBy && <span>📅 needed by {dayLabel(r.neededBy)}</span>}
        {r.fileKeys.length > 0 && <span>📎 {r.fileKeys.length}</span>}
        {r.decidedByName && r.status !== "DRAFT" && r.status !== "PENDING" && <span>{r.status === "REJECTED" ? "✗" : "✓"} {r.decidedByName}</span>}
      </span>
      {overLimit && <span className="mt-1 block text-xs text-amber-600 dark:text-amber-400">Over your approval limit — it needs an approver with a higher limit</span>}
    </button>
  )
}

type Form = {
  title: string; reason: string; department: string; nominalCode: string; neededBy: string; deliverTo: string
  supplierName: string; supplierContact: string; supplierEmail: string; supplierPhone: string; supplierAddress: string; quoteRef: string
  pricesIncVat: boolean
  lines: { description: string; qty: string; price: string; vatRate: number }[]
}
const blankLine = () => ({ description: "", qty: "1", price: "", vatRate: 20 })
const emptyForm = (): Form => ({
  title: "", reason: "", department: "", nominalCode: "", neededBy: "", deliverTo: "",
  supplierName: "", supplierContact: "", supplierEmail: "", supplierPhone: "", supplierAddress: "", quoteRef: "",
  pricesIncVat: false, lines: [blankLine()],
})
const toForm = (r: Full): Form => ({
  title: r.title, reason: r.reason, department: r.department, nominalCode: r.nominalCode, neededBy: iso(r.neededBy), deliverTo: r.deliverTo,
  supplierName: r.supplierName, supplierContact: r.supplierContact, supplierEmail: r.supplierEmail,
  supplierPhone: r.supplierPhone, supplierAddress: r.supplierAddress, quoteRef: r.quoteRef,
  pricesIncVat: r.pricesIncVat,
  lines: r.lines.length
    ? r.lines.map(l => ({ description: l.description, qty: String(l.qty), price: (l.unitPence / 100).toFixed(2), vatRate: l.vatRate }))
    : [blankLine()],
})
const linesOf = (f: Form) => f.lines
  .map(l => ({ description: l.description.trim(), qty: Number(l.qty) || 0, unitPence: parsePence(l.price) ?? 0, vatRate: l.vatRate }))
  .filter(l => l.description || l.unitPence)
const payloadOf = (f: Form) => ({ ...f, lines: linesOf(f) })

function NewRequest({ departments, suppliers, onCancel, onCreated, onError, onDirty }: {
  departments: string[]; suppliers: string[]; onCancel: () => void; onCreated: (id: string, warning?: string) => void
  onError: (m: string) => void; onDirty: (d: boolean) => void
}) {
  const [f, setF] = useState<Form>(emptyForm)
  const [busy, setBusy] = useState(false)
  useEffect(() => { onDirty(JSON.stringify(f) !== JSON.stringify(emptyForm())) }, [f, onDirty])

  async function save(submit: boolean) {
    setBusy(true)
    try {
      const j = await api("/api/purchase-orders", { ...payloadOf(f), submit })
      onCreated(j.id, j.warning)
    } catch (e: any) { onError(e.message) }
    finally { setBusy(false) }
  }

  return (
    <div className={`${box} p-4 space-y-4`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-white">New purchase request</h2>
        <button className={btn} onClick={onCancel}>Cancel</button>
      </div>
      <p className={`text-sm ${muted}`}>
        Save it as a draft to finish later, or send it for approval now. It needs what it&apos;s for, the supplier and at least one priced line before it can go.
      </p>
      <RequestForm f={f} setF={setF} departments={departments} suppliers={suppliers} />
      <div className="flex flex-wrap justify-end gap-2">
        <button className={btn} onClick={() => save(false)} disabled={busy}>{busy ? "Saving…" : "Save as draft"}</button>
        <button className={btnGo} onClick={() => save(true)} disabled={busy}>{busy ? "Saving…" : "Send for approval"}</button>
      </div>
    </div>
  )
}

function RequestForm({ f, setF, departments, suppliers }: { f: Form; setF: (fn: (f: Form) => Form) => void; departments: string[]; suppliers: string[] }) {
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF(x => ({ ...x, [k]: v }))
  const setLine = (i: number, patch: Partial<Form["lines"][number]>) => setF(x => ({ ...x, lines: x.lines.map((l, j) => (j === i ? { ...l, ...patch } : l)) }))
  const sums = sumLines(f.lines.map(l => ({ description: l.description, qty: Number(l.qty) || 0, unitPence: parsePence(l.price) ?? 0, vatRate: l.vatRate })), f.pricesIncVat)

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,3fr)_minmax(0,1fr)_minmax(0,1fr)] gap-2">
        <F label="What it's for" v={f.title} on={v => set("title", v)} placeholder="e.g. Two new label printers for Goods In" />
        <F label="Department" v={f.department} on={v => set("department", v)} list="po-departments" placeholder="e.g. Warehouse" />
        <F label="Needed by" v={f.neededBy} on={v => set("neededBy", v)} type="date" />
      </div>
      <datalist id="po-departments">{departments.map(d => <option key={d} value={d} />)}</datalist>
      <T label="Why it's needed" v={f.reason} on={v => set("reason", v)} rows={2} placeholder="What it's for and why now, so the approver can decide without asking" />

      <div>
        <p className={`${heading} mb-2`}>Supplier</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          <F label="Supplier" v={f.supplierName} on={v => set("supplierName", v)} list="po-suppliers" />
          <F label="Contact" v={f.supplierContact} on={v => set("supplierContact", v)} />
          <F label="Email" v={f.supplierEmail} on={v => set("supplierEmail", v)} type="email" />
          <F label="Phone" v={f.supplierPhone} on={v => set("supplierPhone", v)} type="tel" />
        </div>
        <datalist id="po-suppliers">{suppliers.map(s => <option key={s} value={s} />)}</datalist>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2">
          <T label="Supplier address" v={f.supplierAddress} on={v => set("supplierAddress", v)} rows={2} />
          <T label="Quote number or link" v={f.quoteRef} on={v => set("quoteRef", v)} rows={2} placeholder="Their quote reference, or the web page for the item" />
        </div>
      </div>

      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <p className={heading}>What&apos;s being bought</p>
          <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300 min-h-11 cursor-pointer">
            <input type="checkbox" className="w-5 h-5 accent-teal-600" checked={f.pricesIncVat} onChange={e => set("pricesIncVat", e.target.checked)} />
            The prices I&apos;m typing include VAT
          </label>
        </div>
        <div className="space-y-2">
          <div className={`hidden md:grid md:grid-cols-[minmax(0,1fr)_5rem_8rem_7rem_7rem_2.75rem] gap-2 text-[11px] uppercase tracking-wider ${muted}`}>
            <span>Description</span><span>Qty</span><span>Price each {f.pricesIncVat ? "inc VAT" : "before VAT"}</span><span>VAT</span><span className="text-right">Line total</span><span />
          </div>
          {f.lines.map((l, i) => {
            const s = sums.lines[i]
            return (
              <div key={i} className="grid grid-cols-2 md:grid-cols-[minmax(0,1fr)_5rem_8rem_7rem_7rem_2.75rem] gap-2 items-center rounded-lg md:rounded-none border md:border-0 border-gray-200 dark:border-gray-800 p-2 md:p-0">
                <input className={`${input} col-span-2 md:col-span-1`} value={l.description} onChange={e => setLine(i, { description: e.target.value })} placeholder="What it is" aria-label="Description" />
                <input className={input} value={l.qty} onChange={e => setLine(i, { qty: e.target.value })} inputMode="decimal" aria-label="Quantity" />
                <input className={input} value={l.price} onChange={e => setLine(i, { price: e.target.value })} inputMode="decimal" placeholder="£0.00" aria-label="Price each" />
                <select className={input} value={l.vatRate} onChange={e => setLine(i, { vatRate: Number(e.target.value) })} aria-label="VAT rate">
                  {VAT_RATES.map(v => <option key={v} value={v}>{VAT_RATE_LABEL[v]}</option>)}
                </select>
                <span className="text-sm text-right text-gray-900 dark:text-white">{s ? money(s.netPence + s.vatPence) : ""}</span>
                <button className={`${btn} px-0`} title="Take this line off" aria-label="Take this line off"
                  onClick={() => setF(x => ({ ...x, lines: x.lines.length > 1 ? x.lines.filter((_, j) => j !== i) : [blankLine()] }))}>✕</button>
              </div>
            )
          })}
          <button className={btn} onClick={() => setF(x => ({ ...x, lines: [...x.lines, blankLine()] }))}>+ Add a line</button>
        </div>
        <Totals net={sums.netPence} vat={sums.vatPence} total={sums.totalPence} />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,3fr)_minmax(0,1fr)] gap-2">
        <T label="Deliver to" v={f.deliverTo} on={v => set("deliverTo", v)} rows={2} placeholder="Leave empty for Vectis, Fleck Way" />
        <F label="Nominal code (for accounts)" v={f.nominalCode} on={v => set("nominalCode", v)} placeholder="Optional" />
      </div>
    </div>
  )
}

function Totals({ net, vat, total }: { net: number; vat: number; total: number }) {
  return (
    <dl className="mt-3 ml-auto w-full max-w-xs text-sm space-y-1">
      <div className="flex justify-between"><dt className={muted}>Before VAT</dt><dd className="text-gray-900 dark:text-white">{money(net)}</dd></div>
      <div className="flex justify-between"><dt className={muted}>VAT</dt><dd className="text-gray-900 dark:text-white">{money(vat)}</dd></div>
      <div className="flex justify-between border-t border-gray-200 dark:border-gray-800 pt-1 font-semibold"><dt className="text-gray-900 dark:text-white">Total</dt><dd className="text-gray-900 dark:text-white">{money(total)}</dd></div>
    </dl>
  )
}

function F({ label: l, v, on, type = "text", placeholder, list }: { label: string; v: string; on: (v: string) => void; type?: string; placeholder?: string; list?: string }) {
  return (
    <label className="block min-w-0">
      <span className={label}>{l}</span>
      <input className={input} type={type} value={v} onChange={e => on(e.target.value)} placeholder={placeholder} list={list} />
    </label>
  )
}

function T({ label: l, v, on, rows = 3, placeholder }: { label: string; v: string; on: (v: string) => void; rows?: number; placeholder?: string }) {
  return (
    <label className="block min-w-0">
      <span className={label}>{l}</span>
      <textarea className={input} rows={rows} value={v} onChange={e => on(e.target.value)} placeholder={placeholder} />
    </label>
  )
}

/** A decision or step that asks for a few words first, shown in place rather than in a pop-up. */
type Asking = { action: PoAction; title: string; prompt: string; required: boolean; go: string; tone: "go" | "bad"; withOrderRef?: boolean; withDate?: boolean }

const ASK: Partial<Record<PoAction, Omit<Asking, "action">>> = {
  approve:   { title: "Approve this request", prompt: "Anything to add? (optional)", required: false, go: "✓ Approve", tone: "go" },
  reject:    { title: "Reject this request", prompt: "Why is it rejected? They'll see this.", required: true, go: "✗ Reject", tone: "bad" },
  sendback:  { title: "Send it back for changes", prompt: "What needs changing? They'll see this.", required: true, go: "↩ Send back", tone: "bad" },
  withdraw:  { title: "Take it back to change it", prompt: "Why? (optional)", required: false, go: "Take it back", tone: "go" },
  reopen:    { title: "Re-open for changes", prompt: "What needs changing? (optional) The approval is cleared and it will need approving again.", required: false, go: "Re-open", tone: "bad" },
  ordered:   { title: "Mark as ordered", prompt: "Anything to note? (optional)", required: false, go: "Mark as ordered", tone: "go", withOrderRef: true, withDate: true },
  received:  { title: "Mark as received", prompt: "Anything to note — all there, anything missing? (optional)", required: false, go: "Mark as received", tone: "go", withDate: true },
  cancel:    { title: "Cancel this request", prompt: "Why is it cancelled?", required: true, go: "Cancel the request", tone: "bad" },
}

function Detail({ id, summary, me, departments, suppliers, onListChanged, onError, onNotice, onDirty, onOpen, onClose, onDeleted }: {
  id: string; summary: Item | null; me: Me; departments: string[]; suppliers: string[]
  onListChanged: () => Promise<void> | void; onError: (m: string) => void; onNotice: (m: string | null) => void
  onDirty: (d: boolean) => void; onOpen: (id: string) => void; onClose: () => void; onDeleted: () => void
}) {
  const [r, setR] = useState<Full | null>(null)
  const [actions, setActions] = useState<PoAction[]>([])
  const [approveBlock, setApproveBlock] = useState<string | null>(null)
  const [canApprove, setCanApprove] = useState<string[]>([])
  const [loadError, setLoadError] = useState<string | null>(null)
  const [f, setF] = useState<Form | null>(null)
  const [busy, setBusy] = useState(false)
  const [asking, setAsking] = useState<Asking | null>(null)
  const [reason, setReason] = useState("")
  const [orderRef, setOrderRef] = useState("")
  const [onDay, setOnDay] = useState(todayIso())
  const [note, setNote] = useState("")
  const [uploading, setUploading] = useState(0)

  const reload = useCallback(async (resetForm: boolean) => {
    try {
      const res = await fetch(`/api/purchase-orders?id=${encodeURIComponent(id)}`)
      const j = await res.json()
      if (!res.ok) throw new Error(j.error ?? "Couldn't open that request")
      setR(j.request); setActions(j.actions ?? []); setApproveBlock(j.approveBlock ?? null); setCanApprove(j.whoCanApprove ?? [])
      if (resetForm) setF(toForm(j.request))
      setLoadError(null)
    } catch (e: any) { setLoadError(e.message) }
  }, [id])
  useEffect(() => { void reload(true) }, [reload])

  const can = new Set(actions)
  const editing = can.has("edit")
  const dirty = !!(r && f && editing && JSON.stringify(f) !== JSON.stringify(toForm(r)))
  useEffect(() => { onDirty(dirty) }, [dirty, onDirty])

  async function after(refreshForm = true) {
    await reload(refreshForm)
    await onListChanged()
  }

  async function saveForm(thenSubmit: boolean) {
    if (!r || !f) return
    setBusy(true)
    try {
      if (dirty) await api("/api/purchase-orders", { id: r.id, ...payloadOf(f) }, "PUT")
      if (thenSubmit) {
        const j = await api("/api/purchase-orders", { id: r.id, action: "submit" }, "PUT")
        onNotice(j.warning ?? `${prRef(r.ref)} sent for approval.`)
      }
      await after()
    } catch (e: any) { onError(e.message); await reload(false) }
    finally { setBusy(false) }
  }

  async function act(action: PoAction | "note", extra: Record<string, any> = {}) {
    if (!r) return
    setBusy(true)
    try {
      const seen = action === "approve" ? { seenSubmittedAt: r.submittedAt ?? null } : {}
      const j = await api("/api/purchase-orders", { id: r.id, action, ...seen, ...extra }, "PUT")
      if (j.warning) onNotice(j.warning)
      else if (action === "approve") onNotice(`${prRef(r.ref)} approved${j.poNumber ? ` as ${poRef(j.poNumber)}` : ""}. It can be printed and sent to the supplier.`)
      setAsking(null); setReason(""); setOrderRef(""); setNote("")
      await after()
    } catch (e: any) { onError(e.message); await reload(false) }
    finally { setBusy(false) }
  }

  function ask(action: PoAction) {
    const a = ASK[action]
    if (!a) return void act(action)
    setReason(""); setOrderRef(r?.orderRef ?? ""); setOnDay(todayIso())
    setAsking({ action, ...a, required: action === "cancel" ? r?.status !== "DRAFT" : a.required })
  }

  async function duplicate() {
    if (!r) return
    setBusy(true)
    try {
      const j = await api("/api/purchase-orders", { duplicateOf: r.id })
      onNotice(`${prRef(j.ref)} made as a copy of ${prRef(r.ref)}. Check it, then send it for approval.`)
      await onListChanged()
      onOpen(j.id)
    } catch (e: any) { onError(e.message) }
    finally { setBusy(false) }
  }

  async function remove() {
    if (!r || !confirm(`Delete ${refs(r)} and its history and files for good? Cancelling keeps them instead.`)) return
    setBusy(true)
    try { await api("/api/purchase-orders", { id: r.id }, "DELETE"); onDeleted() }
    catch (e: any) { onError(e.message) }
    finally { setBusy(false) }
  }

  async function upload(files: FileList | null) {
    if (!r || !files?.length) return
    const list = [...files]
    setUploading(list.length)
    try {
      for (const file of list) {
        const fd = new FormData()
        fd.append("file", file); fd.append("requestId", r.id)
        const res = await fetch("/api/purchase-orders/file", { method: "POST", body: fd })
        const j = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(`${file.name}: ${j.error ?? "couldn't be uploaded"}`)
        setUploading(n => n - 1)
      }
    } catch (e: any) { onError(e.message) }
    finally { setUploading(0); await after(false) }
  }

  async function removeFile(key: string) {
    if (!confirm("Take this file off the request?")) return
    try { await api("/api/purchase-orders/file", { key }, "DELETE"); await after(false) }
    catch (e: any) { onError(e.message) }
  }

  if (loadError) return <div className={`${box} p-4 text-sm text-red-600 dark:text-red-400`}>{loadError}</div>
  if (!r || !f) return <div className={`${box} p-4 text-sm ${muted}`}>Opening {summary ? refs(summary) : "the request"}…</div>

  const printable = r.poNumber != null && ["APPROVED", "ORDERED", "RECEIVED"].includes(r.status)
  const own = r.requestedById === me.userId
  const canAddFiles = r.status !== "REJECTED" && r.status !== "CANCELLED"
  const canRemoveFiles = editing || me.isAdmin

  return (
    <div className="space-y-4">
      <div className={`${box} p-4 space-y-3`}>
        <div className="flex flex-wrap items-start gap-3">
          <div className="flex-1 min-w-48">
            <p className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm text-gray-500 dark:text-gray-400">{refs(r)}</span>
              <StatusPill status={r.status} />
            </p>
            <h2 className="mt-1 text-lg font-semibold text-gray-900 dark:text-white">{r.title || "Nothing said about what it's for yet"}</h2>
            <p className={`text-sm ${muted}`}>
              Asked for by {own ? "you" : r.requestedByName || "—"}, {when(r.createdAt)}
              {r.submittedAt && r.status !== "DRAFT" ? ` · sent for approval ${when(r.submittedAt)}` : ""}
            </p>
          </div>
          <div className="text-right">
            <p className="text-2xl font-bold text-gray-900 dark:text-white">{money(r.totalPence)}</p>
            <p className={`text-xs ${muted}`}>{money(r.netPence)} + {money(r.vatPence)} VAT</p>
          </div>
          <button className={`${btn} hidden xl:inline-flex`} onClick={onClose}>✕ Close</button>
        </div>

        <StatusBanner r={r} me={me} approveBlock={approveBlock} canApprove={canApprove} />

        <div className="flex flex-wrap gap-2">
          {can.has("approve") && <button className={btnGo} disabled={busy} onClick={() => ask("approve")}>✓ Approve</button>}
          {can.has("sendback") && <button className={btn} disabled={busy} onClick={() => ask("sendback")}>↩ Send back for changes</button>}
          {can.has("reject") && <button className={btnBad} disabled={busy} onClick={() => ask("reject")}>✗ Reject</button>}
          {editing && <button className={btnGo} disabled={busy} onClick={() => saveForm(true)}>{dirty ? "Save and send for approval" : "Send for approval"}</button>}
          {can.has("withdraw") && <button className={btn} disabled={busy} onClick={() => ask("withdraw")}>Take it back to change it</button>}
          {printable && <a className={`${btn} inline-flex items-center`} href={`/api/purchase-orders/pdf?id=${encodeURIComponent(r.id)}`} target="_blank" rel="noreferrer">🖨 Purchase order PDF</a>}
          {can.has("ordered") && <button className={btnGo} disabled={busy} onClick={() => ask("ordered")}>Mark as ordered</button>}
          {can.has("received") && <button className={r.status === "ORDERED" ? btnGo : btn} disabled={busy} onClick={() => ask("received")}>Mark as received</button>}
          {can.has("unorder") && <button className={btn} disabled={busy} onClick={() => act("unorder")}>Undo: not ordered yet</button>}
          {can.has("unreceive") && <button className={btn} disabled={busy} onClick={() => act("unreceive")}>Undo: not received yet</button>}
          {can.has("reopen") && <button className={btn} disabled={busy} onClick={() => ask("reopen")}>Re-open for changes</button>}
          <button className={btn} disabled={busy} onClick={duplicate}>⧉ Copy into a new request</button>
          {can.has("cancel") && <button className={btnBad} disabled={busy} onClick={() => ask("cancel")}>Cancel request</button>}
          {can.has("delete") && <button className={btnBad} disabled={busy} onClick={remove}>Delete</button>}
        </div>

        {asking && (
          <div className={`rounded-lg border p-3 space-y-2 ${asking.tone === "bad" ? "border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30" : "border-teal-400 dark:border-teal-700 bg-teal-50 dark:bg-teal-950/30"}`}>
            <p className="font-semibold text-gray-900 dark:text-white">{asking.title}</p>
            {asking.action === "approve" && <p className="text-sm text-gray-700 dark:text-gray-300">You&apos;re approving {money(r.totalPence)} with {r.supplierName || "no supplier named"}. It will be given a PO number.</p>}
            {(asking.withOrderRef || asking.withDate) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {asking.withOrderRef && <F label="Supplier's order number (optional)" v={orderRef} on={setOrderRef} />}
                {asking.withDate && <F label={asking.action === "ordered" ? "Ordered on" : "Received on"} v={onDay} on={setOnDay} type="date" />}
              </div>
            )}
            <T label={asking.prompt} v={reason} on={setReason} rows={2} />
            <div className="flex flex-wrap justify-end gap-2">
              <button className={btn} onClick={() => setAsking(null)} disabled={busy}>Not now</button>
              <button className={asking.tone === "bad" ? btnBad : btnGo} disabled={busy || (asking.required && !reason.trim())}
                onClick={() => act(asking.action, { reason, orderRef, orderedOn: onDay, receivedOn: onDay })}>
                {busy ? "Saving…" : asking.go}
              </button>
            </div>
          </div>
        )}
      </div>

      <div className={`${box} p-4 space-y-3`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className={heading}>The request</p>
          {!editing && r.status !== "DRAFT" && <p className={`text-xs ${muted}`}>{r.status === "PENDING" ? "Locked while it's waiting for approval." : "Locked since it was approved. Re-open it to change it."}</p>}
          {!editing && r.status === "DRAFT" && <p className={`text-xs ${muted}`}>Only {r.requestedByName || "the person who asked"} or an admin can change it.</p>}
        </div>
        {editing ? (
          <>
            <RequestForm f={f} setF={fn => setF(x => (x ? fn(x) : x))} departments={departments} suppliers={suppliers} />
            <div className="flex flex-wrap justify-end gap-2">
              <button className={btn} disabled={busy || !dirty} onClick={() => setF(toForm(r))}>Undo my changes</button>
              <button className={btnGo} disabled={busy || !dirty} onClick={() => saveForm(false)}>{busy ? "Saving…" : "Save changes"}</button>
            </div>
          </>
        ) : <ReadOnly r={r} />}
      </div>

      <div className={`${box} p-4 space-y-3`}>
        <p className={heading}>Quotes, invoices and delivery notes</p>
        {r.fileKeys.length === 0 && <p className={`text-sm ${muted}`}>None yet. Attach the quote so the approver can see it.</p>}
        {r.fileKeys.length > 0 && (
          <ul className="space-y-1">
            {r.fileKeys.map((k, i) => (
              <li key={k} className="flex flex-wrap items-center gap-3 text-sm">
                <a className="text-teal-700 dark:text-teal-400 hover:underline" href={fileUrl(k)} target="_blank" rel="noreferrer">
                  {k.endsWith(".pdf") ? "📄" : "🖼"} File {i + 1} ({k.endsWith(".pdf") ? "PDF" : "photo"})
                </a>
                {canRemoveFiles && <button className="text-xs text-red-600 dark:text-red-400 underline" onClick={() => removeFile(k)}>remove</button>}
              </li>
            ))}
          </ul>
        )}
        {canAddFiles && (
          <div className="flex flex-wrap items-center gap-3">
            <input type="file" multiple accept="application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif" className="file-input"
              disabled={uploading > 0} onChange={e => { void upload(e.target.files); e.target.value = "" }} />
            {uploading > 0 && <span className={`text-sm ${muted}`}>Uploading, {uploading} to go…</span>}
          </div>
        )}
        {!canRemoveFiles && r.fileKeys.length > 0 && <p className={`text-xs ${muted}`}>Files stay on the request once it&apos;s been sent, so the quote it was approved on is kept.</p>}
      </div>

      <div className={`${box} p-4 space-y-3`}>
        <p className={heading}>Notes and history</p>
        <div className="flex flex-col sm:flex-row gap-2">
          <textarea className={`${input} flex-1`} rows={2} value={note} onChange={e => setNote(e.target.value)} placeholder="Add a note for everyone on this request" />
          <button className={btnGo} disabled={busy || !note.trim()} onClick={() => act("note", { text: note })}>Add note</button>
        </div>
        <ul className="space-y-2">
          {r.events.map(e => (
            <li key={e.id} className="text-sm">
              <span className={`text-xs ${muted}`}>{when(e.at)} · {e.byName || "—"}</span>
              <p className={`whitespace-pre-wrap ${e.kind === "note" ? "text-gray-900 dark:text-white" : "text-gray-700 dark:text-gray-300"}`}>
                {EVENT_ICON[e.kind] ?? "•"} {e.text}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

const EVENT_ICON: Record<string, string> = {
  created: "＋", change: "✎", submitted: "📨", withdrawn: "↩", approved: "✓", rejected: "✗", sentback: "↩",
  reopened: "↺", ordered: "📦", received: "✅", cancelled: "⊘", note: "💬", file: "📎", undo: "↺",
}

function StatusBanner({ r, me, approveBlock, canApprove }: { r: Full; me: Me; approveBlock: string | null; canApprove: string[] }) {
  const own = r.requestedById === me.userId
  const tone = {
    amber: "border-amber-400 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200",
    red: "border-red-400 bg-red-50 dark:bg-red-950/30 text-red-800 dark:text-red-200",
    green: "border-green-500 bg-green-50 dark:bg-green-950/30 text-green-900 dark:text-green-200",
  }
  const Box = ({ t, children }: { t: keyof typeof tone; children: React.ReactNode }) => <div className={`rounded-lg border px-3 py-2 text-sm ${tone[t]}`}>{children}</div>

  if (r.status === "DRAFT" && r.decidedAt) {
    return <Box t="red"><b>Sent back for changes</b> by {r.decidedByName}, {when(r.decidedAt)}: {r.decisionNote}. Change it, then send it for approval again.</Box>
  }
  if (r.status === "PENDING") {
    return (
      <Box t="amber">
        <b>Waiting for approval.</b>{" "}
        {canApprove.length
          ? <>Can be approved by {canApprove.join(", ")}.</>
          : <>Nobody on the approvers list can approve {money(r.totalPence)} yet{own ? "" : ", apart from the person who asked"}. An admin needs to add an approver with a high enough limit.</>}
        {me.isApprover && approveBlock && !own && <span className="block mt-1">{approveBlock}</span>}
        {own && me.isApprover && <span className="block mt-1">You can&apos;t approve your own request.</span>}
      </Box>
    )
  }
  if (r.status === "REJECTED") {
    return <Box t="red"><b>Rejected</b> by {r.decidedByName}{r.decidedAt ? `, ${when(r.decidedAt)}` : ""}: {r.decisionNote}</Box>
  }
  if (r.status === "APPROVED" || r.status === "ORDERED" || r.status === "RECEIVED") {
    return (
      <Box t="green">
        <b>Approved</b> by {r.decidedByName}{r.decidedAt ? `, ${when(r.decidedAt)}` : ""}{r.poNumber ? `, as ${poRef(r.poNumber)}` : ""}{r.decisionNote ? `: ${r.decisionNote}` : "."}
        {r.orderedAt && <span className="block mt-1">Ordered {dayLabel(r.orderedAt)}{r.orderedByName ? ` by ${r.orderedByName}` : ""}{r.orderRef ? `, order ref ${r.orderRef}` : ""}.</span>}
        {r.receivedAt && <span className="block mt-1">Received {dayLabel(r.receivedAt)}{r.receivedByName ? ` by ${r.receivedByName}` : ""}.</span>}
      </Box>
    )
  }
  return null
}

function ReadOnly({ r }: { r: Full }) {
  const Field = ({ k, v }: { k: string; v: string }) => (v.trim() ? <div><dt className={label}>{k}</dt><dd className="text-sm text-gray-900 dark:text-white whitespace-pre-wrap">{v}</dd></div> : null)
  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        <Field k="Why it's needed" v={r.reason} />
        <Field k="Department" v={r.department} />
        <Field k="Needed by" v={dayLabel(r.neededBy)} />
        <Field k="Supplier" v={[r.supplierName, r.supplierContact && `FAO ${r.supplierContact}`, r.supplierAddress, r.supplierPhone, r.supplierEmail].filter(Boolean).join("\n")} />
        <Field k="Quote number or link" v={r.quoteRef} />
        <Field k="Deliver to" v={r.deliverTo || "Vectis, Fleck Way"} />
        <Field k="Nominal code" v={r.nominalCode} />
      </dl>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className={`text-left text-[11px] uppercase tracking-wider ${muted}`}>
              <th className="py-1 pr-2 font-normal">Description</th>
              <th className="py-1 px-2 font-normal text-right">Qty</th>
              <th className="py-1 px-2 font-normal text-right">Each {r.pricesIncVat ? "inc VAT" : "before VAT"}</th>
              <th className="py-1 px-2 font-normal text-right">VAT</th>
              <th className="py-1 pl-2 font-normal text-right">Line total</th>
            </tr>
          </thead>
          <tbody>
            {r.lines.map((l, i) => (
              <tr key={i} className="border-t border-gray-200 dark:border-gray-800 text-gray-900 dark:text-white">
                <td className="py-1.5 pr-2">{l.description || "—"}</td>
                <td className="py-1.5 px-2 text-right">{l.qty}</td>
                <td className="py-1.5 px-2 text-right">{money(l.unitPence)}</td>
                <td className="py-1.5 px-2 text-right">{VAT_RATE_LABEL[l.vatRate] ?? `${l.vatRate}%`}</td>
                <td className="py-1.5 pl-2 text-right">{money(l.netPence + l.vatPence)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Totals net={r.netPence} vat={r.vatPence} total={r.totalPence} />
    </div>
  )
}

function ApproversPanel({ me, onClose, onChanged, onError }: { me: Me; onClose: () => void; onChanged: () => void; onError: (m: string) => void }) {
  const [approvers, setApprovers] = useState<Approver[]>([])
  const [people, setPeople] = useState<{ userId: string; name: string }[]>([])
  const [log, setLog] = useState<Ev[]>([])
  const [canChange, setCanChange] = useState(false)
  const [loading, setLoading] = useState(true)
  const [pick, setPick] = useState("")
  const [limit, setLimit] = useState("")
  const [edits, setEdits] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/purchase-orders/approvers")
      const j = await r.json()
      if (!r.ok) throw new Error(j.error ?? "Couldn't load the approvers")
      setApprovers(j.approvers ?? []); setPeople(j.people ?? []); setLog(j.log ?? []); setCanChange(!!j.canChange)
      setEdits({})
    } catch (e: any) { onError(e.message) }
    finally { setLoading(false) }
  }, [onError])
  useEffect(() => { void load() }, [load])

  async function save(userId: string, lim: string) {
    setBusy(true)
    try {
      await api("/api/purchase-orders/approvers", { userId, limit: lim }, "PUT")
      setPick(""); setLimit("")
      await load(); onChanged()
    } catch (e: any) { onError(e.message) }
    finally { setBusy(false) }
  }

  async function removeApprover(a: Approver) {
    if (!confirm(`Take ${a.name} off the approvers list? Requests they've already approved stay approved.`)) return
    setBusy(true)
    try { await api("/api/purchase-orders/approvers", { userId: a.userId }, "DELETE"); await load(); onChanged() }
    catch (e: any) { onError(e.message) }
    finally { setBusy(false) }
  }

  const notYet = people.filter(p => !approvers.some(a => a.userId === p.userId))

  return (
    <div className={`${box} p-4 space-y-3`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className={heading}>Approvers</p>
        <button className={btn} onClick={onClose}>✕ Close</button>
      </div>
      <p className={`text-sm ${muted}`}>
        A request can be approved by anyone here whose limit covers its total including VAT, apart from the person who asked for it.
        Everyone can see this list; only an admin can change it.{me.isApprover ? ` You can approve ${limitLabel(me.limitPence)}.` : ""}
      </p>

      {loading ? <p className={`text-sm ${muted}`}>Loading…</p> : approvers.length === 0 ? (
        <p className={`text-sm ${muted}`}>Nobody yet.</p>
      ) : (
        <ul className="divide-y divide-gray-200 dark:divide-gray-800">
          {approvers.map(a => (
            <li key={a.userId} className="py-2 flex flex-wrap items-center gap-3 text-sm">
              <span className="font-semibold text-gray-900 dark:text-white flex-1 min-w-40">{a.name}</span>
              {!a.hasApp && <span className="text-xs text-amber-600 dark:text-amber-400">Doesn&apos;t have the Purchase orders app, so can&apos;t approve until given it in Users &amp; Permissions</span>}
              {canChange ? (
                <>
                  <div className="w-36">
                    <input className={input} inputMode="decimal" placeholder="No limit"
                      value={edits[a.userId] ?? (a.limitPence == null ? "" : (a.limitPence / 100).toFixed(2))}
                      onChange={e => setEdits(x => ({ ...x, [a.userId]: e.target.value }))} aria-label={`${a.name}'s limit (£)`} />
                  </div>
                  {edits[a.userId] !== undefined && <button className={btnGo} disabled={busy} onClick={() => save(a.userId, edits[a.userId])}>Save limit</button>}
                  <button className={btnBad} disabled={busy} onClick={() => removeApprover(a)}>Remove</button>
                </>
              ) : <span className={muted}>{limitLabel(a.limitPence)}</span>}
            </li>
          ))}
        </ul>
      )}

      {canChange && (
        <div className="flex flex-wrap items-end gap-2 pt-2 border-t border-gray-200 dark:border-gray-800">
          <label className="block min-w-48 flex-1">
            <span className={label}>Add an approver</span>
            <select className={input} value={pick} onChange={e => setPick(e.target.value)}>
              <option value="">Pick someone with the Purchase orders app…</option>
              {notYet.map(p => <option key={p.userId} value={p.userId}>{p.name}</option>)}
            </select>
          </label>
          <label className="block w-40">
            <span className={label}>Limit (£, empty = none)</span>
            <input className={input} inputMode="decimal" value={limit} onChange={e => setLimit(e.target.value)} placeholder="e.g. 500" />
          </label>
          <button className={btnGo} disabled={busy || !pick} onClick={() => save(pick, limit)}>Add</button>
        </div>
      )}

      {canChange && log.length > 0 && (
        <details className="text-sm">
          <summary className={`cursor-pointer ${muted}`}>Changes to this list, and deleted requests ({log.length})</summary>
          <ul className="mt-2 space-y-1">
            {log.map(e => <li key={e.id}><span className={`text-xs ${muted}`}>{when(e.at)} · {e.byName}</span> {e.text}</li>)}
          </ul>
        </details>
      )}
    </div>
  )
}
