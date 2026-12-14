// Purchase orders: the statuses, numbers and sums that both the server and the page use.
// No server imports here, because the page reads this file too.

export const PO_STATUSES = ["DRAFT", "PENDING", "APPROVED", "ORDERED", "RECEIVED", "REJECTED", "CANCELLED"] as const
export type PoStatus = typeof PO_STATUSES[number]

export const PO_STATUS_LABEL: Record<PoStatus, string> = {
  DRAFT:     "Draft",
  PENDING:   "Waiting for approval",
  APPROVED:  "Approved, not ordered",
  ORDERED:   "Ordered",
  RECEIVED:  "Received",
  REJECTED:  "Rejected",
  CANCELLED: "Cancelled",
}

/** Still in progress, so they show on the Open list. */
export const OPEN_PO_STATUSES: PoStatus[] = ["DRAFT", "PENDING", "APPROVED", "ORDERED"]

/** Finished one way or another. Nothing more happens to them. */
export const CLOSED_PO_STATUSES: PoStatus[] = ["RECEIVED", "REJECTED", "CANCELLED"]

export const prRef = (n: number) => `PR-${String(n).padStart(4, "0")}`
export const poRef = (n: number | null | undefined) => (n == null ? "" : `PO-${String(n).padStart(4, "0")}`)

export const VAT_RATES = [20, 5, 0] as const
export const VAT_RATE_LABEL: Record<number, string> = { 20: "20%", 5: "5%", 0: "No VAT" }

/** R2 prefix for every file on a request. Served only by /api/purchase-orders/file. */
export const PO_FILE_PREFIX = "purchase-orders/"

/** purchase-orders/<request id>/<time>-<random>.<ext>, the only shape the upload route writes. */
export const PO_FILE_RE = /^purchase-orders\/[a-z0-9]{10,40}\/\d{10,16}-[a-z0-9]{6,12}\.(jpg|jpeg|png|webp|pdf)$/

export const MAX_LINES = 60

export type LineInput = { description: string; qty: number; unitPence: number; vatRate: number }
export type LineSums = LineInput & { netPence: number; vatPence: number }

/**
 * Each line's net and VAT, and the totals. With prices that include VAT the VAT is taken out of the
 * line's price; otherwise it is added on. Rounded per line, so the totals are the sum of what is shown.
 */
export function sumLines(lines: LineInput[], pricesIncVat: boolean): { lines: LineSums[]; netPence: number; vatPence: number; totalPence: number } {
  let net = 0
  let vat = 0

  const out = lines.map(l => {
    const rate = VAT_RATES.includes(l.vatRate as 20 | 5 | 0) ? l.vatRate : 20
    const price = Math.round(l.qty * l.unitPence)

    let lineNet: number
    let lineVat: number
    if (pricesIncVat) {
      lineNet = Math.round(price / (1 + rate / 100))
      lineVat = price - lineNet
    } else {
      lineNet = price
      lineVat = Math.round(price * rate / 100)
    }

    net += lineNet
    vat += lineVat
    return { ...l, vatRate: rate, netPence: lineNet, vatPence: lineVat }
  })

  return { lines: out, netPence: net, vatPence: vat, totalPence: net + vat }
}

/** 123456 → "£1,234.56" */
export function money(pence: number | null | undefined): string {
  if (pence == null) return ""
  const sign = pence < 0 ? "-" : ""
  return `${sign}£${(Math.abs(pence) / 100).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

/** "£1,234.50", "1234.5" or "12" → pence. null when there's no number in it. */
export function parsePence(v: unknown): number | null {
  const s = String(v ?? "").replace(/[^\d.]/g, "")
  if (!s) return null
  const n = Math.round(parseFloat(s) * 100)
  return Number.isFinite(n) ? n : null
}

/** An approver's limit in words: "up to £500.00", or "no limit". */
export const limitLabel = (limitPence: number | null) => (limitPence == null ? "no limit" : `up to ${money(limitPence)}`)

/** Whether an approver with this limit can approve this total. */
export const limitCovers = (limitPence: number | null, totalPence: number) => limitPence == null || limitPence >= totalPence

export type PoActor = { userId: string; isAdmin: boolean; isApprover: boolean; limitPence: number | null }

export type PoAction =
  | "edit" | "submit" | "withdraw"
  | "approve" | "reject" | "sendback"
  | "reopen" | "ordered" | "unorder" | "received" | "unreceive"
  | "cancel" | "delete"

/**
 * What this person may do to this request. The page uses it to choose its buttons and the server
 * checks every press against it, so the two can't disagree.
 */
export function actionsFor(req: { status: string; requestedById: string | null; totalPence: number }, me: PoActor): Set<PoAction> {
  const own = !!req.requestedById && req.requestedById === me.userId
  const mine = own || me.isAdmin
  const can = new Set<PoAction>()

  switch (req.status) {
    case "DRAFT":
      if (mine) can.add("edit").add("submit").add("cancel")
      break
    case "PENDING":
      if (mine) can.add("withdraw").add("cancel")
      if (me.isApprover && !own) {
        can.add("reject").add("sendback")
        if (limitCovers(me.limitPence, req.totalPence)) can.add("approve")
      }
      break
    case "APPROVED":
      can.add("ordered").add("received")
      if (mine || me.isApprover) can.add("reopen").add("cancel")
      break
    case "ORDERED":
      can.add("received").add("unorder")
      if (mine || me.isApprover) can.add("cancel")
      break
    case "RECEIVED":
      if (mine || me.isApprover) can.add("unreceive")
      break
  }

  if (me.isAdmin) can.add("delete")
  return can
}
