// Goods In → a receipt → "Send to a BC test environment" (Jack, 2026-11-10: "can we test making a receipt
// and tote on the hub and giving it back to BC"). SERVER ONLY.
//
// The FIRST time Goods In writes to Business Central — a deliberate exception to "Goods In never touches BC"
// (RULES.md → Goods In). It began test-only; since 2026-11-16 the PRODUCTION Hub writes to live BC (the guard
// is below). What it writes, and why it is shaped like this, comes from BC's own AL source (IT Tools → BC Source):
//
//   1. the receipt      → api/evo/mob/v2.0  receiptHeaders  (page 76300, table EVA_ReceiptHeader)
//   2. each tote/pallet → api/evo/mob/v2.0  totes           (page 76316, table EVA_Tote)
//   3. the link         → api/vectis/whse/v2.0 receiptTotes (page 58000 in Vectis's own "Webservices -
//                         PTE", table EVA_TOT_ReceiptTote — what the Hub's BC copy reads back)
//
//   • BC keeps a number it is SENT (EVA_ReceiptHeader / EVA_Tote OnInsert only take the next from BC's
//     own series when the number is blank), so the Hub's R… and T… numbers are sent as they are. Both
//     systems handing out the same series will clash one day — that is one of the things this test is
//     for, and a decision for after it.
//   • BC refuses a receipt-tote link whose receipt has no vendor number (EVA_TOT_ReceiptTote OnInsert:
//     TestField(EVA_VendorNo)), so a receipt with none is refused here before anything is sent.
//   • Every step LOOKS FIRST and only creates what BC doesn't already have, so pressing it again after a
//     failure carries on rather than tripping over what the first press made.
//   • ⚠ But a number BC already uses for something ELSE is a clash, not "already sent": a receipt with that
//     number for a different vendor stops everything, and a tote BC holds on another receipt is never
//     linked to this one. Silently attaching to someone else's record is the one outcome this must not have.
//
// ⚠⚠ The guard: nothing is sent unless BC_WRITE_ENVIRONMENT is set, and the live environment
// (LIVE_ENVIRONMENTS, hard-coded here) only ever from the PRODUCTION Hub, with a typed confirmation — see
// bcWriteIsLive / bcLiveRefusal below. It is a separate setting from BC_ENVIRONMENT (which every read in
// the Hub uses), so turning this on never moves the Hub's reads.
// It began as "the name must contain sandbox"; the first real press found Vectis's sandbox doesn't have
// Evosoft's EvoMobile pages at all, so Jack chose the copy of production (Production_Copy_20260622),
// which has every extension live has.
// ⚠ It signs in as the PERSON pressing it (their own BC sign-in, getBCToken) — BC records them as the
// one who made the records. Never the background sign-in (that is Jordan's, for reads).

import { htmlToText } from "@/lib/html-text"

const API_HOST = "https://api.businesscentral.dynamics.com/v2.0"
const EVO_MOB = "api/evo/mob/v2.0"
const VECTIS_WHSE = "api/vectis/whse/v2.0"
const TIMEOUT_MS = 30_000

/** BC's LIVE environment(s). BC environment names are case-insensitive. ⚠ Never take this list from a setting. */
const LIVE_ENVIRONMENTS = ["production"]

const isLive = (env: string) => LIVE_ENVIRONMENTS.includes(env.trim().toLowerCase())

// ⚠⚠ LIVE BC — from the PRODUCTION Hub only (Jack, 2026-11-16: "when it goes to main i need it to go to
// production BC same with the receipt creation in warehouse"). BC_WRITE_ENVIRONMENT may name the live
// environment ONLY when this Hub is the production site: RAILWAY_ENVIRONMENT_NAME exactly "production". It's
// an allowlist, so staging, sandbox, a dev machine or a missing name can never write to live BC; they stay on
// a copy or a sandbox. Every live write also needs the person's typed confirmation, checked on the server on
// EVERY call (bcLiveRefusal), not just the first. Unsetting BC_WRITE_ENVIRONMENT on Railway switches it off.
const LIVE_HUB_SITE = "production"

const hubSite = () => (process.env.RAILWAY_ENVIRONMENT_NAME ?? "").trim().toLowerCase()

/** The BC environment writes go to, or null when they are switched off (or it names live BC on a Hub other
 *  than production). */
export function bcSandboxEnvironment(): string | null {
  const env = (process.env.BC_WRITE_ENVIRONMENT ?? "").trim()
  if (!env) return null
  if (isLive(env) && hubSite() !== LIVE_HUB_SITE) return null
  return env
}

/** Whether writes from this server go to LIVE Business Central (only ever true on the production Hub). */
export function bcWriteIsLive(): boolean {
  const env = (process.env.BC_WRITE_ENVIRONMENT ?? "").trim()
  return !!env && isLive(env) && hubSite() === LIVE_HUB_SITE
}

/** Whether this server has the send set up at all. Unset → the panels aren't shown. */
export function bcSandboxConfigured(): boolean {
  return !!(process.env.BC_WRITE_ENVIRONMENT ?? "").trim()
}

/** Why the send can't run here, in words for the screen — or null when it can. */
export function bcSandboxOffReason(): string | null {
  const env = (process.env.BC_WRITE_ENVIRONMENT ?? "").trim()
  if (!env) return "Switched off: BC_WRITE_ENVIRONMENT isn't set on this server."
  if (isLive(env) && hubSite() !== LIVE_HUB_SITE) return `Switched off: BC_WRITE_ENVIRONMENT is "${env}", the LIVE environment — only the production Hub writes to live BC. Set it to a copy or a sandbox here.`
  if (!process.env.BC_TENANT_ID) return "Switched off: BC_TENANT_ID isn't set on this server."
  return null
}

/** What the person typed to confirm a LIVE send, and what they were asked to type. */
export type LiveConfirm = { typed: string; expected: string }

/**
 * For LIVE BC only: may this write go? A reason when not; null when it may. Always null on a copy or sandbox.
 * A receipt's own send must be confirmed with its number (receiptId); a batch of lots with how many there are.
 * It is a deliberate-act check, not a password: it stops a screen opened before live sending was switched on,
 * or a stray press, from writing to live BC unasked.
 */
