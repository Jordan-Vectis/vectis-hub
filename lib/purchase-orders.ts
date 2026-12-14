import { prisma } from "@/lib/prisma"
import { hasAppAccess } from "@/lib/apps"
import { getEffectiveSession } from "@/lib/impersonation"
import { sumLines, money, MAX_LINES, VAT_RATES, type LineInput } from "@/lib/purchase-orders-shared"

// Purchase orders. A request to buy something is raised as a draft, sent for approval, approved by
// someone on the approvers list whose limit covers its total (never by the person who asked), then
// ordered and received. Every step is written to PurchaseRequisitionEvent with who and when.

export * from "@/lib/purchase-orders-shared"

export const PO_NO_ACCESS = "You don't have Purchase orders. Ask an admin to give it to you in Users & Permissions."

export type PoUser = {
  userId: string
  name: string
  isAdmin: boolean
  /** Set when this person is on the approvers list. limitPence null = no limit. */
  approver: { limitPence: number | null } | null
}

const httpError = (message: string, http: number) => Object.assign(new Error(message), { http })

/** Who is asking, read fresh from the database, and whether they hold the PURCHASE_ORDERS app. */
export async function requirePurchaseOrders(): Promise<PoUser> {
  const session = await getEffectiveSession()
  if (!session) throw httpError("Not signed in", 401)

  const u = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { allowedApps: true, role: true, name: true, email: true },
  })
  if (!hasAppAccess(u?.role ?? "", u?.allowedApps ?? [], "PURCHASE_ORDERS")) throw httpError(PO_NO_ACCESS, 403)

  const row = await prisma.purchaseApprover.findUnique({ where: { userId: session.user.id }, select: { limitPence: true } }).catch(() => null)

  return {
    userId: session.user.id,
    name: u?.name || u?.email || "Unknown",
    isAdmin: u?.role === "ADMIN",
    approver: row ? { limitPence: row.limitPence } : null,
  }
}

export function missingTable(e: any): boolean {
  return /does not exist|relation .* does not exist|P2021|P2022/i.test(String(e?.message ?? e))
}

// Reading what the page sends. undefined = not sent, so leave it alone; "" = cleared.

export const str = (v: any, max = 200): string | undefined => (v === undefined ? undefined : String(v ?? "").trim().slice(0, max))

/** "" clears the date. Stored as midnight UTC of the day. */
export const day = (v: any): Date | null | undefined => {
  if (v === undefined) return undefined
  const s = String(v ?? "").trim().slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null
  const d = new Date(`${s}T00:00:00.000Z`)
  return isNaN(d.getTime()) ? null : d
}

/** The fields of a request the page can set while it's a draft. */
export function requestFields(b: any): Record<string, any> {
  const data: Record<string, any> = {}
  const put = (k: string, v: any) => { if (v !== undefined) data[k] = v }

  put("title", str(b.title, 160))
  put("reason", str(b.reason, 4000))
  put("department", str(b.department, 80))
  put("nominalCode", str(b.nominalCode, 40))
  put("neededBy", day(b.neededBy))
  put("deliverTo", str(b.deliverTo, 600))

  put("supplierName", str(b.supplierName, 160))
  put("supplierContact", str(b.supplierContact, 120))
  put("supplierEmail", str(b.supplierEmail, 160))
  put("supplierPhone", str(b.supplierPhone, 60))
  put("supplierAddress", str(b.supplierAddress, 600))
  put("quoteRef", str(b.quoteRef, 300))

  if (b.pricesIncVat !== undefined) data.pricesIncVat = !!b.pricesIncVat
  return data
}

/** The lines the page sent, cleaned up. Blank lines are dropped. undefined = not sent. */
export function requestLines(v: any): LineInput[] | undefined {
  if (v === undefined) return undefined
  if (!Array.isArray(v)) throw httpError("The lines didn't come through. Reload and try again.", 400)

  const out: LineInput[] = []
  for (const l of v) {
    const description = String(l?.description ?? "").trim().slice(0, 300)
    const qty = Math.round(Number(l?.qty ?? 1) * 100) / 100
    const unitPence = Math.round(Number(l?.unitPence ?? 0))
    const rate = Number(l?.vatRate ?? 20)

    if (!description && !unitPence) continue
    if (!Number.isFinite(qty) || qty <= 0 || qty > 100000) throw httpError(`Check the quantity on "${description || "a line"}".`, 400)
    if (!Number.isFinite(unitPence) || unitPence < 0 || unitPence > 100_000_000) throw httpError(`Check the price on "${description || "a line"}".`, 400)

    out.push({ description, qty, unitPence, vatRate: VAT_RATES.includes(rate as 20 | 5 | 0) ? rate : 20 })
  }

  if (out.length > MAX_LINES) throw httpError(`A request can have up to ${MAX_LINES} lines. Split it into two.`, 400)
  return out
}

/** The lines and totals as they're stored, worked out here and never taken from the page. */
export function linesForSave(lines: LineInput[], pricesIncVat: boolean) {
  const sums = sumLines(lines, pricesIncVat)
  if (sums.totalPence > 2_000_000_000) throw httpError("That total is too large for one request. Split it up.", 400)

  return {
    rows: sums.lines.map((l, position) => ({ position, ...l })),
    totals: { netPence: sums.netPence, vatPence: sums.vatPence, totalPence: sums.totalPence },
  }
}

