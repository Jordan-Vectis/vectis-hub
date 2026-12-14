import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { isCronRequest } from "@/lib/cron-auth"
import { r2 } from "@/lib/r2"
import { GetObjectCommand } from "@aws-sdk/client-s3"
import { isSafeInlineType, needsJpegCopy } from "@/lib/media"
import { ensureJpegCopy } from "@/lib/media-convert"
import { REFUND_PHOTO_PREFIX } from "@/lib/refunds"
import { COLLECTION_FILE_PREFIX } from "@/lib/collection-bookings-shared"
import { PO_FILE_PREFIX } from "@/lib/purchase-orders-shared"

// Streams a lot photo out of R2 behind the login.
//
// ⚠ Wrapped in try/catch per RULES.md. A key that is not in the bucket makes r2.send THROW
// NoSuchKey — it does not return an empty body — so without this an archived lot whose photo has
// since been deleted produced an HTML error page instead of a 404. That also made the `if (!body)`
// check below unreachable, which is why it looked handled and was not.
export async function GET(req: NextRequest) {
  try {
    const session = await auth()
    if (!session && !isCronRequest(req)) return new NextResponse("Unauthorized", { status: 401 })

    const key = req.nextUrl.searchParams.get("key")
    if (!key) return new NextResponse("Missing key", { status: 400 })
    // ⚠ Refund photos (customers' damage photos) are admins-only: only /api/refunds/photo serves them.
    if (key.trim().toLowerCase().startsWith(REFUND_PHOTO_PREFIX)) return new NextResponse("Not found", { status: 404 })
    // Collection booking files (vendors' items at home, staff hotel bookings) need the app: /api/collection-bookings/file.
    if (key.trim().toLowerCase().startsWith(COLLECTION_FILE_PREFIX)) return new NextResponse("Not found", { status: 404 })
    // Purchase order quotes and invoices need the app: /api/purchase-orders/file.
    if (key.trim().toLowerCase().startsWith(PO_FILE_PREFIX)) return new NextResponse("Not found", { status: 404 })

    // iPhone HEIC, scanner TIFF and camera RAW (an Induction slide image, say): a person's browser gets
    // the JPEG copy, as most browsers can't show the original (lib/media-convert.ts). ⚠ Background jobs
    // (no session) still get the ORIGINAL — the AI reads HEIC itself, and an overnight run must never
    // queue behind conversions.
    let servedKey = key
    if (session && needsJpegCopy(key)) {
      try { servedKey = await ensureJpegCopy(key) } catch { /* can't convert — send the original, as before */ }
    }
    const obj = await r2.send(new GetObjectCommand({
      Bucket: process.env.CLOUDFLARE_R2_BUCKET!,
      Key: servedKey,
    }))

    const body = obj.Body as ReadableStream | null
    if (!body) return new NextResponse("Not found", { status: 404 })

    // ⚠ The stored ContentType is whatever the UPLOADER claimed — a customer on the public photo
    // request link included — and this route is on the Hub's own address. Served as itself, an HTML
    // or SVG file would run with the viewer's login (security review, 2026-11-03). Pictures, video,
    // audio and PDF are shown; anything else is sent as a download that can't run.
    const claimed = (obj.ContentType ?? "image/jpeg").toLowerCase()
    const headers: Record<string, string> = {
      "Content-Type":           "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control":          "private, max-age=3600",
    }
    if (isSafeInlineType(claimed)) {
      headers["Content-Type"] = claimed
      // Same seal as /api/public/photo. Not on a PDF: a sandboxed page can't open the browser's PDF viewer.
      if (claimed.startsWith("image/")) headers["Content-Security-Policy"] = "default-src 'none'; sandbox"
    } else {
      const name = servedKey.split("/").pop() || "file"
      headers["Content-Disposition"] = `attachment; filename*=UTF-8''${encodeURIComponent(name)}`
    }
    return new NextResponse(body, { headers })
  } catch (e: any) {
    const missing = e?.name === "NoSuchKey" || e?.$metadata?.httpStatusCode === 404
    if (!missing) console.error("catalogue/photo-proxy error:", e)
    return new NextResponse(missing ? "Not found" : "Could not load the photo", {
      status: missing ? 404 : 500,
    })
  }
}
