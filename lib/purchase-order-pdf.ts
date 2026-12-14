import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib"
import { embedVectisLogo } from "@/lib/pdf-logo"
import { safe } from "@/lib/goods-in/pdf"

// An approved purchase request as a purchase order to send to the supplier, on A4 with the Vectis
// header and footer used by the other printouts. Server only. The standard fonts are WinAnsi only,
// so every string goes through safe().

const NAVY = rgb(0.18, 0.196, 0.557)
const INK = rgb(0.1, 0.1, 0.1)
const MUTED = rgb(0.38, 0.38, 0.38)
const LINE = rgb(0.75, 0.75, 0.75)
const TINT = rgb(0.95, 0.96, 0.99)

const COMPANY_LINE = "Fleck Way, Stockton-on-Tees, TS17 9JZ | (+44) 01642 750 616 | Admin@Vectis.co.uk | www.vectis.co.uk"
const COMPANY_REG = "Registered in England and Wales No. 03298762, VAT No. 647566303"
const OUR_ADDRESS = "Vectis Auctions\nFleck Way\nStockton-on-Tees\nTS17 9JZ"

const A4: [number, number] = [595.28, 841.89]
const M = 40

export type PoPdfInput = {
  poRef: string
  prRef: string
  title: string
  department: string
  nominalCode: string
  neededBy: Date | null
  deliverTo: string
  supplierName: string
  supplierContact: string
  supplierEmail: string
  supplierPhone: string
  supplierAddress: string
  quoteRef: string
  pricesIncVat: boolean
  lines: { description: string; qty: number; unitPence: number; vatRate: number; netPence: number; vatPence: number }[]
  netPence: number
  vatPence: number
  totalPence: number
  requestedByName: string
  approvedByName: string
  approvedAt: Date | null
  orderRef: string
  statusLabel: string
  printedBy: string
}

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const out: string[] = []
  const fits = (t: string) => font.widthOfTextAtSize(t, size) <= width

  for (const para of safe(text).split("\n")) {
    const words = para.split(/\s+/).filter(Boolean)
    let line = ""
    for (let w of words) {
      const t = line ? `${line} ${w}` : w
      if (fits(t)) { line = t; continue }
      if (line) { out.push(line); line = "" }
      while (!fits(w) && w.length > 1) {
        let n = w.length - 1
        while (n > 1 && !fits(w.slice(0, n))) n--
        out.push(w.slice(0, n))
        w = w.slice(n)
      }
      line = w
    }
    out.push(line)
  }
  return out
}

