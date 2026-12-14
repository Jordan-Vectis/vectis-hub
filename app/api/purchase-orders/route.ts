import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { deleteObjectsFromR2 } from "@/lib/r2"
import {
  requirePurchaseOrders, missingTable, requestFields, requestLines, linesForSave, describeChanges, describeLineChange,
  logEvent, listApprovers, cannotApprove, actorOf, actionsFor, limitCovers, str, day, money, prRef, poRef,
  PO_STATUS_LABEL, type PoAction, type PoStatus, type PoUser,
} from "@/lib/purchase-orders"

// /api/purchase-orders. Everyone with the Purchase orders app sees every request; what they can do
// to one is actionsFor() in lib/purchase-orders-shared.ts, checked on every call.
// GET                     every request, the approvers and who is asking
// GET ?id=…               one request with its lines and history
// POST { …fields, lines } a new draft; submit: true sends it straight for approval
// POST { duplicateOf }    a new draft copied from another request
// PUT  { id, …fields }    amend a draft
// PUT  { id, action }     submit, withdraw, approve, reject, sendback, reopen, ordered, unorder,
//                         received, unreceive, cancel or note
// DELETE { id }           admins only

const err = (e: any) => NextResponse.json({ error: e?.message ?? "Unknown error" }, { status: e?.http ?? 500 })
const fail = (message: string, status = 400) => NextResponse.json({ error: message }, { status })

const WAITING = "A database update is waiting. The purchase order tables aren't there yet: an admin presses Run Migrations on the Admin page."
const GONE = "That request isn't there. It may have been deleted."
const MOVED = "Someone else has just changed this request. Reload it and try again."

const LIST_SELECT = {
  id: true, ref: true, poNumber: true, status: true, title: true, department: true, supplierName: true,
  neededBy: true, netPence: true, vatPence: true, totalPence: true, requestedById: true, requestedByName: true,
  submittedAt: true, decidedByName: true, decidedAt: true, orderedAt: true, receivedAt: true,
  createdAt: true, updatedAt: true, closedAt: true, fileKeys: true,
  _count: { select: { lines: true } },
} as const

/** Who on the approvers list could approve this request, by name. */
async function whoCanApprove(req: { requestedById: string | null; totalPence: number }) {
  const approvers = await listApprovers()
  return approvers.filter(a => a.hasApp && a.userId !== req.requestedById && limitCovers(a.limitPence, req.totalPence)).map(a => a.name)
}

/** What still stops a draft going for approval. Empty when it's ready. */
function notReady(r: { title: string; supplierName: string; totalPence: number }, lineCount: number): string[] {
  const out: string[] = []
  if (!r.title.trim()) out.push("say what it's for")
  if (!r.supplierName.trim()) out.push("name the supplier")
  if (!lineCount) out.push("add at least one line")
  else if (r.totalPence <= 0) out.push("put a price on it")
  return out
}