// The history.

const ukDay = (d: Date | null) => (d ? d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "")
const shown = (v: any): string => {
  if (v == null) return ""
  if (v instanceof Date) return ukDay(v)
  if (typeof v === "boolean") return v ? "yes" : "no"
  return String(v)
}
const clip = (s: string) => (s.length > 80 ? `${s.slice(0, 77)}…` : s)

export const REQUEST_FIELDS: Record<string, string> = {
  title: "What it's for", reason: "Why it's needed", department: "Department", nominalCode: "Nominal code",
  neededBy: "Needed by", deliverTo: "Deliver to",
  supplierName: "Supplier", supplierContact: "Supplier contact", supplierEmail: "Supplier email",
  supplierPhone: "Supplier phone", supplierAddress: "Supplier address", quoteRef: "Quote or link",
  pricesIncVat: "Prices include VAT",
}

/** "Supplier: — → Screwfix; Needed by: 2 Jan 2027 → 9 Jan 2027". Empty when nothing changed. */
export function describeChanges(before: Record<string, any>, after: Record<string, any>): string {
  const parts: string[] = []

  for (const k of Object.keys(after)) {
    if (!(k in REQUEST_FIELDS)) continue
    const a = shown(before[k])
    const b = shown(after[k])
    if (a === b) continue

    if (a.length > 80 || b.length > 80) parts.push(`${REQUEST_FIELDS[k]} edited`)
    else parts.push(`${REQUEST_FIELDS[k]}: ${a ? clip(a) : "—"} → ${b ? clip(b) : "—"}`)
  }

  return parts.join("; ")
}

/** "Lines changed (3 lines): £120.00 → £145.50" when the lines or the total moved. */
export function describeLineChange(beforeLines: LineInput[], afterLines: LineInput[], beforeTotal: number, afterTotal: number): string {
  const key = (l: LineInput) => `${l.description}|${l.qty}|${l.unitPence}|${l.vatRate}`
  const same = beforeLines.length === afterLines.length && beforeLines.every((l, i) => key(l) === key(afterLines[i]))
  if (same && beforeTotal === afterTotal) return ""

  const count = `${afterLines.length} line${afterLines.length === 1 ? "" : "s"}`
  return beforeTotal === afterTotal
    ? `Lines changed (${count}), total still ${money(afterTotal)}`
    : `Lines changed (${count}): ${money(beforeTotal)} → ${money(afterTotal)}`
}

/** One line on a request's history. Also moves the request up the "last changed" order. */
export async function logEvent(requisitionId: string | null, who: { userId: string; name: string }, kind: string, text: string) {
  const event = prisma.purchaseRequisitionEvent.create({
    data: { requisitionId, kind, text: text.slice(0, 4000), byId: who.userId, byName: who.name },
  })

  if (!requisitionId) {
    await event
    return
  }

  await prisma.$transaction([
    event,
    prisma.purchaseRequisition.update({ where: { id: requisitionId }, data: { updatedAt: new Date() }, select: { id: true } }),
  ])
}

// Approvers.

export type ApproverView = { userId: string; name: string; limitPence: number | null; hasApp: boolean }

/** The approvers list, with names as they are now and whether each can still open the app. */
export async function listApprovers(): Promise<ApproverView[]> {
  const rows = await prisma.purchaseApprover.findMany({ orderBy: { createdAt: "asc" } })
  if (!rows.length) return []

  const users = await prisma.user.findMany({
    where: { id: { in: rows.map(r => r.userId) } },
    select: { id: true, name: true, email: true, role: true, allowedApps: true },
  })
  const byId = new Map(users.map(u => [u.id, u]))

  return rows.map(r => {
    const u = byId.get(r.userId)
    return {
      userId: r.userId,
      name: u?.name || u?.email || r.name || "Someone no longer in the Hub",
      limitPence: r.limitPence,
      hasApp: !!u && hasAppAccess(u.role, u.allowedApps, "PURCHASE_ORDERS"),
    }
  })
}

/**
 * Why this person can't approve this request, or null when they can. Approval needs the request to be
 * waiting, the person to be an approver whose limit covers the total, and not to be the one who asked.
 */
export function cannotApprove(who: PoUser, req: { status: string; requestedById: string | null; totalPence: number }): string | null {
  if (req.status !== "PENDING") return "It isn't waiting for approval."
  if (!who.approver) return "Only someone on the approvers list can approve a request."
  if (req.requestedById === who.userId) return "Nobody can approve their own request. Someone else on the approvers list needs to."
  if (who.approver.limitPence != null && who.approver.limitPence < req.totalPence) {
    return `This is over your approval limit of ${money(who.approver.limitPence)}. It needs an approver with a higher limit.`
  }
  return null
}

/** The person as actionsFor() needs them. */
export const actorOf = (who: PoUser) => ({
  userId: who.userId,
  isAdmin: who.isAdmin,
  isApprover: !!who.approver,
  limitPence: who.approver?.limitPence ?? null,
})
