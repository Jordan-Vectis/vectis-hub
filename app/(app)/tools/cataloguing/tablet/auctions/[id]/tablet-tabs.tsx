"use client"

import { useState, useTransition, useRef, useEffect, useMemo } from "react"
import { useRouter } from "next/navigation"
import {
  updateLot,
  deleteLot,
  uploadLotPhoto,
  deleteLotPhoto,
} from "@/lib/actions/catalogue"
import LotWizardTab, { BRANDS_LIST } from "../../../auctions/[id]/lot-wizard-tab"
import CataloguingGuideButton from "../../../auctions/[id]/cataloguing-guide"
import LensButton from "../../../auctions/[id]/lens-button"
import WebsiteSearchButton from "../../../auctions/[id]/website-search-button"
import { useCategoryMap } from "@/lib/use-category-map"
import { parseCondition, buildCondition, type BoxPrefixMode } from "@/lib/condition"
import { useConditionWordings } from "@/lib/use-condition-wordings"
import PhotoOnlyTab from "../../../auctions/[id]/photo-only-tab"
import TabletReview from "./tablet-review"
import AnnouncementBanner from "@/components/announcement-banner"
import ThemeToggle from "@/components/theme-toggle"
import { identityWarning } from "@/lib/lot-identity"

// ─── Types ────────────────────────────────────────────────────────────────────

type Tab = "manage" | "add-lot" | "photo-only" | "review"

interface Auction {
  id: string
  code: string
  name: string
  /** ⚠ The EDIT LOCK. Moved off addedToBC on 2026-09-02 — see requireNotBCLocked. */
  catalogued: boolean
}

interface Lot {
  id: string
  barcode: string | null
  title: string
  keyPoints: string
  description: string
  estimateLow: number | null
  estimateHigh: number | null
  reserve: number | null
  condition: string | null
  vendor: string | null
  tote: string | null
  receipt: string | null
  category: string | null
  subCategory: string | null
  brand: string | null
  notes: string | null
  status: string
  aiExcluded: boolean
  imageUrls: string[]
  createdAt: string   // ISO string
  createdByName: string | null
}

type SortKey = "lot-asc" | "newest" | "oldest"

// ─── Constants ────────────────────────────────────────────────────────────────

const CONDITIONS = ["Mint", "Near Mint", "Excellent", "Good Plus", "Good", "Fair", "Poor"]
const STATUSES   = ["ENTERED", "REVIEWED", "PUBLISHED", "SOLD", "UNSOLD", "WITHDRAWN"]
const PARCEL_OPTIONS = ["Small", "Medium", "Large", "Contact", "Collection Only"]

const STATUS_STYLES: Record<string, string> = {
  ENTERED:   "bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300",
  REVIEWED:  "bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300",
  PUBLISHED: "bg-green-100 dark:bg-green-900/50 text-green-700 dark:text-green-300",
  SOLD:      "bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300",
  UNSOLD:    "bg-red-100 dark:bg-red-900/50 text-red-700 dark:text-red-300",
  WITHDRAWN: "bg-orange-100 dark:bg-orange-900/50 text-orange-700 dark:text-orange-300",
}

const ACCENT = "#2AB4A6"

const inp = "w-full rounded-xl border border-gray-300 dark:border-gray-700 bg-gray-100 dark:bg-[#2C2C2E] px-4 py-3.5 text-base text-gray-800 dark:text-gray-200 focus:outline-none focus:ring-2 focus:ring-[#2AB4A6]"
const lbl = "block text-sm font-semibold uppercase tracking-wider text-gray-600 dark:text-gray-400 mb-2"

// ─── Root component ───────────────────────────────────────────────────────────

