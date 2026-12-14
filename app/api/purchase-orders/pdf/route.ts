import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { buildPurchaseOrderPdf } from "@/lib/purchase-order-pdf"
import { requirePurchaseOrders, prRef, poRef, PO_STATUS_LABEL, type PoStatus } from "@/lib/purchase-orders"

export const maxDuration = 60

// GET /api/purchase-orders/pdf?id=… An approved request as a purchase order to send to the supplier.
// Only once it's approved: a draft or a request still waiting has no PO number and nobody's approval.

const PRINTABLE: PoStatus[] = ["APPROVED", "ORDERED", "RECEIVED"]

export async function GET(req: NextRequest) {
  try {
    const who = await requirePurchaseOrders()
    const id = req.nextUrl.searchParams.get("id") ?? ""

    const r = await prisma.purchaseRequisition.findUnique({ where: { id }, include: { lines: { orderBy: { position: "asc" } } } })
    if (!r) return NextResponse.json({ error: "That request isn't there. It may have been deleted." }, { status: 404 })
    if (!PRINTABLE.includes(r.status as PoStatus) || r.poNumber == null) {
      return NextResponse.json({ error: "A purchase order can only be printed once the request is approved." }, { status: 400 })
    }

    const bytes = await buildPurchaseOrderPdf({
      poRef: poRef(r.poNumber),
      prRef: prRef(r.ref),
      title: r.title,
      department: r.department,
      nominalCode: r.nominalCode,
      neededBy: r.neededBy,
      deliverTo: r.deliverTo,
      supplierName: r.supplierName,
      supplierContact: r.supplierContact,
      supplierEmail: r.supplierEmail,
      supplierPhone: r.supplierPhone,
      supplierAddress: r.supplierAddress,
      quoteRef: r.quoteRef,
      pricesIncVat: r.pricesIncVat,
      lines: r.lines,
      netPence: r.netPence,
      vatPence: r.vatPence,
      totalPence: r.totalPence,
      requestedByName: r.requestedByName,
      approvedByName: r.decidedByName ?? "",
      approvedAt: r.decidedAt,
      orderRef: r.orderRef,
      statusLabel: PO_STATUS_LABEL[r.status as PoStatus] ?? r.status,
      printedBy: who.name,
    })

    return new NextResponse(Buffer.from(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${poRef(r.poNumber)}.pdf"`,
        "Cache-Control": "private, no-store",
      },
    })
  } catch (e: any) {
    if (!e?.http) console.error("purchase-orders/pdf:", e)
    return NextResponse.json({ error: e?.message ?? "Unknown error" }, { status: e?.http ?? 500 })
  }
}
