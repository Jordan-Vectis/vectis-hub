"use client"

import { useEffect, useState } from "react"
import { saveAiFlagNote, saveLotDescription } from "@/lib/actions/catalogue"
import LotPhotoViewer from "@/components/lot-photo-viewer"

type Lot = {
  id: string
  barcode: string | null
  keyPoints: string | null
  description: string
  aiFlagNote: string | null
  imageUrls: string[]
  createdByName: string | null
}

const message = "text-gray-900 dark:text-gray-100"

const plainButton = "min-h-12 px-6 rounded-xl border border-gray-300 dark:border-gray-700 font-semibold disabled:opacity-40"

const mainButton = "min-h-12 px-6 rounded-xl bg-[#2AB4A6] text-[#1C1C1E] font-semibold disabled:opacity-40"

export default function TabletReview({ auctionId, userName }: { auctionId: string; userName: string }) {
  const [lots, setLots] = useState<Lot[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [index, setIndex] = useState(0)
  const [saving, setSaving] = useState(false)
  const [draft, setDraft] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [openPhoto, setOpenPhoto] = useState<number | null>(null)
  const [mineOnly, setMineOnly] = useState(true)

  useEffect(() => {
    fetch(`/api/catalogue/review-lots?auctionId=${encodeURIComponent(auctionId)}`)
      .then(r => r.json())
      .then(data => {
        if (data.error) setError(data.error)
        else setLots(data.lots ?? [])
      })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false))
  }, [auctionId])

  const allFlagged = lots.filter(l => l.aiFlagNote)
  const myFlagged = allFlagged.filter(l => l.createdByName === userName)
  const flagged = mineOnly ? myFlagged : allFlagged

  function show(mine: boolean) {
    setMineOnly(mine)
    setIndex(0)
  }

  if (loading) return <p className={message}>Loading…</p>
  if (error) return <p className="text-red-600 dark:text-red-400">{error}</p>

  if (allFlagged.length === 0) {
    return <p className={message}>No lots in this sale are flagged by the AI.</p>
  }

  if (flagged.length === 0) {
    return (
      <div className={message}>
        <p>None of the lots you catalogued in this sale are flagged by the AI.</p>

        <p className="mt-2 text-gray-500 dark:text-gray-400">
          {allFlagged.length} flagged {allFlagged.length === 1 ? "lot was" : "lots were"} catalogued by other people.
        </p>

        <button type="button" onClick={() => show(false)} className={`mt-4 ${plainButton}`}>
          Show all flagged lots
        </button>
      </div>
    )
  }

  const lot = flagged[index]

  async function ignore() {
    setSaving(true)

    const res = await saveAiFlagNote(lot.id, null)

    setSaving(false)

    if (!res.ok) {
      setError(res.error ?? "Couldn't clear the flag.")
      return
    }

    setLots(lots.map(l => l.id === lot.id ? { ...l, aiFlagNote: null } : l))

    if (index === flagged.length - 1 && index > 0) setIndex(index - 1)
  }

  async function saveEdit() {
    if (draft === null) return

    setSaving(true)
    setSaveError(null)

    const res = await saveLotDescription(lot.id, auctionId, draft)

    setSaving(false)

    if (!res.ok) {
      setSaveError(res.error ?? "Couldn't save the description.")
      return
    }

    setLots(lots.map(l => l.id === lot.id ? { ...l, description: draft, aiFlagNote: null } : l))
    setDraft(null)

    if (index === flagged.length - 1 && index > 0) setIndex(index - 1)
  }

  return (
    <div className={message}>
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => setIndex(index - 1)}
          disabled={index === 0 || draft !== null}
          className={plainButton}
        >
          Back
        </button>

        <p className="text-lg font-semibold">Lot {index + 1} of {flagged.length}</p>

        <button
          type="button"
          onClick={() => setIndex(index + 1)}
          disabled={index === flagged.length - 1 || draft !== null}
          className={plainButton}
        >
          Next
        </button>
      </div>

      <div className="mt-4 flex gap-2">
        <button
          type="button"
          onClick={() => show(true)}
          disabled={draft !== null}
          aria-pressed={mineOnly}
          className={mineOnly ? mainButton : plainButton}
        >
          My lots ({myFlagged.length})
        </button>

        <button
          type="button"
          onClick={() => show(false)}
          disabled={draft !== null}
          aria-pressed={!mineOnly}
          className={mineOnly ? plainButton : mainButton}
        >
          All lots ({allFlagged.length})
        </button>
      </div>

      <div className="mt-4 grid gap-6 md:grid-cols-2">
        <div>
          {lot.imageUrls.length > 0 ? (
            <button type="button" onClick={() => setOpenPhoto(0)} className="relative block w-full">
              <img
                src={`/api/catalogue/photo-proxy?key=${encodeURIComponent(lot.imageUrls[0])}`}
                alt={lot.barcode ?? "Lot photo"}
                className="w-full max-h-[60vh] object-contain rounded-xl border border-gray-300 dark:border-gray-700"
              />

              <span className="absolute bottom-2 right-2 px-3 py-1 rounded-full bg-black/70 text-white text-sm">
                {lot.imageUrls.length === 1 ? "Tap to zoom" : `Tap to see all ${lot.imageUrls.length} photos`}
              </span>
            </button>
          ) : (
            <p className="p-6 rounded-xl border border-gray-300 dark:border-gray-700 text-gray-500 dark:text-gray-400">
              This lot has no photo.
            </p>
          )}
        </div>

        <div>
          <p className="text-xl font-bold">{lot.barcode}</p>

          <div className="mt-4 p-4 rounded-xl border border-orange-300 dark:border-orange-500/40 bg-orange-50 dark:bg-orange-950/30">
            <p className="text-sm font-semibold text-orange-700 dark:text-orange-300">What the AI flagged</p>

            <p className="mt-2 whitespace-pre-wrap text-orange-800 dark:text-orange-200">{lot.aiFlagNote}</p>
          </div>

          <div className="mt-4 p-4 rounded-xl border border-gray-300 dark:border-gray-700">
            <p className="text-sm font-semibold text-gray-500 dark:text-gray-400">Key points the cataloguer typed</p>

            <p className="mt-2 whitespace-pre-wrap">{lot.keyPoints?.trim() || "No key points were recorded for this lot."}</p>
          </div>

          <p className="mt-4 text-sm font-semibold text-gray-500 dark:text-gray-400">Description</p>

          {draft === null ? (
            <p className="mt-2 whitespace-pre-wrap">{lot.description}</p>
          ) : (
            <textarea
              aria-label="Description"
              value={draft}
              onChange={e => setDraft(e.target.value)}
              rows={12}
              className="mt-2 w-full p-3 text-base rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-[#2C2C2E]"
            />
          )}

          {saveError && <p role="alert" className="mt-4 text-red-600 dark:text-red-400">{saveError}</p>}
        </div>
      </div>

      <div className="sticky bottom-0 -mx-4 mt-6 px-4 py-3 flex justify-between gap-4 border-t border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-[#141416]">
        {draft === null ? (
          <>
            <button type="button" onClick={ignore} disabled={saving} className={plainButton}>
              {saving ? "Clearing the flag…" : "Ignore this flag"}
            </button>

            <button type="button" onClick={() => setDraft(lot.description)} disabled={saving} className={mainButton}>
              Edit the description
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => { setDraft(null); setSaveError(null) }}
              disabled={saving}
              className={plainButton}
            >
              Cancel
            </button>

            <button type="button" onClick={saveEdit} disabled={saving || !draft.trim()} className={mainButton}>
              {saving ? "Saving…" : "Save"}
            </button>
          </>
        )}
      </div>

      {openPhoto !== null && (
        <LotPhotoViewer
          images={lot.imageUrls}
          label={lot.barcode ?? ""}
          index={openPhoto}
          onIndex={setOpenPhoto}
          onClose={() => setOpenPhoto(null)}
        />
      )}
    </div>
  )
}
