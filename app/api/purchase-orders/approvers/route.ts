import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { hasAppAccess } from "@/lib/apps"
import { requirePurchaseOrders, missingTable, listApprovers, logEvent, parsePence, limitLabel } from "@/lib/purchase-orders"

// /api/purchase-orders/approvers. Everyone with the app can see who approves and up to what;
// only an admin changes the list. Every change goes on the log with who made it.
// GET                         the approvers, the people who could be added, and the log
// PUT    { userId, limit }    add someone or change their limit ("" = no limit)
// DELETE { userId }           take someone off the list

const err = (e: any) => NextResponse.json({ error: e?.message ?? "Unknown error" }, { status: e?.http ?? 500 })
const fail = (message: string, status = 400) => NextResponse.json({ error: message }, { status })
const ADMINS_ONLY = "Only an admin can change who approves purchase orders."

export async function GET() {
  try {
    const who = await requirePurchaseOrders()
    const approvers = await listApprovers()

    // Anyone who can open the app can be made an approver.
    const users = await prisma.user.findMany({ select: { id: true, name: true, email: true, role: true, allowedApps: true }, orderBy: { name: "asc" } })
    const people = users
      .filter(u => hasAppAccess(u.role, u.allowedApps, "PURCHASE_ORDERS"))
      .map(u => ({ userId: u.id, name: u.name || u.email }))

    const log = who.isAdmin
      ? await prisma.purchaseRequisitionEvent.findMany({ where: { requisitionId: null }, orderBy: { at: "desc" }, take: 100 })
      : []

    return NextResponse.json({ approvers, people, log, canChange: who.isAdmin })
  } catch (e: any) {
    if (missingTable(e)) return NextResponse.json({ approvers: [], people: [], log: [], canChange: false, needsMigration: true })
    if (!e?.http) console.error("purchase-orders/approvers GET:", e)
    return err(e)
  }
}

export async function PUT(req: NextRequest) {
  try {
    const who = await requirePurchaseOrders()
    if (!who.isAdmin) return fail(ADMINS_ONLY, 403)

    const b = await req.json()
    const userId = String(b.userId ?? "")
    const u = userId ? await prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true, email: true } }) : null
    if (!u) return fail("Pick a person from the list.")

    const raw = String(b.limit ?? "").trim()
    const limitPence = raw ? parsePence(raw) : null
    if (raw && (limitPence == null || limitPence <= 0)) return fail("Type the limit as an amount, like 500, or leave it empty for no limit.")

    const before = await prisma.purchaseApprover.findUnique({ where: { userId } })
    const name = u.name || u.email

    await prisma.purchaseApprover.upsert({
      where: { userId },
      create: { userId, name, limitPence, addedByName: who.name },
      update: { name, limitPence },
    })

    if (!before) await logEvent(null, who, "approver", `Added ${name} as an approver, ${limitLabel(limitPence)}`)
    else if (before.limitPence !== limitPence) await logEvent(null, who, "approver", `Changed ${name}'s limit: ${limitLabel(before.limitPence)} → ${limitLabel(limitPence)}`)

    return NextResponse.json({ ok: true })
  } catch (e: any) {
    if (missingTable(e)) return fail("A database update is waiting. An admin presses Run Migrations on the Admin page.", 503)
    if (!e?.http) console.error("purchase-orders/approvers PUT:", e)
    return err(e)
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const who = await requirePurchaseOrders()
    if (!who.isAdmin) return fail(ADMINS_ONLY, 403)

    const { userId } = await req.json()
    const row = await prisma.purchaseApprover.findUnique({ where: { userId: String(userId ?? "") } })
    if (!row) return NextResponse.json({ ok: true })

    await prisma.purchaseApprover.delete({ where: { userId: row.userId } })
    await logEvent(null, who, "approver", `Took ${row.name || "someone"} off the approvers list`)
    return NextResponse.json({ ok: true })
  } catch (e: any) {
    if (!e?.http) console.error("purchase-orders/approvers DELETE:", e)
    return err(e)
  }
}