export async function GET(req: NextRequest) {
  try {
    const who = await requirePurchaseOrders()
    const id = req.nextUrl.searchParams.get("id")

    if (id) {
      const request = await prisma.purchaseRequisition.findUnique({
        where: { id },
        include: { lines: { orderBy: { position: "asc" } }, events: { orderBy: { at: "desc" }, take: 500 } },
      })
      if (!request) return fail(GONE, 404)

      const canApproveIt = request.status === "PENDING" ? await whoCanApprove(request) : []
      return NextResponse.json({
        request,
        actions: [...actionsFor(request, actorOf(who))],
        approveBlock: request.status === "PENDING" ? cannotApprove(who, request) : null,
        whoCanApprove: canApproveIt,
      })
    }

    const [requests, approvers] = await Promise.all([
      prisma.purchaseRequisition.findMany({ orderBy: { updatedAt: "desc" }, take: 2000, select: LIST_SELECT }),
      listApprovers(),
    ])

    // Names to offer in the department and supplier boxes: whatever has been typed before.
    const departments = [...new Set(requests.map(r => r.department.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b))
    const suppliers = [...new Set(requests.map(r => r.supplierName.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b))

    return NextResponse.json({
      requests, approvers, departments, suppliers,
      me: { userId: who.userId, name: who.name, isAdmin: who.isAdmin, isApprover: !!who.approver, limitPence: who.approver?.limitPence ?? null },
    })
  } catch (e: any) {
    if (missingTable(e)) return NextResponse.json({ requests: [], approvers: [], departments: [], suppliers: [], needsMigration: true })
    if (!e?.http) console.error("purchase-orders GET:", e)
    return err(e)
  }
}

export async function POST(req: NextRequest) {
  try {
    const who = await requirePurchaseOrders()
    const b = await req.json()

    if (b.duplicateOf) {
      const from = await prisma.purchaseRequisition.findUnique({ where: { id: String(b.duplicateOf) }, include: { lines: { orderBy: { position: "asc" } } } })
      if (!from) return fail(GONE, 404)

      const copied = linesForSave(from.lines.map(l => ({ description: l.description, qty: l.qty, unitPence: l.unitPence, vatRate: l.vatRate })), from.pricesIncVat)
      const made = await prisma.purchaseRequisition.create({
        data: {
          title: from.title, reason: from.reason, department: from.department, nominalCode: from.nominalCode, deliverTo: from.deliverTo,
          supplierName: from.supplierName, supplierContact: from.supplierContact, supplierEmail: from.supplierEmail,
          supplierPhone: from.supplierPhone, supplierAddress: from.supplierAddress, quoteRef: from.quoteRef,
          pricesIncVat: from.pricesIncVat, ...copied.totals,
          status: "DRAFT", requestedById: who.userId, requestedByName: who.name,
          lines: { create: copied.rows },
        },
        select: { id: true, ref: true },
      })

      await logEvent(made.id, who, "created", `${prRef(made.ref)} made as a copy of ${prRef(from.ref)}`)
      return NextResponse.json({ id: made.id, ref: made.ref })
    }

    const data = requestFields(b)
    const lines = requestLines(b.lines) ?? []
    const { rows, totals } = linesForSave(lines, !!data.pricesIncVat)

    if (!data.title && !data.supplierName && !rows.length) return fail("Give it at least what it's for, the supplier or a line.")

    const made = await prisma.purchaseRequisition.create({
      data: { ...data, ...totals, status: "DRAFT", requestedById: who.userId, requestedByName: who.name, lines: { create: rows } },
      select: { id: true, ref: true },
    })
    await logEvent(made.id, who, "created", `${prRef(made.ref)} made, ${money(totals.totalPence)}`)

    if (b.submit) {
      const missing = notReady({ title: data.title ?? "", supplierName: data.supplierName ?? "", totalPence: totals.totalPence }, rows.length)
      if (missing.length) {
        return NextResponse.json({ id: made.id, ref: made.ref, warning: `Saved as a draft. Before it can go for approval, ${missing.join(", ")}.` })
      }
      return NextResponse.json({ id: made.id, ref: made.ref, ...(await submit(made.id, who)) })
    }

    return NextResponse.json({ id: made.id, ref: made.ref })
  } catch (e: any) {
    if (missingTable(e)) return fail(WAITING, 503)
    if (!e?.http) console.error("purchase-orders POST:", e)
    return err(e)
  }
}

/** Draft → waiting for approval. Says so when nobody on the approvers list can approve it yet. */
async function submit(id: string, who: PoUser): Promise<{ warning?: string }> {
  const r = await prisma.purchaseRequisition.findUnique({ where: { id }, include: { _count: { select: { lines: true } } } })
  if (!r) throw Object.assign(new Error(GONE), { http: 404 })

  const missing = notReady(r, r._count.lines)
  if (missing.length) throw Object.assign(new Error(`Before it can go for approval, ${missing.join(", ")}.`), { http: 400 })

  const moved = await prisma.purchaseRequisition.updateMany({
    where: { id, status: "DRAFT" },
    data: {
      status: "PENDING", submittedAt: new Date(),
      decidedById: null, decidedByName: null, decidedAt: null, decisionNote: null, approvedTotalPence: null,
    },
  })
  if (!moved.count) throw Object.assign(new Error(MOVED), { http: 409 })

  await logEvent(id, who, "submitted", `Sent for approval, ${money(r.totalPence)}`)

  const names = await whoCanApprove(r)
  if (!names.length) {
    return { warning: `Nobody on the approvers list can approve ${money(r.totalPence)} yet, so it will wait until an admin adds someone with a high enough limit.` }
  }
  return {}
}

export async function PUT(req: NextRequest) {
  try {
    const who = await requirePurchaseOrders()
    const b = await req.json()
    if (!b.id) return fail("Missing id")

    const before = await prisma.purchaseRequisition.findUnique({ where: { id: String(b.id) }, include: { lines: { orderBy: { position: "asc" } } } })
    if (!before) return fail(GONE, 404)

    const can = actionsFor(before, actorOf(who))
    const action = String(b.action ?? "") as PoAction | "note" | ""
    const reason = str(b.reason, 2000) ?? ""
    const label = (s: string) => PO_STATUS_LABEL[s as PoStatus] ?? s

    // Moves a request from the status it was read in to another. If someone else moved it first,
    // nothing is written and the page is told to reload.
    const move = async (data: Record<string, any>, kind: string, text: string) => {
      const moved = await prisma.purchaseRequisition.updateMany({ where: { id: before.id, status: before.status }, data })
      if (!moved.count) return fail(MOVED, 409)
      await logEvent(before.id, who, kind, text)
      return NextResponse.json({ ok: true })
    }
    const refuse = (what: string) => fail(`You can't ${what} this request while it's ${label(before.status).toLowerCase()}.`, 403)

    if (action === "note") {
      const text = str(b.text, 4000)
      if (!text) return fail("Write the note first.")
      await logEvent(before.id, who, "note", text)
      return NextResponse.json({ ok: true })
    }

    if (action === "submit") {
      if (!can.has("submit")) return refuse("send")
      return NextResponse.json({ ok: true, ...(await submit(before.id, who)) })
    }

    if (action === "withdraw") {
      if (!can.has("withdraw")) return refuse("withdraw")
      return move({ status: "DRAFT", submittedAt: null }, "withdrawn", `Taken back to change it${reason ? `: ${reason}` : ""}`)
    }

    if (action === "approve") {
      const block = cannotApprove(who, before)
      if (block) return fail(block, 403)

      // Taken back, changed and sent again while the approver had the old version open.
      const seen = b.seenSubmittedAt
      if (seen !== undefined && (before.submittedAt?.toISOString() ?? null) !== seen) {
        return fail("It's been changed and sent again since you opened it. Have another look before approving.", 409)
      }

      // The PO number is given in the same transaction as the approval, and only the first time.
      const [moved] = await prisma.$transaction([
        prisma.purchaseRequisition.updateMany({
          where: { id: before.id, status: "PENDING", totalPence: before.totalPence },
          data: {
            status: "APPROVED", decidedById: who.userId, decidedByName: who.name, decidedAt: new Date(),
            decisionNote: reason || null, approvedTotalPence: before.totalPence,
          },
        }),
        prisma.$executeRaw`UPDATE "PurchaseRequisition" SET "poNumber" = nextval('"PurchaseRequisition_po_seq"') WHERE "id" = ${before.id} AND "status" = 'APPROVED' AND "poNumber" IS NULL`,
      ])
      if (!moved.count) return fail(MOVED, 409)

      const after = await prisma.purchaseRequisition.findUnique({ where: { id: before.id }, select: { poNumber: true } })
      await logEvent(before.id, who, "approved", `Approved, ${money(before.totalPence)}${after?.poNumber ? `, ${poRef(after.poNumber)}` : ""}${reason ? `: ${reason}` : ""}`)
      return NextResponse.json({ ok: true, poNumber: after?.poNumber ?? null })
    }

    if (action === "reject" || action === "sendback") {
      if (!can.has(action)) {
        if (before.requestedById === who.userId) return fail("Nobody can decide on their own request.", 403)
        return fail(before.status === "PENDING" ? "Only someone on the approvers list can do that." : "It isn't waiting for approval.", 403)
      }
      if (!reason) return fail(action === "reject" ? "Say why it's rejected, so they know." : "Say what needs changing, so they know.")

      const decided = { decidedById: who.userId, decidedByName: who.name, decidedAt: new Date(), decisionNote: reason }
      return action === "reject"
        ? move({ ...decided, status: "REJECTED", closedAt: new Date() }, "rejected", `Rejected: ${reason}`)
        : move({ ...decided, status: "DRAFT", submittedAt: null }, "sentback", `Sent back for changes: ${reason}`)
    }

    if (action === "reopen") {
      if (!can.has("reopen")) return refuse("re-open")
      return move(
        { status: "DRAFT", submittedAt: null, approvedTotalPence: null, decidedById: null, decidedByName: null, decidedAt: null, decisionNote: null },
        "reopened",
        `Re-opened for changes. The approval is cleared and it needs approving again${before.poNumber ? ` (it keeps ${poRef(before.poNumber)})` : ""}${reason ? `: ${reason}` : ""}`,
      )
    }

    if (action === "ordered") {
      if (!can.has("ordered")) return refuse("mark as ordered")
      const orderRef = str(b.orderRef, 120) ?? ""
      const on = day(b.orderedOn) ?? new Date()
      return move(
        { status: "ORDERED", orderedAt: on, orderedByName: who.name, orderRef },
        "ordered",
        `Ordered${orderRef ? `, order ref ${orderRef}` : ""}${reason ? `: ${reason}` : ""}`,
      )
    }

    if (action === "unorder") {
      if (!can.has("unorder")) return refuse("undo the order on")
      return move({ status: "APPROVED", orderedAt: null, orderedByName: null }, "undo", "Marked as not ordered yet")
    }

    if (action === "received") {
      if (!can.has("received")) return refuse("mark as received")
      const on = day(b.receivedOn) ?? new Date()
      const data: Record<string, any> = { status: "RECEIVED", receivedAt: on, receivedByName: who.name, closedAt: new Date() }
      if (before.status === "APPROVED") Object.assign(data, { orderedAt: on, orderedByName: who.name })
      return move(data, "received", `Received${reason ? `: ${reason}` : ""}`)
    }

    if (action === "unreceive") {
      if (!can.has("unreceive")) return refuse("undo receiving")
      return move({ status: "ORDERED", receivedAt: null, receivedByName: null, closedAt: null }, "undo", "Marked as not received yet")
    }

    if (action === "cancel") {
      if (!can.has("cancel")) return refuse("cancel")
      if (before.status !== "DRAFT" && !reason) return fail("Say why it's cancelled.")
      return move({ status: "CANCELLED", closedAt: new Date() }, "cancelled", `Cancelled${reason ? `: ${reason}` : ""}`)
    }

    if (action) return fail("Not something a request can do.")

    // Amending a draft.
    if (!can.has("edit")) {
      if (before.status !== "DRAFT") return fail(`It can only be changed while it's a draft. ${before.status === "PENDING" ? "Take it back first." : "Re-open it first."}`, 403)
      return fail("Only the person who asked for it, or an admin, can change it.", 403)
    }

    const data = requestFields(b)
    const lines = requestLines(b.lines)
    const pricesIncVat = data.pricesIncVat ?? before.pricesIncVat
    const beforeLines = before.lines.map(l => ({ description: l.description, qty: l.qty, unitPence: l.unitPence, vatRate: l.vatRate }))
    const { rows, totals } = linesForSave(lines ?? beforeLines, pricesIncVat)

    const updated = await prisma.$transaction(async tx => {
      const moved = await tx.purchaseRequisition.updateMany({ where: { id: before.id, status: "DRAFT" }, data: { ...data, ...totals } })
      if (!moved.count) return false
      if (lines || data.pricesIncVat !== undefined) {
        await tx.purchaseRequisitionLine.deleteMany({ where: { requisitionId: before.id } })
        if (rows.length) await tx.purchaseRequisitionLine.createMany({ data: rows.map(r => ({ ...r, requisitionId: before.id })) })
      }
      return true
    })
    if (!updated) return fail(MOVED, 409)

    const text = [describeChanges(before, data), describeLineChange(beforeLines, lines ?? beforeLines, before.totalPence, totals.totalPence)].filter(Boolean).join("; ")
    if (text) await logEvent(before.id, who, "change", text)
    return NextResponse.json({ ok: true })
  } catch (e: any) {
    if (missingTable(e)) return fail(WAITING, 503)
    if (!e?.http) console.error("purchase-orders PUT:", e)
    return err(e)
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const who = await requirePurchaseOrders()
    if (!who.isAdmin) return fail("Only an admin can delete a request. Cancel it instead, which keeps its history.", 403)

    const { id } = await req.json()
    if (!id) return fail("Missing id")

    const r = await prisma.purchaseRequisition.findUnique({ where: { id: String(id) }, select: { id: true, ref: true, poNumber: true, fileKeys: true, title: true, totalPence: true, requestedByName: true } })
    if (!r) return NextResponse.json({ ok: true })

    await prisma.purchaseRequisition.delete({ where: { id: r.id } })
    const what = [r.title || "untitled", money(r.totalPence), r.requestedByName ? `asked for by ${r.requestedByName}` : ""].filter(Boolean).join(", ")
    await logEvent(null, who, "deleted", `Deleted ${prRef(r.ref)}${r.poNumber ? ` (${poRef(r.poNumber)})` : ""}: ${what}`)
    if (r.fileKeys.length) await deleteObjectsFromR2(r.fileKeys).catch(e => console.warn("purchase-orders DELETE: files not removed", e?.message))
    return NextResponse.json({ ok: true })
  } catch (e: any) {
    if (!e?.http) console.error("purchase-orders DELETE:", e)
    return err(e)
  }
}