export default function TabletTabs({ auction, lots, userRole, userId, userName, showScanTimer, showLotTimer, timerRedMins, manualDescriptions }: { auction: Auction; lots: Lot[]; userRole: string; userId?: string; userName?: string; showScanTimer?: boolean; showLotTimer?: boolean; timerRedMins?: number; manualDescriptions?: boolean }) {
  const router = useRouter()
  const bcLocked = auction.catalogued && userRole !== "ADMIN"
  const [tab, setTab] = useState<Tab>("manage")
  const [editingLotId, setEditingLotId] = useState<string | null>(null)
  const [navDir, setNavDir] = useState<"next" | "prev" | null>(null)
  // The lots list's filters live HERE, in the parent, on purpose: opening a lot
  // swaps the list out for the editor, which unmounts TabletManageLots — so
  // holding them in that component wiped the user's search/sort/cataloguer
  // every time they came back from a lot.
  const [listSearch, setListSearch]         = useState("")
  const [listSortKey, setListSortKey]       = useState<SortKey>("lot-asc")
  const [listCataloguer, setListCataloguer] = useState("")   // "" = all
  const editingLot = lots.find(l => l.id === editingLotId) ?? null

  return (
    <div
      className="flex flex-col bg-gray-50 dark:bg-[#141416]"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        WebkitOverflowScrolling: "touch" as any,
      }}
    >
      {/* The (app) layout renders this too, but this overlay is fixed inset-0 at
          z-9999 and covers it — so a cataloguer on the iPad, the person an
          announcement is usually aimed at, never saw one. Rendered inside the
          overlay it sits above the header and pushes the tabs down. Dismissal is
          shared with the rest of the Hub (same localStorage key). */}
      <div className="flex-shrink-0">
        <AnnouncementBanner />
      </div>

      {/* Header bar. ⚠ On a phone it is TWO rows — the sale, the lot count and the light/dark switch
          on top, the three tools on a full-width row underneath — or it all overlaps (Jordan,
          2026-09-15). From `sm` up it's the one row it always was. */}
      <div className="flex-shrink-0 flex flex-wrap items-center gap-x-3 gap-y-2 px-3 sm:px-4 py-3 sm:py-4 border-b border-gray-200 dark:border-gray-800 bg-white dark:bg-[#1C1C1E]">
        <button
          onClick={() => router.push("/tools/cataloguing/tablet/auctions")}
          aria-label="Back to the sales"
          className="text-[#2AB4A6] text-lg font-medium min-w-[44px] min-h-[44px] -ml-2 flex items-center justify-center"
          style={{ touchAction: "manipulation" }}
        >
          ←
        </button>
        <div className="min-w-0 flex-1 truncate">
          <span className="font-mono font-bold text-[#2AB4A6] text-lg">{auction.code}</span>
          <span className="text-gray-600 dark:text-gray-400 text-base ml-2">{auction.name}</span>
        </div>
        <div className="order-last flex w-full items-center gap-2 sm:order-none sm:w-auto">
          <WebsiteSearchButton tablet />
          <LensButton tablet />
          <CataloguingGuideButton tablet currentTab={tab} />
        </div>
        <span className="text-sm text-gray-500 flex-shrink-0">{lots.length} lots</span>
        {/* Light/dark, top right (Jordan, 2026-09-11) — this overlay covers the Hub's top bar and
            its switch. The same saved setting, so both always agree. ⚠ Everything on this screen
            is light-first with dark: variants since that day — new styling here needs both. */}
        <ThemeToggle size="lg" />
      </div>

      {/* Tab bar */}
      <div className="flex-shrink-0 flex border-b border-gray-300 dark:border-gray-700 bg-white dark:bg-[#1C1C1E]">
        {([
          { id: "manage",    label: `Lots (${lots.length})` },
          { id: "add-lot",   label: "Add Lot" },
          { id: "photo-only", label: "Photo Only" },
          { id: "review",    label: "🔍 Review" },
        ] as { id: Tab; label: string }[]).map(t => (
          <button
            key={t.id}
            onClick={() => { setTab(t.id); setEditingLotId(null) }}
            style={{ touchAction: "manipulation" }}
            className={`flex-1 px-1 py-4 sm:py-5 text-sm sm:text-base leading-tight font-semibold border-b-2 transition-colors ${
              tab === t.id
                ? "border-[#2AB4A6] text-[#2AB4A6]"
                : "border-transparent text-gray-500"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 min-h-0 overflow-y-auto" style={{ WebkitOverflowScrolling: "touch" }}>
        {/* Manage Lots */}
        {tab === "manage" && (
          editingLotId
            ? <TabletLotEdit
                key={editingLotId}
                lot={editingLot}
                allLots={lots}
                auctionId={auction.id}
                entryDir={navDir}
                onDone={() => { setNavDir(null); setEditingLotId(null); router.refresh() }}
                onNavigate={(id, dir) => { setNavDir(dir); setEditingLotId(id) }}
              />
            : <TabletManageLots
                lots={lots}
                auctionId={auction.id}
                onEdit={setEditingLotId}
                onDelete={() => { router.refresh() }}
                search={listSearch}           setSearch={setListSearch}
                sortKey={listSortKey}         setSortKey={setListSortKey}
                cataloguer={listCataloguer}   setCataloguer={setListCataloguer}
              />
        )}

        {/* Add Lot — hidden not unmounted so state persists on tab switch */}
        {/* ⚠ min-h-0 on both, for the same reason as inside the wizard: without it these h-full
            wrappers refuse to shrink and the wizard's own scroll area overflows the screen with no
            way to reach the bottom of the form. */}
        <div className={tab === "add-lot" ? "h-full min-h-0" : "hidden"}>
          <div className="p-4 h-full min-h-0">
            {bcLocked ? (
              <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-orange-50 dark:bg-orange-950/40 border border-orange-300 dark:border-orange-700/50 text-orange-700 dark:text-orange-300 text-sm max-w-lg">
                <span className="text-lg">🔒</span>
                <span>This auction is locked. Contact the system administrators to add lots to this auction.</span>
              </div>
            ) : (
            <LotWizardTab
              auctionId={auction.id}
              auction={auction}
              userId={userId}
              userName={userName}
              onCreated={() => router.refresh()}
              tablet
              showScanTimer={showScanTimer}
              showLotTimer={showLotTimer}
              timerRedMins={timerRedMins}
              manualDescriptions={manualDescriptions}
            />
            )}
          </div>
        </div>

        {/* Photo Only */}
        {tab === "photo-only" && (
          <div className="p-4">
            <PhotoOnlyTab
              auctionId={auction.id}
              auctionCode={auction.code}
              onCreated={() => router.refresh()}
              tablet
            />
          </div>
        )}

        {/* Review */}
        {tab === "review" && (
          <div className="p-4">
            {/* Follows the light/dark switch like the rest of this screen — it was forced "dark"
                while this screen was dark-only, so it didn't clash. */}
            <TabletReview auctionId={auction.id} userName={userName ?? ""} />
          </div>
        )}
      </div>
    </div>
  )
}

// ─── Manage lots — card list ──────────────────────────────────────────────────

const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: "lot-asc", label: "Lot No." },
  { key: "newest",  label: "Newest"  },
  { key: "oldest",  label: "Oldest"  },
]

// Filters are OWNED BY THE PARENT (see TabletTabs) so they survive this
// component unmounting while a lot is open — don't move them back to local
// state or "go back from a lot" wipes them again.
function TabletManageLots({
  lots, auctionId, onEdit, onDelete,
  search, setSearch, sortKey, setSortKey, cataloguer, setCataloguer,
}: {
  lots: Lot[]
  auctionId: string
  onEdit: (id: string) => void
  onDelete: () => void
  search: string
  setSearch: (v: string) => void
  sortKey: SortKey
  setSortKey: (v: SortKey) => void
  cataloguer: string
  setCataloguer: (v: string) => void
}) {
  const [deleting, setDeleting] = useState<string | null>(null)
  const [pending, start] = useTransition()

  // Who has catalogued lots in this auction (for the filter dropdown).
  const cataloguers = useMemo(() => {
    const s = new Set<string>()
    for (const l of lots) if (l.createdByName) s.add(l.createdByName)
    return [...s].sort((a, b) => a.localeCompare(b))
  }, [lots])

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    let result = cataloguer ? lots.filter(l => (l.createdByName ?? "") === cataloguer) : lots
    if (q) {
      result = result.filter(l =>
        (l.barcode ?? "").toLowerCase().includes(q) ||
        l.title.toLowerCase().includes(q) ||
        (l.vendor ?? "").toLowerCase().includes(q) ||
        (l.tote ?? "").toLowerCase().includes(q)
      )
    }

    return [...result].sort((a, b) => {
      if (sortKey === "newest") return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      if (sortKey === "oldest") return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      // lot-asc: alphanumeric by barcode
      return (a.barcode ?? "").localeCompare(b.barcode ?? "", undefined, { numeric: true })
    })
  }, [lots, search, sortKey, cataloguer])

  async function handleDelete(lot: Lot) {
    if (!confirm(`Delete lot ${lot.barcode || lot.id}?`)) return
    setDeleting(lot.id)
    start(async () => {
      await deleteLot(lot.id, auctionId)
      setDeleting(null)
      onDelete()
    })
  }

  if (lots.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full py-20 text-center px-6">
        <span className="text-5xl mb-4">📦</span>
        <p className="text-gray-600 dark:text-gray-400 font-medium">No lots yet</p>
        <p className="text-gray-600 text-sm mt-1">Use Add Lot or Photo Only to get started</p>
      </div>
    )
  }

  return (
    <div className="p-4 space-y-3">
      {/* Search + sort */}
      <input
        value={search}
        onChange={e => setSearch(e.target.value)}
        placeholder="Search lots…"
        className="w-full rounded-xl border border-gray-300 dark:border-gray-700 bg-gray-100 dark:bg-[#2C2C2E] px-4 py-3 text-base text-gray-800 dark:text-gray-200 focus:outline-none focus:ring-2 focus:ring-[#2AB4A6]"
      />

      {/* Sort chips */}
      <div className="flex items-center gap-2">
        <span className="text-xs text-gray-600 font-medium shrink-0">Sort:</span>
        {SORT_OPTIONS.map(opt => (
          <button
            key={opt.key}
            type="button"
            style={{ touchAction: "manipulation" }}
            onClick={() => setSortKey(opt.key)}
            className={`px-4 py-2 rounded-xl text-sm font-semibold border transition-colors ${
              sortKey === opt.key
                ? "bg-[#2AB4A6] text-[#1C1C1E] border-[#2AB4A6]"
                : "bg-gray-100 dark:bg-[#2C2C2E] text-gray-600 dark:text-gray-400 border-gray-300 dark:border-gray-700 active:bg-gray-200 dark:active:bg-[#3C3C3E]"
            }`}
          >
            {opt.label}
          </button>
        ))}
        {(search || cataloguer) && (
          <span className="text-xs text-gray-500 ml-auto">{filtered.length} of {lots.length}</span>
        )}
      </div>

      {/* Cataloguer filter — only worth showing when more than one person has catalogued here */}
      {cataloguers.length > 1 && (
        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-600 font-medium shrink-0">Cataloguer:</span>
          <select
            value={cataloguer}
            onChange={e => setCataloguer(e.target.value)}
            style={{ touchAction: "manipulation" }}
            className="flex-1 rounded-xl border border-gray-300 dark:border-gray-700 bg-gray-100 dark:bg-[#2C2C2E] px-3 py-2.5 text-sm font-semibold text-gray-800 dark:text-gray-200 focus:outline-none focus:ring-2 focus:ring-[#2AB4A6]"
          >
            <option value="">All cataloguers</option>
            {cataloguers.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          {cataloguer && (
            <button
              type="button"
              style={{ touchAction: "manipulation" }}
              onClick={() => setCataloguer("")}
              className="px-3 py-2.5 rounded-xl text-sm font-semibold border border-gray-300 dark:border-gray-700 bg-gray-100 dark:bg-[#2C2C2E] text-gray-600 dark:text-gray-400 active:bg-gray-200 dark:active:bg-[#3C3C3E] shrink-0"
            >
              ✕
            </button>
          )}
        </div>
      )}

      {/* Lot cards */}
      {filtered.map(lot => (
        <div
          key={lot.id}
          className="bg-white dark:bg-[#1C1C1E] border border-gray-300 dark:border-gray-700 rounded-2xl overflow-hidden"
        >
          {/* Tap area */}
          <button
            className="w-full text-left px-4 pt-4 pb-3 active:bg-gray-100 dark:active:bg-[#2C2C2E] transition-colors"
            style={{ touchAction: "manipulation" }}
            onClick={() => onEdit(lot.id)}
          >
            <div className="flex items-start gap-3 mb-2">
              <span className="font-mono font-bold text-[#2AB4A6] text-xl leading-none">
                {lot.barcode || "—"}
              </span>
              <span className={`ml-auto text-sm px-3 py-1 rounded-full font-medium flex-shrink-0 ${STATUS_STYLES[lot.status] ?? "bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300"}`}>
                {lot.status}
              </span>
            </div>

            <p className="text-gray-900 dark:text-white font-medium text-base leading-snug mb-2">
              {lot.title || <span className="text-gray-600 italic">Uncatalogued</span>}
            </p>

            <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-gray-600 dark:text-gray-400">
              {lot.barcode && <span className="font-mono">{lot.barcode}</span>}
              {lot.vendor  && <span>Vendor: {lot.vendor}</span>}
              {lot.tote    && <span>Tote: {lot.tote}</span>}
              {lot.estimateLow && lot.estimateHigh && (
                <span>£{lot.estimateLow}–£{lot.estimateHigh}</span>
              )}
              {lot.imageUrls.length > 0 && (
                <span className="text-[#2AB4A6]">📷 {lot.imageUrls.length}</span>
              )}
              {lot.createdByName && (
                <span className="text-gray-500">👤 {lot.createdByName}</span>
              )}
            </div>

            {/* Key points */}
            {lot.keyPoints?.trim() && (
              <div className="mt-2.5 pt-2.5 border-t border-gray-200 dark:border-gray-800">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-600 mb-1">Key Points</p>
                <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed whitespace-pre-line">{lot.keyPoints.trim()}</p>
              </div>
            )}
          </button>

          {/* Delete button */}
          <div className="px-4 pb-3 flex justify-end">
            <button
              onClick={() => handleDelete(lot)}
              disabled={deleting === lot.id || pending}
              style={{ touchAction: "manipulation" }}
              className="text-sm text-red-500 hover:text-red-400 py-3 px-4 disabled:opacity-40"
            >
              {deleting === lot.id ? "Deleting…" : "Delete"}
            </button>
          </div>
        </div>
      ))}
    </div>
  )
}

// ─── Lot edit ─────────────────────────────────────────────────────────────────

function TabletLotEdit({ lot, allLots, auctionId, entryDir, onDone, onNavigate }: {
  lot: Lot | null
  allLots: Lot[]
  auctionId: string
  entryDir?: "next" | "prev" | null
  onDone: () => void
  onNavigate: (id: string, dir: "next" | "prev") => void
}) {
  // Sorted list matches the manage-lots sort order
  const sortedLots = useMemo(() => [...allLots].sort((a, b) =>
    (a.barcode ?? "").localeCompare(b.barcode ?? "", undefined, { numeric: true })
  ), [allLots])

  const currentIdx = sortedLots.findIndex(l => l.id === lot?.id)
  const prevLot    = currentIdx > 0 ? sortedLots[currentIdx - 1] : null
  const nextLot    = currentIdx < sortedLots.length - 1 ? sortedLots[currentIdx + 1] : null
  const [pending, start] = useTransition()
  const [saved, setSaved] = useState(false)
  const [imageKeys, setImageKeys] = useState<string[]>(lot?.imageUrls ?? [])
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({})
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const photoRef = useRef<HTMLInputElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const scrollRef  = useRef<HTMLDivElement>(null)

  // Slide-in animation on mount
  useEffect(() => {
    const el = contentRef.current
    if (!el) return
    const startX = entryDir === "next" ? "60px" : entryDir === "prev" ? "-60px" : "0"
    el.style.transform = `translateX(${startX})`
    el.style.opacity = "0"
    requestAnimationFrame(() => {
      el.style.transition = "transform 220ms cubic-bezier(0.25,0.46,0.45,0.94), opacity 180ms ease"
      el.style.transform = "translateX(0)"
      el.style.opacity = "1"
    })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function navigate(id: string, dir: "next" | "prev") {
    const el = contentRef.current
    if (!el) { onNavigate(id, dir); return }
    const endX = dir === "next" ? "-60px" : "60px"
    el.style.transition = "transform 180ms cubic-bezier(0.55,0,1,0.45), opacity 160ms ease"
    el.style.transform = `translateX(${endX})`
    el.style.opacity = "0"
    setTimeout(() => onNavigate(id, dir), 185)
  }

  const [titleVal, setTitleVal] = useState(lot?.title ?? "")
  // Controlled so the shared identity warnings can react as the value is typed.
  const [vendorVal,  setVendorVal]  = useState(lot?.vendor ?? "")
  const [toteVal,    setToteVal]    = useState(lot?.tote ?? "")
  const [receiptVal, setReceiptVal] = useState(lot?.receipt ?? "")

  // Condition — item condition + optional separate box/packaging condition
  const initCond = parseCondition(lot?.condition)
  const [cond1, setCond1] = useState(initCond.cond1)
  const [cond2, setCond2] = useState(initCond.cond2)
  const [boxOn,           setBoxOn]           = useState(initCond.boxOn)
  const [boxPrefixMode,   setBoxPrefixMode]   = useState<BoxPrefixMode>(initCond.boxPrefixMode)
  const [boxCustomPrefix, setBoxCustomPrefix] = useState(initCond.boxCustomPrefix)
  const [boxCond1,        setBoxCond1]        = useState(initCond.boxCond1)
  const [boxCond2,        setBoxCond2]        = useState(initCond.boxCond2)
  const boxWordings = useConditionWordings()
  const condValue = buildCondition({ cond1, cond2, boxOn, boxPrefixMode, boxCustomPrefix, boxCond1, boxCond2 })

  // Parcel
  const [parcel, setParcel] = useState(lot?.notes ?? "")

  // Excluded from AI — for a cataloguer who decides part-way through to write this
  // lot themselves. ⚠ Held in state and always written into the FormData below:
  // extractLotData reads `formData.get("aiExcluded") === "true"`, so a form that
  // omits the field silently saves FALSE. Before this existed, every save from the
  // tablet quietly un-excluded the lot.
  const [aiExcluded, setAiExcluded] = useState(lot?.aiExcluded ?? false)

  // Category
  const [mainCat, setMainCat] = useState(lot?.category ?? "")
  const [subCat,  setSubCat]  = useState(lot?.subCategory ?? "")
  const [brand,   setBrand]   = useState(lot?.brand ?? "")
  const categoryMap = useCategoryMap()
  const mainCatList = Object.keys(categoryMap)
  const subCatList  = mainCat ? (categoryMap[mainCat] ?? []) : []

  // Load signed photo URLs
  useEffect(() => {
    if (!lot || imageKeys.length === 0) return
    const missing = imageKeys.filter(k => !signedUrls[k])
    if (missing.length === 0) return
    Promise.all(
      missing.map(async key => {
        const res = await fetch(`/api/catalogue/signed-url?key=${encodeURIComponent(key)}`)
        const { url } = await res.json()
        return [key, url] as [string, string]
      })
    ).then(results =>
      setSignedUrls(prev => ({ ...prev, ...Object.fromEntries(results) }))
    )
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imageKeys])

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file || !lot) return
    e.target.value = ""
    setUploadingPhoto(true)
    try {
      const fd = new FormData()
      fd.set("photo", file)
      const res = await uploadLotPhoto(lot.id, auctionId, fd)
      if (res.ok) setImageKeys(res.imageUrls)
      else alert(`Photo upload failed: ${res.error}`)
    } finally { setUploadingPhoto(false) }
  }

  async function handlePhotoDelete(key: string) {
    if (!lot || !confirm("Remove this photo?")) return
    const updated = await deleteLotPhoto(lot.id, auctionId, key)
    setImageKeys(updated)
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!lot) return
    const fd = new FormData(e.currentTarget)
    // Override condition and notes (parcel) since they're managed via state
    fd.set("condition", condValue)
    fd.set("notes", parcel)
    fd.set("category", mainCat)
    fd.set("subCategory", subCat)
    fd.set("brand", brand)
    fd.set("aiExcluded", aiExcluded ? "true" : "false")
    start(async () => {
      await updateLot(lot.id, auctionId, fd)
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    })
  }

  if (!lot) return null

  return (
    <div ref={scrollRef} className="pb-8">
      {/* Sticky nav bar: Back · counter · Prev · Next */}
      <div className="sticky top-0 z-10 flex items-center gap-2 px-4 py-3 bg-gray-50 dark:bg-[#141416] border-b border-gray-200 dark:border-gray-800">
        <button
          onClick={onDone}
          style={{ touchAction: "manipulation" }}
          className="text-[#2AB4A6] text-sm font-medium py-2 pr-3 flex-shrink-0"
        >
          ← Back
        </button>
        <span className="text-xs text-gray-600 flex-1 text-center">
          {currentIdx + 1} / {sortedLots.length}
        </span>
        <button
          type="button"
          onClick={() => prevLot && navigate(prevLot.id, "prev")}
          disabled={!prevLot}
          style={{ touchAction: "manipulation" }}
          className="px-4 py-2.5 rounded-xl border border-gray-300 dark:border-gray-700 text-gray-700 dark:text-gray-300 text-sm font-semibold disabled:opacity-25 active:bg-gray-100 dark:active:bg-[#2C2C2E] flex-shrink-0"
        >
          ← Prev
        </button>
        <button
          type="button"
          onClick={() => nextLot && navigate(nextLot.id, "next")}
          disabled={!nextLot}
          style={{ touchAction: "manipulation", ...(nextLot ? { background: ACCENT, color: "#1C1C1E" } : {}) }}
          className={`px-4 py-2.5 rounded-xl text-sm font-semibold disabled:opacity-25 flex-shrink-0 ${nextLot ? "" : "bg-gray-100 dark:bg-[#2C2C2E] text-gray-500"}`}
        >
          Next →
        </button>
      </div>

      {/* Animated content */}
      <div ref={contentRef} className="p-4 pt-5">

      {/* Form */}
      <form onSubmit={handleSubmit} className="space-y-4">

        {/* Title */}
        <div>
          <label className={lbl}>Title</label>
          <input
            name="title"
            value={titleVal}
            onChange={e => setTitleVal(e.target.value)}
            className={inp}
          />
        </div>

        {/* Lot number / barcode */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={lbl}>Barcode</label>
            <input name="barcode" defaultValue={lot.barcode ?? ""} className={`${inp} font-mono`} />
          </div>
        </div>

        {/* Vendor / Tote / Receipt
            ⚠ These are the boxes someone uses to CORRECT a wrong vendor, and until 2026-09-08 they
            had no character cap, no length warning and no format check at all — less validation
            than the wizard that created the lot. Same shared rule as the wizard now
            (lib/lot-identity.ts): always 7 characters, fixed leading letter, warned not blocked. */}
        <div>
          <label className={lbl}>Vendor</label>
          <input name="vendor" value={vendorVal} onChange={e => setVendorVal(e.target.value)}
            onFocus={e => e.target.select()} maxLength={7} autoCapitalize="characters" className={inp} />
          {identityWarning("vendor", vendorVal) && (
            <p className="text-sm text-amber-600 dark:text-amber-400 mt-1">⚠ {identityWarning("vendor", vendorVal)}</p>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={lbl}>Tote</label>
            <input name="tote" value={toteVal} onChange={e => setToteVal(e.target.value)}
              onFocus={e => e.target.select()} maxLength={7} autoCapitalize="characters" className={`${inp} font-mono`} />
            {identityWarning("tote", toteVal) && (
              <p className="text-sm text-amber-600 dark:text-amber-400 mt-1">⚠ {identityWarning("tote", toteVal)}</p>
            )}
          </div>
          <div>
            <label className={lbl}>Receipt</label>
            <input name="receipt" value={receiptVal} onChange={e => setReceiptVal(e.target.value)}
              onFocus={e => e.target.select()} maxLength={7} autoCapitalize="characters" className={inp} />
            {identityWarning("receipt", receiptVal) && (
              <p className="text-sm text-amber-600 dark:text-amber-400 mt-1">⚠ {identityWarning("receipt", receiptVal)}</p>
            )}
          </div>
        </div>

        {/* Key Points */}
        <div>
          <label className={lbl}>Key Points</label>
          <textarea
            name="keyPoints"
            defaultValue={lot.keyPoints}
            rows={4}
            className={`${inp} resize-none`}
          />
        </div>
        {/* Exclude from AI — sits with the Description because that is what it governs. */}
        <div>
          <button
            type="button"
            onClick={() => setAiExcluded(v => !v)}
            style={{ touchAction: "manipulation" }}
            className={`w-full flex items-center gap-3 rounded-xl border px-4 py-4 text-left transition-colors ${
              aiExcluded ? "border-amber-500 bg-amber-100 dark:bg-amber-500/15" : "border-gray-300 dark:border-gray-700 bg-gray-100 dark:bg-[#2C2C2E]"
            }`}
          >
            <span className={`flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-md border-2 text-sm font-bold ${
              aiExcluded ? "border-amber-500 bg-amber-500 text-[#1C1C1E]" : "border-gray-300 dark:border-gray-600 text-transparent"
            }`}>✓</span>
            <span className="min-w-0">
              <span className={`block text-base font-semibold ${aiExcluded ? "text-amber-600 dark:text-amber-400" : "text-gray-700 dark:text-gray-300"}`}>
                Exclude from AI
              </span>
              <span className="block text-sm text-gray-500">
                {aiExcluded
                  ? "You are writing this description yourself — the AI will skip this lot."
                  : "The AI will write this lot's description."}
              </span>
            </span>
          </button>
        </div>

        {/* Description */}
        <div>
          <label className={lbl}>Description</label>
          <textarea
            name="description"
            defaultValue={lot.description}
            rows={4}
            className={`${inp} resize-none`}
          />
        </div>

        {/* Estimate */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={lbl}>Est. Low £</label>
            <input name="estimateLow" defaultValue={lot.estimateLow ?? ""} type="number" className={inp} />
          </div>
          <div>
            <label className={lbl}>Est. High £</label>
            <input name="estimateHigh" defaultValue={lot.estimateHigh ?? ""} type="number" className={inp} />
          </div>
        </div>

        {/* Reserve — the same field the desktop lot editor has (Jordan, 2026-09-03: "I just need
            the reserve option when clicking on a lot" on the tablet). Locking Check lists the
            lots carrying one as a reminder to type it into BC. */}
        <div>
          <label className={lbl}>Reserve £</label>
          <input name="reserve" defaultValue={lot.reserve ?? ""} type="number" min="0" className={inp} />
        </div>

        {/* Category */}
        <div>
          <label className={lbl}>Category</label>
          <select
            value={mainCat}
            onChange={e => { setMainCat(e.target.value); setSubCat("") }}
            className={inp}
          >
            <option value="">— Select —</option>
            {mainCatList.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>

        {mainCat && subCatList.length > 0 && (
          <div>
            <label className={lbl}>Sub-Category</label>
            <select
              value={subCat}
              onChange={e => setSubCat(e.target.value)}
              className={inp}
            >
              <option value="">— Select —</option>
              {subCatList.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        )}

        {/* Brand */}
        <div>
          <label className={lbl}>Brand</label>
          <input
            value={brand}
            onChange={e => setBrand(e.target.value)}
            list="tablet-brands"
            className={inp}
            placeholder="Search brand…"
          />
          <datalist id="tablet-brands">
            {BRANDS_LIST.map(b => <option key={b} value={b} />)}
          </datalist>
        </div>

        {/* Condition */}
        <div>
          <label className={lbl}>Condition</label>
          <div className="grid grid-cols-2 gap-2">
            <select value={cond1} onChange={e => setCond1(e.target.value)} className={inp}>
              <option value="">—</option>
              {CONDITIONS.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
            <select value={cond2} onChange={e => setCond2(e.target.value)} className={inp}>
              <option value="">— to —</option>
              {CONDITIONS.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          {condValue && (
            <p className="text-sm text-[#2AB4A6] mt-2 px-1">Condition: {condValue}</p>
          )}

          {/* Optional separate box / packaging condition */}
          <div className="mt-3 pt-3 border-t border-gray-200 dark:border-gray-800">
            <label className="flex items-center gap-2 cursor-pointer select-none" style={{ touchAction: "manipulation" }}>
              <input type="checkbox" checked={boxOn} onChange={e => setBoxOn(e.target.checked)} className="w-5 h-5 accent-[#2AB4A6]" />
              <span className={lbl} style={{ margin: 0 }}>Separate box / packaging condition</span>
            </label>
            {boxOn && (
              <div className="mt-2 space-y-2">
                <div className="grid grid-cols-3 gap-2">
                  <select value={boxPrefixMode} onChange={e => setBoxPrefixMode(e.target.value as BoxPrefixMode)} className={inp}>
                    {boxWordings.map(w => <option key={w} value={w}>{w}</option>)}
                    <option value="custom">Custom…</option>
                  </select>
                  {boxPrefixMode === "custom" && (
                    <input value={boxCustomPrefix} onChange={e => setBoxCustomPrefix(e.target.value)}
                      placeholder="e.g. Inner tray is" className={`${inp} col-span-2`} />
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select value={boxCond1} onChange={e => setBoxCond1(e.target.value)} className={inp}>
                    <option value="">—</option>
                    {CONDITIONS.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                  <select value={boxCond2} onChange={e => setBoxCond2(e.target.value)} className={inp}>
                    <option value="">— to —</option>
                    {CONDITIONS.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Parcel size */}
        <div>
          <label className={lbl}>Parcel Size</label>
          <div className="flex flex-wrap gap-2">
            {PARCEL_OPTIONS.map(opt => (
              <button
                key={opt}
                type="button"
                onClick={() => setParcel(v => v === opt ? "" : opt)}
                className={`px-4 py-3 rounded-xl text-sm font-medium transition-colors border ${
                  parcel === opt ? "" : "bg-gray-100 dark:bg-[#2C2C2E] text-gray-700 dark:text-gray-300 border-gray-300 dark:border-gray-700"
                }`}
                style={{ touchAction: "manipulation",
                  ...(parcel === opt ? { background: ACCENT, color: "#1C1C1E", borderColor: ACCENT } : {}),
                }}
              >
                {opt}
              </button>
            ))}
          </div>
        </div>

        {/* Status */}
        <div>
          <label className={lbl}>Status</label>
          <select name="status" defaultValue={lot.status} className={inp}>
            {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>

        {/* Save */}
        <div className="pt-2">
          <button
            type="submit"
            disabled={pending}
            className="w-full py-4 rounded-xl font-bold text-base transition-colors disabled:opacity-50"
            style={{ background: ACCENT, color: "#1C1C1E", touchAction: "manipulation" }}
          >
            {pending ? "Saving…" : saved ? "✓ Saved" : "Save Changes"}
          </button>
        </div>

      </form>

      {/* Photos — at bottom so they don't push the form fields down */}
      <div className="bg-white dark:bg-[#1C1C1E] border border-gray-300 dark:border-gray-700 rounded-2xl p-4 mt-5">
        <p className={lbl}>Photos {imageKeys.length > 0 && <span className="text-[#2AB4A6]">({imageKeys.length})</span>}</p>
        <input
          ref={photoRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={handlePhotoUpload}
        />
        <button
          type="button"
          onClick={() => photoRef.current?.click()}
          disabled={uploadingPhoto}
          style={{ touchAction: "manipulation" }}
          className="w-full py-4 rounded-xl border-2 border-dashed border-gray-300 dark:border-gray-600 hover:border-[#2AB4A6] text-gray-600 dark:text-gray-400 hover:text-[#2AB4A6] transition-colors flex items-center justify-center gap-2 mb-3 disabled:opacity-50"
        >
          <span className="text-2xl">📷</span>
          <span className="font-medium">{uploadingPhoto ? "Uploading…" : "Take / add photo"}</span>
        </button>

        {imageKeys.length > 0 && (
          <div className="grid grid-cols-2 gap-3">
            {imageKeys.map((key, i) => (
              <div key={key} className="relative aspect-square">
                {signedUrls[key] ? (
                  <img
                    src={signedUrls[key]}
                    alt={`Photo ${i + 1}`}
                    className="w-full h-full object-cover rounded-xl border border-gray-300 dark:border-gray-700"
                  />
                ) : (
                  <div className="w-full h-full rounded-xl border border-gray-300 dark:border-gray-700 bg-gray-100 dark:bg-[#2C2C2E] flex items-center justify-center">
                    <span className="text-gray-600 text-sm">Loading…</span>
                  </div>
                )}
                <button
                  onClick={() => handlePhotoDelete(key)}
                  style={{ touchAction: "manipulation" }}
                  className="absolute -top-2 -right-2 w-9 h-9 bg-red-600 rounded-full text-white text-base flex items-center justify-center"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
      </div>{/* end animated content */}
    </div>
  )
}
