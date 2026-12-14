import Link from "next/link"
import PurchaseOrdersClient from "./purchase-orders-client"

export const dynamic = "force-dynamic"
export const metadata = { title: "Purchase orders" }

export default async function PurchaseOrdersPage({ searchParams }: { searchParams: Promise<{ id?: string; filter?: string }> }) {
  const { id, filter } = await searchParams

  return (
    <div className="p-4 sm:p-8">
      <div className="mb-5">
        <Link href="/hub" className="text-xs text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 mb-3 inline-flex items-center gap-1">← Hub</Link>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">🧾 Purchase orders</h1>
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Ask to buy something, get it approved, then print the purchase order for the supplier.</p>
      </div>
      <PurchaseOrdersClient initialId={id ?? ""} initialFilter={filter} />
    </div>
  )
}