export function bcLiveRefusal(confirm: unknown, receiptId?: string): string | null {
  if (!bcWriteIsLive()) return null
  const c = (confirm ?? {}) as { typed?: unknown; expected?: unknown }
  const typed = String(c.typed ?? "").trim().toUpperCase()
  const expected = String(c.expected ?? "").trim().toUpperCase()
  if (receiptId ? expected !== receiptId.trim().toUpperCase() : !/^[1-9]\d{0,5}$/.test(expected)) {
    return "This writes to LIVE Business Central and needs confirming on the screen first — open the panel again."
  }
  if (typed !== expected) return `This writes to LIVE Business Central — type ${expected} in the box to confirm.`
  return null
}

/** One line of what happened, for the screen. */
export type BcStep = {
  /** e.g. "Receipt R010627", "Tote T028414", "Link T028414 → R010627". */
  what: string
  /** "made" = created in BC now · "there" = BC already had it, nothing sent · "failed". */
  outcome: "made" | "there" | "failed"
  /** BC's own words on a failure; otherwise a short note (e.g. the number BC holds it under). */
  detail: string
}

type Json = Record<string, unknown>

class BcCallError extends Error {}

function rootFor(apiPath: string, environment: string): string {
  return `${API_HOST}/${process.env.BC_TENANT_ID ?? ""}/${encodeURIComponent(environment)}/${apiPath}/`
}

const quote = (v: string) => `'${v.replace(/'/g, "''")}'`

/** BC's own error message out of an error body ({ error: { code, message } }), else the raw text. */
function bcMessage(status: number, text: string): string {
  try {
    const j = JSON.parse(text) as { error?: { code?: string; message?: string } }
    const m = j?.error?.message?.trim()
    if (m) return m.slice(0, 600)
  } catch { /* not JSON */ }
  return `Business Central answered ${status}${text ? `: ${text.slice(0, 300)}` : ""}`
}