const fullDay = (d: Date | null) => (d ? new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" }).format(d) : "")
const londonDay = (d: Date | null) => (d ? new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", day: "numeric", month: "long", year: "numeric" }).format(d) : "")
const stamp = (d: Date) => new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(d)
const pounds = (p: number) => `£${(p / 100).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const qtyText = (q: number) => (Number.isInteger(q) ? String(q) : q.toFixed(2).replace(/0$/, ""))

export async function buildPurchaseOrderPdf(po: PoPdfInput): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  doc.setTitle(`Purchase order ${po.poRef}${po.supplierName ? ` - ${safe(po.supplierName)}` : ""}`)
  doc.setAuthor("Vectis Auctions")

  const font = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  const logo = await embedVectisLogo(doc)

  const W = A4[0] - 2 * M
  const TOP = A4[1] - M - 72
  const BOTTOM = M + 40

  let page!: PDFPage
  let y = 0
  const newPage = () => { page = doc.addPage(A4); y = TOP }
  const need = (h: number) => { if (y - h < BOTTOM) newPage() }
  const right = (text: string, x: number, yy: number, size: number, f: PDFFont = font, color = INK) =>
    page.drawText(text, { x: x - f.widthOfTextAtSize(text, size), y: yy, size, font: f, color })

  newPage()

  // Supplier on the left, where it goes on the right.
  {
    const gap = 16
    const boxW = (W - gap) / 2
    const supplier = [po.supplierName, po.supplierContact ? `FAO ${po.supplierContact}` : "", po.supplierAddress, po.supplierPhone, po.supplierEmail]
      .filter(s => s.trim()).join("\n")
    const deliver = po.deliverTo.trim() || OUR_ADDRESS

    const left = wrap(supplier || "Not given", font, 10, boxW - 20)
    const rightLines = wrap(deliver, font, 10, boxW - 20)
    const h = 26 + Math.max(left.length, rightLines.length) * 13.5 + 8

    const box = (x: number, title: string, lines: string[]) => {
      page.drawRectangle({ x, y: y - h, width: boxW, height: h, color: TINT, borderColor: LINE, borderWidth: 0.6 })
      page.drawText(title, { x: x + 10, y: y - 16, size: 9, font: bold, color: NAVY })
      let yy = y - 22
      lines.forEach((l, i) => {
        page.drawText(l, { x: x + 10, y: yy - 10, size: 10, font: i === 0 ? bold : font, color: INK })
        yy -= 13.5
      })
    }
    box(M, "SUPPLIER", left)
    box(M + boxW + gap, "DELIVER TO", rightLines)
    y -= h + 14
  }

  // The order's details in two columns.
  {
    const pairs: [string, string][] = [
      ["PO number", po.poRef],
      ["Order date", londonDay(po.approvedAt)],
      ["Needed by", fullDay(po.neededBy)],
      ["Your quote", po.quoteRef],
      ["Our reference", po.prRef],
      ["Department", po.department],
      ["Requested by", po.requestedByName],
      ["Nominal code", po.nominalCode],
    ].filter(([, v]) => v.trim()) as [string, string][]

    const colW = W / 2
    for (let i = 0; i < pairs.length; i += 2) {
      need(16)
      for (let c = 0; c < 2; c++) {
        const p = pairs[i + c]
        if (!p) continue
        const x = M + c * colW
        page.drawText(p[0], { x, y: y - 10, size: 8.5, font: bold, color: MUTED })
        const v = wrap(p[1], font, 10, colW - 100)[0] ?? ""
        page.drawText(v, { x: x + 90, y: y - 10, size: 10, font: p[0] === "PO number" ? bold : font, color: INK })
      }
      y -= 16
    }
    y -= 6
  }

  if (po.title.trim()) {
    need(20)
    for (const l of wrap(po.title, bold, 11, W)) {
      need(15)
      page.drawText(l, { x: M, y: y - 11, size: 11, font: bold, color: INK })
      y -= 15
    }
    y -= 4
  }

  // The lines.
  const col = { qty: M + W - 250, unit: M + W - 165, vat: M + W - 95, net: M + W }
  const descW = col.qty - M - 30
  const tableHead = () => {
    need(24)
    page.drawRectangle({ x: M, y: y - 18, width: W, height: 18, color: NAVY })
    const th = (t: string, x: number, alignRight = true) => {
      if (alignRight) right(t, x - 4, y - 12.5, 8.5, bold, rgb(1, 1, 1))
      else page.drawText(t, { x, y: y - 12.5, size: 8.5, font: bold, color: rgb(1, 1, 1) })
    }
    th("DESCRIPTION", M + 6, false)
    th("QTY", col.qty)
    th(po.pricesIncVat ? "UNIT (INC VAT)" : "UNIT PRICE", col.unit)
    th("VAT", col.vat)
    th("NET", col.net)
    y -= 22
  }

  tableHead()
  for (const l of po.lines) {
    const lines = wrap(l.description || "-", font, 9.5, descW)
    const h = lines.length * 12.5 + 6
    if (y - h < BOTTOM) { newPage(); tableHead() }

    lines.forEach((t, i) => page.drawText(t, { x: M + 6, y: y - 10 - i * 12.5, size: 9.5, font, color: INK }))
    right(qtyText(l.qty), col.qty - 4, y - 10, 9.5)
    right(pounds(l.unitPence), col.unit - 4, y - 10, 9.5)
    right(l.vatRate ? `${l.vatRate}%` : "None", col.vat - 4, y - 10, 9.5)
    right(pounds(l.netPence), col.net - 4, y - 10, 9.5)
    y -= h
    page.drawLine({ start: { x: M, y: y + 2 }, end: { x: M + W, y: y + 2 }, thickness: 0.4, color: LINE })
  }

  // Totals, right-aligned under the table.
  need(64)
  y -= 6
  const total = (label: string, value: string, f: PDFFont, size: number) => {
    right(label, col.vat - 4, y - size, size, f, f === bold ? INK : MUTED)
    right(value, col.net - 4, y - size, size, f)
    y -= size + 6
  }
  total("Net", pounds(po.netPence), font, 10)
  total("VAT", pounds(po.vatPence), font, 10)
  page.drawLine({ start: { x: col.unit, y: y + 2 }, end: { x: M + W, y: y + 2 }, thickness: 0.6, color: NAVY })
  y -= 2
  total("Total", pounds(po.totalPence), bold, 12)

  // Who approved it and what we ask of the supplier.
  y -= 10
  need(50)
  const approved = `Approved by ${po.approvedByName || "-"}${po.approvedAt ? ` on ${londonDay(po.approvedAt)}` : ""}.`
  page.drawText(safe(approved), { x: M, y: y - 10, size: 10, font, color: INK })
  y -= 18
  for (const l of wrap(`Please quote ${po.poRef} on your invoice and delivery note.`, bold, 10, W)) {
    page.drawText(l, { x: M, y: y - 10, size: 10, font: bold, color: NAVY })
    y -= 14
  }
  if (po.statusLabel !== "Approved, not ordered") {
    page.drawText(safe(`Status in the Hub: ${po.statusLabel}${po.orderRef ? `, order ref ${po.orderRef}` : ""}`), { x: M, y: y - 9, size: 8.5, font, color: MUTED })
    y -= 14
  }

  // The header and footer on every page.
  const pages = doc.getPages()
  const logoH = 46
  const logoW = (logo.width / logo.height) * logoH
  const printed = safe(`Printed ${stamp(new Date())} by ${po.printedBy}`)

  pages.forEach((p, i) => {
    p.drawImage(logo, { x: M, y: A4[1] - M - logoH, width: logoW, height: logoH })

    const title = "PURCHASE ORDER"
    p.drawText(title, { x: A4[0] - M - bold.widthOfTextAtSize(title, 14), y: A4[1] - M - 16, size: 14, font: bold, color: INK })
    const ref = safe(po.poRef)
    p.drawText(ref, { x: A4[0] - M - bold.widthOfTextAtSize(ref, 12), y: A4[1] - M - 34, size: 12, font: bold, color: NAVY })
    p.drawText(printed, { x: A4[0] - M - font.widthOfTextAtSize(printed, 8), y: A4[1] - M - 48, size: 8, font, color: MUTED })
    p.drawLine({ start: { x: M, y: A4[1] - M - 60 }, end: { x: A4[0] - M, y: A4[1] - M - 60 }, thickness: 0.8, color: NAVY })

    p.drawLine({ start: { x: M, y: M + 30 }, end: { x: A4[0] - M, y: M + 30 }, thickness: 0.5, color: LINE })
    const foot = (s: string, yy: number) => p.drawText(s, { x: (A4[0] - font.widthOfTextAtSize(s, 7.5)) / 2, y: yy, size: 7.5, font, color: MUTED })
    foot(COMPANY_LINE, M + 18)
    foot(COMPANY_REG, M + 8)
    const pn = `Page ${i + 1} of ${pages.length}`
    p.drawText(pn, { x: A4[0] - M - font.widthOfTextAtSize(pn, 7.5), y: M - 4, size: 7.5, font, color: MUTED })
  })

  return doc.save()
}
