-- Purchase orders: requests, their lines, who may approve them and the history of each one.
CREATE TABLE IF NOT EXISTS "PurchaseRequisition" (
    "id"                 TEXT NOT NULL PRIMARY KEY,
    "ref"                SERIAL NOT NULL,
    "poNumber"           INTEGER,
    "status"             TEXT NOT NULL DEFAULT 'DRAFT',
    "title"              TEXT NOT NULL DEFAULT '',
    "reason"             TEXT NOT NULL DEFAULT '',
    "department"         TEXT NOT NULL DEFAULT '',
    "nominalCode"        TEXT NOT NULL DEFAULT '',
    "neededBy"           TIMESTAMP(3),
    "deliverTo"          TEXT NOT NULL DEFAULT '',
    "supplierName"       TEXT NOT NULL DEFAULT '',
    "supplierContact"    TEXT NOT NULL DEFAULT '',
    "supplierEmail"      TEXT NOT NULL DEFAULT '',
    "supplierPhone"      TEXT NOT NULL DEFAULT '',
    "supplierAddress"    TEXT NOT NULL DEFAULT '',
    "quoteRef"           TEXT NOT NULL DEFAULT '',
    "pricesIncVat"       BOOLEAN NOT NULL DEFAULT false,
    "netPence"           INTEGER NOT NULL DEFAULT 0,
    "vatPence"           INTEGER NOT NULL DEFAULT 0,
    "totalPence"         INTEGER NOT NULL DEFAULT 0,
    "fileKeys"           TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "requestedById"      TEXT,
    "requestedByName"    TEXT NOT NULL DEFAULT '',
    "submittedAt"        TIMESTAMP(3),
    "decidedById"        TEXT,
    "decidedByName"      TEXT,
    "decidedAt"          TIMESTAMP(3),
    "decisionNote"       TEXT,
    "approvedTotalPence" INTEGER,
    "orderedAt"          TIMESTAMP(3),
    "orderedByName"      TEXT,
    "orderRef"           TEXT NOT NULL DEFAULT '',
    "receivedAt"         TIMESTAMP(3),
    "receivedByName"     TEXT,
    "createdAt"          TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"          TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt"           TIMESTAMP(3)
);
CREATE UNIQUE INDEX IF NOT EXISTS "PurchaseRequisition_ref_key" ON "PurchaseRequisition"("ref");
CREATE UNIQUE INDEX IF NOT EXISTS "PurchaseRequisition_poNumber_key" ON "PurchaseRequisition"("poNumber");
CREATE INDEX IF NOT EXISTS "PurchaseRequisition_status_idx" ON "PurchaseRequisition"("status");
CREATE INDEX IF NOT EXISTS "PurchaseRequisition_requestedById_idx" ON "PurchaseRequisition"("requestedById");
CREATE SEQUENCE IF NOT EXISTS "PurchaseRequisition_po_seq" START 1;
CREATE TABLE IF NOT EXISTS "PurchaseRequisitionLine" (
    "id"            TEXT NOT NULL PRIMARY KEY,
    "requisitionId" TEXT NOT NULL,
    "position"      INTEGER NOT NULL DEFAULT 0,
    "description"   TEXT NOT NULL DEFAULT '',
    "qty"           DOUBLE PRECISION NOT NULL DEFAULT 1,
    "unitPence"     INTEGER NOT NULL DEFAULT 0,
    "vatRate"       INTEGER NOT NULL DEFAULT 20,
    "netPence"      INTEGER NOT NULL DEFAULT 0,
    "vatPence"      INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "PurchaseRequisitionLine_requisitionId_fkey" FOREIGN KEY ("requisitionId") REFERENCES "PurchaseRequisition"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "PurchaseRequisitionLine_requisitionId_idx" ON "PurchaseRequisitionLine"("requisitionId");
CREATE TABLE IF NOT EXISTS "PurchaseApprover" (
    "userId"      TEXT NOT NULL PRIMARY KEY,
    "name"        TEXT NOT NULL DEFAULT '',
    "limitPence"  INTEGER,
    "addedByName" TEXT NOT NULL DEFAULT '',
    "createdAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS "PurchaseRequisitionEvent" (
    "id"            TEXT NOT NULL PRIMARY KEY,
    "requisitionId" TEXT,
    "kind"          TEXT NOT NULL,
    "text"          TEXT NOT NULL DEFAULT '',
    "byId"          TEXT,
    "byName"        TEXT NOT NULL DEFAULT '',
    "at"            TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PurchaseRequisitionEvent_requisitionId_fkey" FOREIGN KEY ("requisitionId") REFERENCES "PurchaseRequisition"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "PurchaseRequisitionEvent_requisitionId_at_idx" ON "PurchaseRequisitionEvent"("requisitionId", "at");
CREATE INDEX IF NOT EXISTS "PurchaseRequisitionEvent_kind_at_idx" ON "PurchaseRequisitionEvent"("kind", "at");