async function call(token: string, method: "GET" | "POST" | "PATCH", url: string, body?: Json, extraHeaders?: Record<string, string>): Promise<Json> {
  let res: Response
  try {
    res = await fetch(url, {
      method,
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(extraHeaders ?? {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch (e) {
    const name = (e as { name?: string })?.name
    throw new BcCallError(name === "TimeoutError" || name === "AbortError"
      ? `Business Central didn't answer within ${TIMEOUT_MS / 1000} seconds.`
      : "Couldn't reach Business Central.")
  }
  const text = await res.text()
  if (!res.ok) throw new BcCallError(bcMessage(res.status, text))
  try { return text ? (JSON.parse(text) as Json) : {} } catch { return {} }
}

// Company ids are per API root and per environment.
const companyIds = new Map<string, string>()

async function companyRoot(token: string, apiPath: string, environment: string): Promise<string> {
  const root = rootFor(apiPath, environment)
  let id = companyIds.get(root)
  if (!id) {
    const json = await call(token, "GET", `${root}companies`)
    const companies = (json.value as { id: string; name: string }[] | undefined) ?? []
    const wanted = (process.env.BC_COMPANY ?? "Vectis").trim().toLowerCase()
    const company = companies.find(c => c.name?.trim().toLowerCase() === wanted)
    if (!company) {
      throw new BcCallError(`The company "${process.env.BC_COMPANY ?? "Vectis"}" isn't in the ${environment} environment (it has: ${companies.map(c => c.name).join(", ") || "none"}).`)
    }
    id = company.id
    companyIds.set(root, id)
  }
  return `${root}companies(${id})/`
}

/** The ODataV4 (published web services) root for this environment — Receipt_Lines_Excel lives here. */
function odataRoot(environment: string): string {
  const company = (process.env.BC_COMPANY ?? "Vectis").replace(/'/g, "''")
  return `${API_HOST}/${process.env.BC_TENANT_ID ?? ""}/${encodeURIComponent(environment)}/ODataV4/Company('${encodeURIComponent(company)}')/`
}

async function findFirst(token: string, base: string, entitySet: string, filter: string): Promise<Json | null> {
  const json = await call(token, "GET", `${base}${entitySet}?$filter=${encodeURIComponent(filter)}&$top=1`)
  const rows = (json.value as Json[] | undefined) ?? []
  return rows[0] ?? null
}

const failed = (what: string, e: unknown): BcStep => ({
  what,
  outcome: "failed",
  detail: e instanceof BcCallError ? e.message : String((e as { message?: string })?.message ?? e).slice(0, 300),
})

/**
 * BC answers "No HTTP resource was found" when an API page isn't in that environment at all — the
 * extension isn't installed there, or is an older version than the source in IT Tools → BC Source.
 * Then the most useful thing to show is what the address DOES have: its service document lists every
 * entity set on that publisher/group/version.
 */
async function failedWithRoute(token: string, environment: string, apiPath: string, entitySet: string, what: string, e: unknown): Promise<BcStep> {
  const step = failed(what, e)
  if (!/no http resource was found/i.test(step.detail)) return step
  let have = ""
  try {
    const json = await call(token, "GET", rootFor(apiPath, environment))
    const names = ((json.value as { name?: string }[] | undefined) ?? []).map(v => v.name).filter(Boolean) as string[]
    have = names.length ? `It has: ${names.sort().join(", ")}.` : "It lists nothing there."
  } catch (e2) {
    have = `Couldn't list what it has there (${failed("", e2).detail}).`
  }
  return {
    what,
    outcome: "failed",
    detail: `The ${environment} environment has no "${entitySet}" at ${apiPath} — the extension that provides it isn't installed there, or is an older version. ${have}`,
  }
}

/** Step 1: the receipt itself. BC fills in the vendor's name and contact details from the vendor number. */
export async function sendReceiptHeader(token: string, environment: string, receipt: { id: string; vendorNo: string }): Promise<BcStep> {
  const what = `Receipt ${receipt.id}`
  try {
    const base = await companyRoot(token, EVO_MOB, environment)
    const there = await findFirst(token, base, "receiptHeaders", `no eq ${quote(receipt.id)}`)
    if (there) {
      const vendor = String(there.vendorNo ?? "").trim()
      // The same number for a DIFFERENT customer is a numbering clash, not "already sent": attaching this
      // receipt's totes to it would put them on someone else's receipt. Stop and say so.
      if (vendor && vendor !== receipt.vendorNo) {
        return { what, outcome: "failed", detail: `BC already has a receipt ${receipt.id} for a different vendor (${vendor}, not ${receipt.vendorNo}) — the Hub's and BC's receipt numbers clash, so nothing more was sent.` }
      }
      return { what, outcome: "there", detail: "BC already has it (same vendor) — nothing sent." }
    }
    const made = await call(token, "POST", `${base}receiptHeaders`, { no: receipt.id, vendorNo: receipt.vendorNo })
    const no = String(made.no ?? receipt.id)
    return { what, outcome: "made", detail: no === receipt.id ? `Made in BC for vendor ${receipt.vendorNo}.` : `BC made it as ${no}.` }
  } catch (e) {
    return failedWithRoute(token, environment, EVO_MOB, "receiptHeaders", what, e)
  }
}

/** Steps 2 and 3 for one tote or pallet: the tote record, then its line on the receipt. */
export async function sendContainer(
  token: string,
  environment: string,
  receiptId: string,
  container: { id: string; category: string | null; description: string | null },
): Promise<BcStep[]> {
  const steps: BcStep[] = []
  const toteWhat = `Tote ${container.id}`
  const linkWhat = `Link ${container.id} → ${receiptId}`
  // The Hub keeps "CATEGORY / SUBCATEGORY" in one field (lib/goods-in/bc-mirror.ts joins BC's two the same way).
  const [category, subCategory, subCategory2] = (container.category ?? "").split(" / ").map(s => s.trim()).filter(Boolean)
  const contents = (container.description ?? "").trim()

  try {
    const mob = await companyRoot(token, EVO_MOB, environment)
    const there = await findFirst(token, mob, "totes", `no eq ${quote(container.id)}`)
    if (there) {
      // A tote BC already holds on ANOTHER receipt is a numbering clash — never link it to this one too.
      const whse = await companyRoot(token, VECTIS_WHSE, environment)
      const elsewhere = await findFirst(token, whse, "receiptTotes", `evaTOTToteNo eq ${quote(container.id)} and evaTOTReceiptNo ne ${quote(receiptId)}`)
      if (elsewhere) {
        steps.push({ what: toteWhat, outcome: "failed", detail: `BC already has tote ${container.id} on receipt ${String(elsewhere.evaTOTReceiptNo ?? "?")} — the Hub's and BC's tote numbers clash, so it wasn't linked here.` })
        return steps
      }
      steps.push({ what: toteWhat, outcome: "there", detail: "BC already has this tote — nothing sent." })
    } else {
      // EVA_Tote.EVA_Description is Text[80].
      const description = (contents || container.category || container.id).slice(0, 80)
      await call(token, "POST", `${mob}totes`, { no: container.id, description })
      steps.push({ what: toteWhat, outcome: "made", detail: "Made in BC." })
    }
  } catch (e) {
    steps.push(await failedWithRoute(token, environment, EVO_MOB, "totes", toteWhat, e))
    return steps // no tote, no link
  }

  try {
    const whse = await companyRoot(token, VECTIS_WHSE, environment)
    const link = await findFirst(token, whse, "receiptTotes", `evaTOTReceiptNo eq ${quote(receiptId)} and evaTOTToteNo eq ${quote(container.id)}`)
    if (link) {
      steps.push({ what: linkWhat, outcome: "there", detail: `BC already has it as line ${String(link.evaTOTLineNo ?? "?")}.` })
      return steps
    }
    // Next line number on this receipt, BC's usual steps of 10000.
    const json = await call(token, "GET", `${whse}receiptTotes?$filter=${encodeURIComponent(`evaTOTReceiptNo eq ${quote(receiptId)}`)}&$select=evaTOTLineNo`)
    const lines = ((json.value as { evaTOTLineNo?: number }[] | undefined) ?? []).map(r => Number(r.evaTOTLineNo) || 0)
    const lineNo = (lines.length ? Math.max(...lines) : 0) + 10000
    const body: Json = { evaTOTReceiptNo: receiptId, evaTOTLineNo: lineNo, evaTOTToteNo: container.id }
    if (category) body.evaTOTArticleCategory = category
    if (subCategory) body.evaTOTArticleSubcategory = subCategory
    if (subCategory2) body.evaTOTArticleSubcategory2 = subCategory2
    if (contents) body.evaTOTContentsDescription = contents
    await call(token, "POST", `${whse}receiptTotes`, body)
    steps.push({ what: linkWhat, outcome: "made", detail: `Line ${lineNo} on the receipt.` })
  } catch (e) {
    steps.push(await failedWithRoute(token, environment, VECTIS_WHSE, "receiptTotes", linkWhat, e))
  }
  return steps
}

// ── Lots → BC receipt lines (Jack, 2026-11-10: "we just want to get the auction lines / receipt lines back
// into BC; if we could assign them to the sale too that would be great, if not just onto the receipt") ──
//
// One lot = one EVA_ReceiptLine, read off BC's own AL source:
//   1. Look first — by INTERNAL BARCODE on the Receipt_Lines_Excel web service (page 75021 + Vectis's
//      PTE_InternalBarcode and the carriage-costs size): BC already holding the barcode means "there",
//      nothing sent. Then a line left over from an earlier press that made the line but couldn't set its
//      barcode (same receipt, same short description, no barcode) is picked up and finished, never doubled.
//   2. Create — POST api/evo/mob/v2.0 receiptLines (page 76301) with receiptNo and shortDescription ONLY.
//      BC's InitLine gives the article number and the UniqueID (R009081-3) and copies the vendor and contact
//      from the receipt — but only when the line is SAVED, after every field sent has been set. Other
//      fields' OnValidate code needs the line to exist already, and each one sent on the create was refused:
//        ⚠ category — its OnValidate does TestField(EVA_VendorNo), and the vendor isn't on the line until
//          it's saved: "Vendor No. must have a value in Receipt Line: … Article No.=0" (first press,
//          2026-11-11). Sending vendorNo too doesn't help: an API page sets fields in PAGE order.
//        ⚠ tote — its OnValidate moves the line to the tote's location and calls Rec.Modify(true) (table
//          75002 line 339): "The Receipt Line does not exist … Article No.='0'" (second press).
//        ⚠ estimates touch the sale's auction lines, and the description is stored under the line's
//          SystemId/UniqueID — both blank before the line is saved.
//   3. Details — PATCH the same API page (keyed on systemId): category, subcategory, tote, estimates and
//      catalogueDescription (HTML — BC keeps it as EVA_DescriptionHtml). BC sets them in page order:
//      category before subcategory (a new category clears it first), high estimate before low.
//      3b. The sale — auctionNo ("Sales Allocation" in BC) in a PATCH of its own, so a sale BC won't take
//      leaves the lot on the receipt and carries on; the screen says the sale wasn't set.
//      3c. Cleared For Sale — clearedForSale = true in ANOTHER PATCH of its own, sent whether or not BC took
//      the sale (Jack, 2026-11-12: "i need the lots to come down as cleared for sale"). Same order as BC's
//      own Catalog From Auction (table ext 76141: Validate EVA_AuctionNo, then Validate EVA_ClearedForSale
//      true). Ticking it validates EVA_ApprovedForSale = Yes (table 75002 field 62 → 140), which is what
//      BC's Create Auction reads to put a receipt line on the sale's auction lines (codeunit 75079).
//      ⚠ Never put it back in the sale's PATCH: one PATCH is one BC transaction, and the BC test copy
//      (Production_Copy_20260622) refuses the newer sales — the first version did that, and every lot
//      came down with neither the sale nor the tick.
//      A line BC already has on this receipt (step 1) gets the tick too if it hasn't got it, so pressing
//      again fixes lots sent before this; nothing else on it is touched.
//   4. Finish — that API has no barcode or size, so they are PATCHed onto the same line through
//      Receipt_Lines_Excel (page 75021 allows edits, not inserts). BC refuses a barcode that is already on
//      another line (PTE_InternalBarcode's OnValidate inserts it into PTE_PrePrintedBarcode).
// Nothing is written back to the Hub: the UniqueID only shows on screen (BC Match is the one way a
// UniqueID reaches a Hub lot — RULES.md).

/** A Hub lot as it goes to BC. */
export type LotForBc = {
  barcode: string | null
  title: string
  description: string
  estimateLow: number | null
  estimateHigh: number | null
  /** Parcel size as the Hub keeps it (CatalogueLot.notes): Small / Medium / Large / Contact / Collection Only. */
  size: string | null
  category: string | null
  subCategory: string | null
  tote: string | null
  /** The sale's code (CatalogueAuction.code) — BC's Sales Allocation. */
  saleCode: string | null
}

/** BC's EVA_RecLineSizeClassification names (base enum + "Vectis - Carriage Costs"). Unknown → not sent. */
export function bcSizeFor(size: string | null): string | null {
  const s = (size ?? "").trim().toLowerCase()
  if (!s) return null
  if (s === "small") return "Small"
  if (s === "medium") return "Medium"
  if (s === "large") return "Large"
  if (s === "contact") return "Contact"
  if (s === "collect" || s.startsWith("collection")) return "Collect"
  return null
}

/** The Hub's plain-text description as the HTML BC keeps: a blank line starts a paragraph, a line break stays one. */
export function descriptionHtml(text: string): string {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  return text.replace(/\r\n?/g, "\n").trim().split(/\n\s*\n/)
    .map(p => p.trim()).filter(Boolean)
    .map(p => `<p>${p.split("\n").map(l => esc(l.trim())).join("<br>")}</p>`)
    .join("")
}

/** What one lot will put on its BC line, field by field — shown BEFORE anything is sent, from the same
 *  values sendLot sends, so what's on screen is what goes. */
export type LotPreview = {
  barcode: string | null
  shortDescription: string
  /** The description as typed in the Hub (plain text; BC is sent it as HTML). */
  description: string
  sale: string | null
  /** Ticked Cleared For Sale in BC — every lot, on its own step after the sale (sendLot step 3c). */
  clearedForSale: boolean
  estimateLow: number | null
  estimateHigh: number | null
  category: string | null
  subCategory: string | null
  tote: string | null
  /** BC's size value, or null when the lot has none BC knows. */
  size: string | null
  /** The Hub's own size text when it isn't one BC knows (so it won't be sent). */
  sizeUnknown: string | null
}

export function lotPreview(lot: LotForBc): LotPreview {
  const size = bcSizeFor(lot.size)
  return {
    barcode: lot.barcode,
    shortDescription: lot.title.trim().slice(0, 250),
    description: lot.description.trim(),
    sale: lot.saleCode,
    clearedForSale: true,
    estimateLow: lot.estimateLow,
    estimateHigh: lot.estimateHigh,
    category: lot.category,
    subCategory: lot.subCategory,
    tote: lot.tote,
    size,
    sizeUnknown: !size && lot.size?.trim() ? lot.size.trim() : null,
  }
}

/** BC's own Receipt Lines list (page 75021) in the test environment, filtered to one receipt — where the
 *  lines this sends can be seen in BC. */
export function bcReceiptLinesUrl(environment: string, receiptId: string): string | null {
  const tenant = process.env.BC_TENANT_ID
  if (!tenant) return null
  const company = encodeURIComponent(process.env.BC_COMPANY ?? "Vectis")
  const filter = encodeURIComponent(`'EVA_ReceiptNo' IS '${receiptId.replace(/'/g, "")}'`)
  return `https://businesscentral.dynamics.com/${tenant}/${encodeURIComponent(environment)}?company=${company}&page=75021&filter=${filter}`
}

/** Is the receipt in BC? Checked once before any lot is sent. */
export async function receiptInBc(token: string, environment: string, receiptId: string): Promise<BcStep> {
  const what = `Receipt ${receiptId}`
  try {
    const base = await companyRoot(token, EVO_MOB, environment)
    const there = await findFirst(token, base, "receiptHeaders", `no eq ${quote(receiptId)}`)
    return there
      ? { what, outcome: "there", detail: `In BC (vendor ${String(there.vendorNo ?? "?")}) — lots go onto it.` }
      : { what, outcome: "failed", detail: `Business Central has no receipt ${receiptId}, so its lots have nowhere to go.` }
  } catch (e) {
    return failedWithRoute(token, environment, EVO_MOB, "receiptHeaders", what, e)
  }
}

/** A receipt line as BC has it now, found by its internal barcode — to check a lot the Hub sent. */
export type SentLine = { receiptNo: string; uniqueId: string; cleared: boolean; sale: string }

/**
 * What BC has now for each barcode (Receipt_Lines_Excel), in the environment written to. READ ONLY — End of
 * Day's "Check lots already sent". One request with an "or" on the barcode (BC takes "or" between values of ONE
 * field only), or one per barcode if this BC refuses even that. Keys are barcodes in capitals.
 */
export async function readSentLines(token: string, environment: string, barcodes: string[]): Promise<Map<string, SentLine[]>> {
  const out = new Map<string, SentLine[]>()
  const codes = [...new Set(barcodes.map(b => b.trim().toUpperCase()).filter(Boolean))]
  if (!codes.length) return out
  const base = `${odataRoot(environment)}Receipt_Lines_Excel`
  const select = "PTE_InternalBarcode,EVA_ReceiptNo,EVA_UniqueID,EVA_ClearedForSale,EVA_SalesAllocation"
  const get = async (filter: string) =>
    ((await call(token, "GET", `${base}?$filter=${encodeURIComponent(filter)}&$select=${select}`)).value as Json[] | undefined) ?? []
  let rows: Json[]
  try {
    rows = await get(codes.map(c => `PTE_InternalBarcode eq ${quote(c)}`).join(" or "))
  } catch (e) {
    if (!(e instanceof BcCallError) || !/filter expression is not supported/i.test(e.message) || codes.length === 1) throw e
    rows = []
    for (const c of codes) rows.push(...await get(`PTE_InternalBarcode eq ${quote(c)}`))
  }
  for (const r of rows) {
    const b = String(r.PTE_InternalBarcode ?? "").trim().toUpperCase()
    const line: SentLine = {
      receiptNo: String(r.EVA_ReceiptNo ?? ""),
      uniqueId: String(r.EVA_UniqueID ?? ""),
      cleared: r.EVA_ClearedForSale === true,
      sale: String(r.EVA_SalesAllocation ?? "").trim(),
    }
    out.set(b, [...(out.get(b) ?? []), line])
  }
  return out
}

/** Ticks Cleared For Sale on one receipt line (by its SystemId on the EvoMobile receiptLines page). The step
 *  is named "Cleared for sale …" — lotOutcome (bc-lot-parts.tsx) reads that prefix, so keep the two in step. */
async function tickClearedForSale(token: string, environment: string, systemId: string, line: string): Promise<BcStep> {
  const what = `Cleared for sale ${line}`
  try {
    const mob = await companyRoot(token, EVO_MOB, environment)
    await call(token, "PATCH", `${mob}receiptLines(${systemId})`, { clearedForSale: true }, { "If-Match": "*" })
    return { what, outcome: "made", detail: "Ticked Cleared For Sale." }
  } catch (e) {
    return { what, outcome: "failed", detail: `${failed("", e).detail} — it's in BC but not cleared for sale; pressing again tries the tick again.` }
  }
}

// ── Updating a line BC ALREADY has (2026-11-18: lots already in BC must be able to take the Hub's new
// descriptions and estimates — until then the send only said "already in BC" and left them as they were) ──
//
// Only when the person ticks "Update lots BC already has" (sendLot's updateExisting). The line is found by its
// barcode on THIS receipt (a barcode on another receipt is still refused), read back as BC has it now, and only
// what DIFFERS from the Hub is sent — a blank in the Hub never blanks BC. Read off BC's own AL source
// (table 75002, page 76301):
//   • Short description, category/subcategory and the description go in one PATCH. The description is compared
//     as plain words, so BC holding the same words in different HTML isn't "changed".
//   • Estimates go in their OWN PATCH: BC validates high before low (page order), and refuses a high below the
//     CURRENT low ("High Estimate is less then Low Estimate") — so when the new high is under the old low, the
//     low goes first in a PATCH of its own. Each estimate's OnValidate also copies both onto the sale's auction
//     line, so the catalogue follows.
//   • The sale (auctionNo) in its own PATCH, only when it differs. ⚠ Moving a lot to another sale is BC's own
//     re-allocation: it refuses a lot that has sold, and takes the lot off its old sale's auction lines (and
//     clears its lot number) when that sale is still to come. The screen says so before anything is sent.
//   • Cleared For Sale is ticked if it isn't, as for a new line.
//   • Size on Receipt_Lines_Excel (the API page has none), only when it differs.
//   • The TOTE and barcode are never touched: a tote change moves the line's location in BC.

/** The words of a description, to tell a real change from the same words kept in different HTML. */
const descriptionWords = (text: string) => htmlToText(text).replace(/\s+/g, " ").trim()

async function updateLine(
  token: string, environment: string,
  line: { receiptNo: string; articleNo: number; uniqueId: string; sizeNow: string },
  lot: LotForBc, label: string,
): Promise<BcStep[]> {
  const steps: BcStep[] = []
  const name = line.uniqueId || label
  const what = `Updated ${name}`
  let mob = ""
  let row: Json | null = null
  try {
    mob = await companyRoot(token, EVO_MOB, environment)
    row = await findFirst(token, mob, "receiptLines", `receiptNo eq ${quote(line.receiptNo)} and articleNo eq ${line.articleNo}`)
  } catch (e) {
    steps.push(await failedWithRoute(token, environment, EVO_MOB, "receiptLines", what, e))
    return steps
  }
  if (!row?.systemId) {
    steps.push({ what, outcome: "failed", detail: `BC's receipt lines API didn't find ${name}, so nothing on it was updated.` })
    return steps
  }
  const line_ = `${mob}receiptLines(${String(row.systemId)})`
  const now = (k: string) => String(row?.[k] ?? "").trim()
  const same = (a: string, b: string) => a.trim().toUpperCase() === b.trim().toUpperCase()
  const patch = (body: Json) => call(token, "PATCH", line_, body, { "If-Match": "*" })

  // Short description, category and description — one PATCH, one BC transaction.
  const details: Json = {}
  const changed: string[] = []
  const short = lot.title.trim().slice(0, 250)
  if (short && short !== now("shortDescription")) { details.shortDescription = short; changed.push("short description") }
  if (lot.category && !same(lot.category, now("articleCategoryCode"))) {
    // A new category clears the subcategory in BC, so it goes again with it.
    details.articleCategoryCode = lot.category
    if (lot.subCategory) details.articleSubcategoryCode = lot.subCategory
    changed.push(`category ${lot.category}${lot.subCategory ? ` / ${lot.subCategory}` : ""}`)
  } else if (lot.subCategory && !same(lot.subCategory, now("articleSubcategoryCode"))) {
    details.articleSubcategoryCode = lot.subCategory
    changed.push(`subcategory ${lot.subCategory}`)
  }
  if (lot.description.trim() && descriptionWords(lot.description) !== descriptionWords(now("catalogueDescription"))) {
    details.catalogueDescription = descriptionHtml(lot.description)
    changed.push("description")
  }
  if (changed.length) {
    try {
      await patch(details)
      steps.push({ what, outcome: "made", detail: `Changed the ${changed.join(", ")} to the Hub's.` })
    } catch (e) {
      steps.push({ what, outcome: "failed", detail: `${failed("", e).detail} — none of ${changed.join(", ")} was changed.` })
    }
  } else {
    steps.push({ what, outcome: "there", detail: "Short description, description and category already match the Hub — not sent." })
  }

  // Estimates — their own PATCH (or two), in the order BC will take them.
  const loNow = Number(row.lowEstimate) || 0
  const hiNow = Number(row.highEstimate) || 0
  const lo = lot.estimateLow
  const hi = lot.estimateHigh
  if ((lo != null && lo !== loNow) || (hi != null && hi !== hiNow)) {
    const estWhat = `Estimate ${name}`
    let lowDone = false
    try {
      if (lo != null && hi != null && hi < loNow) {
        // Coming down below the current low: low first, or BC refuses the high.
        await patch({ lowEstimate: lo })
        lowDone = true
        await patch({ highEstimate: hi })
      } else {
        const body: Json = {}
        if (hi != null) body.highEstimate = hi
        if (lo != null) body.lowEstimate = lo
        await patch(body)
      }
      steps.push({ what: estWhat, outcome: "made", detail: `Was £${loNow}–£${hiNow}, now £${lo ?? loNow}–£${hi ?? hiNow}.` })
    } catch (e) {
      steps.push({
        what: estWhat, outcome: "failed",
        detail: lowDone
          ? `${failed("", e).detail} — BC took the low (£${lo}) but kept the high at £${hiNow}; pressing again tries the high again.`
          : `${failed("", e).detail} — BC kept £${loNow}–£${hiNow}.`,
      })
    }
  }

  // The sale, on its own.
  if (lot.saleCode) {
    const saleWhat = `Sale ${name}`
    const saleNow = now("auctionNo")
    if (same(lot.saleCode, saleNow)) {
      steps.push({ what: saleWhat, outcome: "there", detail: `Already on sale ${saleNow}.` })
    } else {
      try {
        await patch({ auctionNo: lot.saleCode })
        steps.push({ what: saleWhat, outcome: "made", detail: saleNow ? `Moved from ${saleNow} to ${lot.saleCode}.` : `On sale ${lot.saleCode}.` })
      } catch (e) {
        steps.push({ what: saleWhat, outcome: "failed", detail: `${failed("", e).detail} — it stays on ${saleNow || "no sale"}.` })
      }
    }
  }

  // Cleared For Sale, if it isn't yet.
  if (row.clearedForSale !== true) steps.push(await tickClearedForSale(token, environment, String(row.systemId), name))

  // Size — Receipt_Lines_Excel, only when it differs.
  const size = bcSizeFor(lot.size)
  if (size && !same(size, line.sizeNow)) {
    const sizeWhat = `Size ${name}`
    try {
      await call(token, "PATCH", `${odataRoot(environment)}Receipt_Lines_Excel(EVA_ReceiptNo=${quote(line.receiptNo)},EVA_ArticleNo=${line.articleNo})`,
        { EVA_SHIP_EVA_SizeClassification: size }, { "If-Match": "*" })
      steps.push({ what: sizeWhat, outcome: "made", detail: `Set size ${size}.` })
    } catch (e) {
      steps.push({ what: sizeWhat, outcome: "failed", detail: `${failed("", e).detail} — the size wasn't changed.` })
    }
  }
  return steps
}

/** Sends one lot as a receipt line on receiptId (and its sale). With updateExisting, a line BC already has
 *  for the lot on this receipt is brought up to date with the Hub (updateLine) instead of being left alone. */
export async function sendLot(
  token: string, environment: string, receiptId: string, lot: LotForBc,
  opts: { updateExisting?: boolean } = {},
): Promise<BcStep[]> {
  const label = lot.barcode ? `Lot ${lot.barcode}` : `Lot "${lot.title.slice(0, 40)}"`
  const steps: BcStep[] = []
  const odata = odataRoot(environment)
  const lines = `${odata}Receipt_Lines_Excel`
  const size = bcSizeFor(lot.size)
  const shortDescription = lot.title.trim().slice(0, 250)

  // 1. Look first.
  let receiptNo = receiptId
  let articleNo: number | null = null
  let uniqueId = ""
  // A line BC already has on this receipt that isn't cleared for sale yet (sent before the tick was added).
  let untickedLine = ""
  try {
    if (lot.barcode) {
      const select = `EVA_ReceiptNo,EVA_ArticleNo,EVA_UniqueID,EVA_ClearedForSale${opts.updateExisting ? ",EVA_SHIP_EVA_SizeClassification" : ""}`
      const json = await call(token, "GET", `${lines}?$filter=${encodeURIComponent(`PTE_InternalBarcode eq ${quote(lot.barcode)}`)}&$select=${select}&$top=1`)
      const hit = ((json.value as Json[] | undefined) ?? [])[0]
      if (hit) {
        const where = String(hit.EVA_ReceiptNo ?? "")
        const hitId = String(hit.EVA_UniqueID ?? "?")
        if (where.toUpperCase() !== receiptId.toUpperCase()) {
          steps.push({ what: label, outcome: "failed", detail: `BC already has barcode ${lot.barcode} on ${hitId} (receipt ${where}) — a different receipt, so it wasn't sent.` })
          return steps
        }
        const hitArticle = Number(hit.EVA_ArticleNo)
        if (opts.updateExisting && Number.isFinite(hitArticle) && hitArticle > 0) {
          steps.push({ what: label, outcome: "there", detail: `BC already has it as ${hitId} — bringing it up to date with the Hub.` })
          steps.push(...await updateLine(token, environment,
            { receiptNo: where, articleNo: hitArticle, uniqueId: String(hit.EVA_UniqueID ?? ""), sizeNow: String(hit.EVA_SHIP_EVA_SizeClassification ?? "") },
            lot, label))
          return steps
        }
        if (hit.EVA_ClearedForSale === true || !hit.EVA_UniqueID) {
          steps.push({ what: label, outcome: "there", detail: `BC already has it as ${hitId}${hit.EVA_ClearedForSale === true ? ", cleared for sale" : ""} — nothing sent.` })
          return steps
        }
        steps.push({ what: label, outcome: "there", detail: `BC already has it as ${hitId} — nothing sent but the Cleared For Sale tick.` })
        untickedLine = hitId
      }
    }
    // A line an earlier press made but couldn't finish (no barcode yet) — finish it rather than make another.
    if (!untickedLine && lot.barcode && shortDescription) {
      const json = await call(token, "GET", `${lines}?$filter=${encodeURIComponent(`EVA_ReceiptNo eq ${quote(receiptId)} and EVA_ShortDescription eq ${quote(shortDescription)} and PTE_InternalBarcode eq ''`)}&$select=EVA_ReceiptNo,EVA_ArticleNo,EVA_UniqueID&$top=1`)
      const left = ((json.value as Json[] | undefined) ?? [])[0]
      if (left) {
        receiptNo = String(left.EVA_ReceiptNo ?? receiptId)
        articleNo = Number(left.EVA_ArticleNo) || null
        uniqueId = String(left.EVA_UniqueID ?? "")
        steps.push({ what: label, outcome: "there", detail: `Found ${uniqueId}, made earlier without its barcode — finishing it.` })
      }
    }
  } catch (e) {
    steps.push(failed(label, e))
    return steps
  }

  // 1b. Already in BC on this receipt but not cleared for sale: tick it, and touch nothing else on the line.
  if (untickedLine) {
    try {
      const mob = await companyRoot(token, EVO_MOB, environment)
      const row = await findFirst(token, mob, "receiptLines", `uniqueID eq ${quote(untickedLine)}`)
      steps.push(row?.systemId
        ? await tickClearedForSale(token, environment, String(row.systemId), untickedLine)
        : { what: `Cleared for sale ${untickedLine}`, outcome: "failed", detail: `BC's receipt lines API didn't find ${untickedLine}, so it wasn't ticked.` })
    } catch (e) {
      steps.push({ what: `Cleared for sale ${untickedLine}`, outcome: "failed", detail: `${failed("", e).detail} — it's in BC but not cleared for sale.` })
    }
    return steps
  }

  // 2. Create the line on the receipt — the receipt and short description ONLY. Every other field's
  // OnValidate can touch the line or its sale, and the line doesn't exist until this call saves it.
  let systemId = ""
  try {
    const mob = await companyRoot(token, EVO_MOB, environment)
    if (articleNo == null) {
      const made = await call(token, "POST", `${mob}receiptLines`, { receiptNo: receiptId, shortDescription })
      receiptNo = String(made.receiptNo ?? receiptId)
      articleNo = Number(made.articleNo) || null
      uniqueId = String(made.uniqueID ?? "")
      systemId = String(made.systemId ?? "")
      steps.push({ what: label, outcome: "made", detail: `Made on ${receiptNo} as ${uniqueId || "a new line"}.` })
    } else if (uniqueId) {
      // A line left from an earlier press: the API page is keyed on systemId, so find it by its UniqueID.
      const row = await findFirst(token, mob, "receiptLines", `uniqueID eq ${quote(uniqueId)}`)
      systemId = String(row?.systemId ?? "")
    }
  } catch (e) {
    steps.push(await failedWithRoute(token, environment, EVO_MOB, "receiptLines", label, e))
    return steps
  }

  // 3. The details, now the line exists (it has its vendor, SystemId and UniqueID): category, subcategory,
  // tote, estimates and description — BC sets them in its page's order (category before subcategory, high
  // estimate before low). A failure stops here, BEFORE the barcode: a line with no barcode is what the next
  // press picks up and finishes.
  if (!systemId) {
    steps.push({ what: `Details ${uniqueId || label}`, outcome: "failed", detail: `BC didn't say which line it made, so its details couldn't be set — the line ${uniqueId || ""} is in BC without them; pressing again finishes it.` })
    return steps
  }
  const details: Json = {}
  if (lot.category) details.articleCategoryCode = lot.category
  if (lot.subCategory) details.articleSubcategoryCode = lot.subCategory
  if (lot.tote) details.articleToteNo = lot.tote
  if (lot.estimateHigh != null) details.highEstimate = lot.estimateHigh
  if (lot.estimateLow != null) details.lowEstimate = lot.estimateLow
  if (lot.description.trim()) details.catalogueDescription = descriptionHtml(lot.description)
  if (Object.keys(details).length) {
    const detailsWhat = `Details ${uniqueId || label}`
    try {
      const mob = await companyRoot(token, EVO_MOB, environment)
      await call(token, "PATCH", `${mob}receiptLines(${systemId})`, details, { "If-Match": "*" })
      const est = lot.estimateLow != null || lot.estimateHigh != null ? `estimate ${lot.estimateLow ?? "?"}–${lot.estimateHigh ?? "?"}` : "no estimate"
      const bits = [
        lot.category ? `category ${lot.category}${lot.subCategory ? ` / ${lot.subCategory}` : ""}` : "no category",
        lot.tote ? `tote ${lot.tote}` : "no tote",
        est,
        lot.description.trim() ? "the description" : "no description",
      ]
      steps.push({ what: detailsWhat, outcome: "made", detail: `Set ${bits.join(", ")}.` })
    } catch (e) {
      steps.push({ what: detailsWhat, outcome: "failed", detail: `${failed("", e).detail} — the line ${uniqueId} is in BC without them; pressing again finishes it.` })
      return steps
    }
  }

  // 3b. The sale (BC's "Sales Allocation"), on its own: if BC won't put it on the sale, the lot still goes
  // onto the receipt and carries on to its barcode and size — the sale is reported as not set.
  if (lot.saleCode) {
    const saleWhat = `Sale ${uniqueId || label}`
    try {
      const mob = await companyRoot(token, EVO_MOB, environment)
      await call(token, "PATCH", `${mob}receiptLines(${systemId})`, { auctionNo: lot.saleCode }, { "If-Match": "*" })
      steps.push({ what: saleWhat, outcome: "made", detail: `On sale ${lot.saleCode}.` })
    } catch (e) {
      steps.push({ what: saleWhat, outcome: "failed", detail: `${failed("", e).detail} — it's on the receipt but not on sale ${lot.saleCode}.` })
    }
  }

  // 3c. Cleared For Sale, on its own — after the sale, whether or not BC took it. A refusal carries on to the
  // barcode; the next press finds the line by its barcode and ticks it then.
  steps.push(await tickClearedForSale(token, environment, systemId, uniqueId || label))

  // 4. Barcode and size, on the same line.
  const patch: Json = {}
  if (lot.barcode) patch.PTE_InternalBarcode = lot.barcode
  if (size) patch.EVA_SHIP_EVA_SizeClassification = size
  const finishWhat = `Barcode & size ${uniqueId || label}`
  if (!Object.keys(patch).length) {
    steps.push({ what: finishWhat, outcome: "failed", detail: "The lot has no barcode and no size the Hub recognises, so neither was set." })
    return steps
  }
  if (articleNo == null) {
    steps.push({ what: finishWhat, outcome: "failed", detail: "BC didn't say which line it made, so the barcode and size couldn't be set." })
    return steps
  }
  try {
    await call(token, "PATCH", `${lines}(EVA_ReceiptNo=${quote(receiptNo)},EVA_ArticleNo=${articleNo})`, patch, { "If-Match": "*" })
    const bits = [lot.barcode ? `barcode ${lot.barcode}` : "no barcode on the lot", size ? `size ${size}` : `no size${lot.size ? ` (the Hub's "${lot.size}" isn't one BC has)` : ""}`]
    steps.push({ what: finishWhat, outcome: "made", detail: `Set ${bits.join(", ")}.` })
  } catch (e) {
    steps.push({ what: finishWhat, outcome: "failed", detail: `${failed("", e).detail} — the line ${uniqueId} is in BC without it; pressing again finishes it.` })
  }
  return steps
}

// Closing a tote when the cataloguer has finished with it: BC's Catalogued tick on the receipt-tote row
// (table 76800). Vectis's own receipt totes page is the one that can write it; the eva/tot page the Hub
// syncs from is read-only. BC fills in Catalogued At and Catalogued By itself, as whoever's sign-in sends it.

type KeyField = { name: string; type: string }

const toteKeys = new Map<string, KeyField[]>()

/** How BC addresses one row on the receipt totes page, read from the page's own $metadata. */
async function receiptToteKey(token: string, environment: string): Promise<KeyField[]> {
  const root = rootFor(VECTIS_WHSE, environment)
  const known = toteKeys.get(root)
  if (known) return known

  let res: Response
  try {
    res = await fetch(`${root}$metadata`, {
      headers: { Accept: "application/xml", Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch {
    throw new BcCallError("Couldn't reach Business Central.")
  }
  const xml = await res.text()
  if (!res.ok) throw new BcCallError(bcMessage(res.status, xml))

  const entity = xml.match(/<EntityType Name="receiptTote"[^>]*>([\s\S]*?)<\/EntityType>/)?.[1] ?? ""
  const names = [...(entity.match(/<Key>([\s\S]*?)<\/Key>/)?.[1] ?? "").matchAll(/<PropertyRef Name="([^"]+)"/g)].map(m => m[1])
  const fields = names.map(name => ({
    name,
    type: entity.match(new RegExp(`<Property Name="${name}" Type="([^"]+)"`))?.[1] ?? "Edm.String",
  }))
  if (!fields.length) throw new BcCallError("Couldn't read how Business Central addresses a receipt tote.")

  toteKeys.set(root, fields)
  return fields
}

function keySegment(row: Json, fields: KeyField[]): string {
  const value = (f: KeyField) => {
    const v = String(row[f.name] ?? "")
    return f.type === "Edm.String" ? quote(v) : v
  }
  return fields.length === 1 ? value(fields[0]) : fields.map(f => `${f.name}=${value(f)}`).join(",")
}

/**
 * Ticks Catalogued on every receipt BC still has this tote open on, the same as BC's own auction card does
 * when it asks "Is previous tote empty?". Looks first, so a tote already ticked is left alone.
 */
export async function closeToteInBc(token: string, environment: string, toteNo: string): Promise<BcStep[]> {
  const tote = toteNo.trim().toUpperCase()
  const what = `Tote ${tote}`

  let whse: string
  let open: Json[]
  try {
    whse = await companyRoot(token, VECTIS_WHSE, environment)
    const filter = `evaTOTToteNo eq ${quote(tote)} and evaTOTCatalogued eq false`
    const json = await call(token, "GET", `${whse}receiptTotes?$filter=${encodeURIComponent(filter)}`)
    open = (json.value as Json[] | undefined) ?? []
  } catch (e) {
    return [await failedWithRoute(token, environment, VECTIS_WHSE, "receiptTotes", what, e)]
  }

  if (!open.length) {
    try {
      const any = await findFirst(token, whse, "receiptTotes", `evaTOTToteNo eq ${quote(tote)}`)
      return [{
        what,
        outcome: "there",
        detail: any ? "BC already has it ticked as catalogued, so nothing was changed." : "BC has no receipt with this tote on it, so nothing was changed.",
      }]
    } catch (e) {
      return [failed(what, e)]
    }
  }

  let key: KeyField[]
  try {
    key = await receiptToteKey(token, environment)
  } catch (e) {
    return [failed(what, e)]
  }

  const steps: BcStep[] = []
  for (const row of open) {
    const onReceipt = `${what} on ${String(row.evaTOTReceiptNo ?? "?")}`
    try {
      const etag = typeof row["@odata.etag"] === "string" ? row["@odata.etag"] : "*"
      const after = await call(token, "PATCH", `${whse}receiptTotes(${keySegment(row, key)})`, { evaTOTCatalogued: true }, { "If-Match": etag })
      const by = String(after.evaTOTCataloguedBy ?? "").trim()
      steps.push({ what: onReceipt, outcome: "made", detail: by ? `Ticked as catalogued (BC has it catalogued by ${by}).` : "Ticked as catalogued." })
    } catch (e) {
      steps.push(failed(onReceipt, e))
    }
  }
  return steps
}
