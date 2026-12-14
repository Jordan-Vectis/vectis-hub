import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { uploadBufferToR2, deleteObjectsFromR2, getSignedImageUrl } from "@/lib/r2"
import { normaliseImageUpload } from "@/lib/media-convert"
import { requirePurchaseOrders, logEvent, actionsFor, actorOf, PO_FILE_PREFIX, PO_FILE_RE } from "@/lib/purchase-orders"

export const maxDuration = 60

// /api/purchase-orders/file. Quotes, invoices and delivery notes on a request.
// POST   form { file, requestId }   stored in R2 and put on the request
// GET    ?key=…                     a 15-minute signed link to it
// DELETE { key }                    taken off the request and out of R2
//
// The only way these files are served: they need the Purchase orders app, so the general photo
// routes refuse this prefix. A file can be added at any time before the request is rejected or
// cancelled, but only taken off while it's a draft (or by an admin), so the quote a request was
// approved on stays with it.

const MAX_BYTES = 20 * 1024 * 1024
const MAX_FILES = 20
const ALLOWED = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "application/pdf"]
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" }

const err = (e: any) => NextResponse.json({ error: e?.message ?? "Unknown error" }, { status: e?.http ?? 500 })
const fail = (message: string, status = 400) => NextResponse.json({ error: message }, { status })

export async function GET(req: NextRequest) {
  try {
    await requirePurchaseOrders()
    const key = req.nextUrl.searchParams.get("key") ?? ""
    if (!PO_FILE_RE.test(key)) return fail("That isn't a purchase order file.")

    const res = NextResponse.redirect(await getSignedImageUrl(key, 900), 302)
    res.headers.set("Cache-Control", "private, no-store")
    res.headers.set("Referrer-Policy", "no-referrer")
    return res
  } catch (e: any) {
    if (!e?.http) console.error("purchase-orders/file GET:", e)
    return err(e)
  }
}

export async function POST(req: NextRequest) {
  try {
    const who = await requirePurchaseOrders()
    const form = await req.formData()
    const file = form.get("file") as File | null
    const requestId = String(form.get("requestId") ?? "")
    if (!file) return fail("No file")
    if (!requestId) return fail("Missing requestId")

    const rawType = (file.type || "").toLowerCase()
    if (!ALLOWED.includes(rawType)) return fail("Upload a PDF or a photo (JPEG, PNG, WebP or iPhone HEIC).", 415)
    if (file.size > MAX_BYTES) return fail("That file is over 20MB.", 413)

    const r = await prisma.purchaseRequisition.findUnique({ where: { id: requestId }, select: { id: true, status: true, fileKeys: true } })
    if (!r) return fail("That request isn't there. It may have been deleted.", 404)
    if (r.status === "REJECTED" || r.status === "CANCELLED") return fail("Files can't be added to a request that's been rejected or cancelled.")
    if (r.fileKeys.length >= MAX_FILES) return fail(`This request already has ${MAX_FILES} files. Remove one first.`)

    // An iPhone photo is stored as a JPEG so every browser can show it.
    const { buf, type } = await normaliseImageUpload(Buffer.from(await file.arrayBuffer()), file.name || "file", rawType)
    const ext = EXT[type]
    if (!ext) return fail("That file couldn't be read. Try saving it as a PDF or a JPEG.", 415)

    const key = `${PO_FILE_PREFIX}${r.id}/${Date.now()}-${Math.random().toString(36).slice(2, 10).padEnd(8, "0")}.${ext}`
    await uploadBufferToR2(buf, key, type)

    await prisma.purchaseRequisition.update({ where: { id: r.id }, data: { fileKeys: { push: key } }, select: { id: true } })
    const name = (file.name || "").slice(0, 120)
    await logEvent(r.id, who, "file", `Added ${type === "application/pdf" ? "a PDF" : "a photo"}${name ? ` (${name})` : ""}`)
    return NextResponse.json({ key })
  } catch (e: any) {
    if (!e?.http) console.error("purchase-orders/file POST:", e)
    return err(e)
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const who = await requirePurchaseOrders()
    const { key } = await req.json()
    const k = String(key ?? "")
    if (!PO_FILE_RE.test(k)) return fail("That isn't a purchase order file.")

    const r = await prisma.purchaseRequisition.findUnique({ where: { id: k.split("/")[1] }, select: { id: true, status: true, requestedById: true, totalPence: true, fileKeys: true } })
    if (!r || !r.fileKeys.includes(k)) return fail("That file isn't on the request any more.", 404)

    if (!actionsFor(r, actorOf(who)).has("edit") && !who.isAdmin) {
      return fail("Files can only be taken off while the request is a draft, by the person who asked for it.", 403)
    }

    await prisma.purchaseRequisition.update({ where: { id: r.id }, data: { fileKeys: r.fileKeys.filter(x => x !== k) }, select: { id: true } })
    await logEvent(r.id, who, "file", k.endsWith(".pdf") ? "Removed a PDF" : "Removed a photo")
    await deleteObjectsFromR2([k]).catch(e => console.warn("purchase-orders/file DELETE: not removed from R2", e?.message))
    return NextResponse.json({ ok: true })
  } catch (e: any) {
    if (!e?.http) console.error("purchase-orders/file DELETE:", e)
    return err(e)
  }
}
