import { createHash } from "crypto"

// Every database change the Run Migrations button (and the admin banner) applies.
//
// Moved here from app/api/admin/run-migrations/route.ts on 2026-09-10 so the Status Centre can
// compare the SAME fingerprint — a Next route file can only export its handlers, and a copy
// would drift. ⚠ RULES.md: a Prisma migration FILE alone does nothing on Railway — every new
// table or column must ALSO be added to this array (CREATE ... IF NOT EXISTS / ADD COLUMN IF NOT EXISTS).
export const MIGRATIONS = [
  // Facilities → Vans — the collection vans, their MOT/service history and who has them out.
  `CREATE TABLE IF NOT EXISTS "Van" (
    "id"           TEXT NOT NULL PRIMARY KEY,
    "name"         TEXT NOT NULL,
    "reg"          TEXT NOT NULL DEFAULT '',
    "make"         TEXT NOT NULL DEFAULT '',
    "model"        TEXT NOT NULL DEFAULT '',
    "colour"       TEXT NOT NULL DEFAULT '',
    "year"         TEXT NOT NULL DEFAULT '',
    "fuel"         TEXT NOT NULL DEFAULT '',
    "notes"        TEXT NOT NULL DEFAULT '',
    "photoKey"     TEXT NOT NULL DEFAULT '',
    "mileage"      INTEGER,
    "motDue"       TIMESTAMP(3),
    "taxDue"       TIMESTAMP(3),
    "serviceDue"   TIMESTAMP(3),
    "insuranceDue" TIMESTAMP(3),
    "active"       BOOLEAN NOT NULL DEFAULT TRUE,
    "position"     INTEGER NOT NULL DEFAULT 0,
    "createdAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS "Van_active_idx" ON "Van"("active")`,
  `CREATE TABLE IF NOT EXISTS "VanRecord" (
    "id"            TEXT NOT NULL PRIMARY KEY,
    "vanId"         TEXT NOT NULL,
    "kind"          TEXT NOT NULL DEFAULT 'SERVICE',
    "date"          TIMESTAMP(3) NOT NULL,
    "mileage"       INTEGER,
    "costPence"     INTEGER,
    "garage"        TEXT NOT NULL DEFAULT '',
    "result"        TEXT NOT NULL DEFAULT '',
    "notes"         TEXT NOT NULL DEFAULT '',
    "fileKeys"      TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "createdByName" TEXT NOT NULL DEFAULT '',
    "createdAt"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "VanRecord_vanId_fkey" FOREIGN KEY ("vanId") REFERENCES "Van"("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "VanRecord_vanId_idx" ON "VanRecord"("vanId")`,
  `CREATE INDEX IF NOT EXISTS "VanRecord_date_idx" ON "VanRecord"("date")`,
  `CREATE TABLE IF NOT EXISTS "VanTrip" (
    "id"            TEXT NOT NULL PRIMARY KEY,
    "vanId"         TEXT NOT NULL,
    "driverName"    TEXT NOT NULL,
    "purpose"       TEXT NOT NULL DEFAULT '',
    "outAt"         TIMESTAMP(3) NOT NULL,
    "outMileage"    INTEGER,
    "inAt"          TIMESTAMP(3),
    "inMileage"     INTEGER,
    "notes"         TEXT NOT NULL DEFAULT '',
    "createdByName" TEXT NOT NULL DEFAULT '',
    "createdAt"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "VanTrip_vanId_fkey" FOREIGN KEY ("vanId") REFERENCES "Van"("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "VanTrip_vanId_inAt_idx" ON "VanTrip"("vanId", "inAt")`,
  `CREATE INDEX IF NOT EXISTS "VanTrip_outAt_idx" ON "VanTrip"("outAt")`,
  `ALTER TABLE "CatalogueLot" ADD COLUMN IF NOT EXISTS "extraDetails" TEXT`,
  `ALTER TABLE "PipelineLot" ADD COLUMN IF NOT EXISTS "appliedDesc" TEXT`,
  `ALTER TABLE "AiPreset" ADD COLUMN IF NOT EXISTS "favourite" BOOLEAN NOT NULL DEFAULT FALSE`,
  `ALTER TABLE "CatalogueLotEvent" ADD COLUMN IF NOT EXISTS "action" TEXT NOT NULL DEFAULT 'updated'`,
  `ALTER TABLE "CatalogueLotEvent" ADD COLUMN IF NOT EXISTS "source" TEXT`,
  `ALTER TABLE "CatalogueLotEvent" ADD COLUMN IF NOT EXISTS "batchId" TEXT`,
  `CREATE INDEX IF NOT EXISTS "CatalogueLotEvent_batchId_idx" ON "CatalogueLotEvent"("batchId")`,
  // Whole cataloguers hidden from the performance reports (report-only).
  `CREATE TABLE IF NOT EXISTS "ReportExcludedUser" (
    "userId"         TEXT NOT NULL,
    "excludedById"   TEXT NOT NULL,
    "excludedByName" TEXT NOT NULL,
    "excludedAt"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ReportExcludedUser_pkey" PRIMARY KEY ("userId")
  )`,
  // When the tote was created in BC (Receipt_Totes_Excel.SystemCreatedAt) —
  // drives the Manager Portal "Stock from" figure.
  `ALTER TABLE "WarehouseTote" ADD COLUMN IF NOT EXISTS "bcCreatedAt" TIMESTAMP(3)`,
  // ── Departments: auction-type links, many-to-many staff, per-sale overrides ──
  `ALTER TABLE "Department" ADD COLUMN IF NOT EXISTS "auctionTypes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[]`,
  `CREATE TABLE IF NOT EXISTS "UserDepartment" (
    "userId"       TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "createdAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "UserDepartment_pkey" PRIMARY KEY ("userId", "departmentId")
  )`,
  `CREATE INDEX IF NOT EXISTS "UserDepartment_departmentId_idx" ON "UserDepartment"("departmentId")`,
  `DO $$ BEGIN
    ALTER TABLE "UserDepartment" ADD CONSTRAINT "UserDepartment_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  EXCEPTION WHEN duplicate_object THEN NULL; END $$`,
  `DO $$ BEGIN
    ALTER TABLE "UserDepartment" ADD CONSTRAINT "UserDepartment_departmentId_fkey"
      FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  EXCEPTION WHEN duplicate_object THEN NULL; END $$`,
  // Carry the old single User.departmentId across so nobody loses their department.
  `INSERT INTO "UserDepartment" ("userId", "departmentId")
   SELECT "id", "departmentId" FROM "User" WHERE "departmentId" IS NOT NULL
   ON CONFLICT DO NOTHING`,
  `CREATE TABLE IF NOT EXISTS "CatalogueAuctionAccess" (
    "id"        TEXT NOT NULL,
    "auctionId" TEXT NOT NULL,
    "userId"    TEXT NOT NULL,
    "grantedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CatalogueAuctionAccess_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "CatalogueAuctionAccess_auctionId_userId_key" ON "CatalogueAuctionAccess"("auctionId", "userId")`,
  `CREATE INDEX IF NOT EXISTS "CatalogueAuctionAccess_userId_idx" ON "CatalogueAuctionAccess"("userId")`,
  `DO $$ BEGIN
    ALTER TABLE "CatalogueAuctionAccess" ADD CONSTRAINT "CatalogueAuctionAccess_auctionId_fkey"
      FOREIGN KEY ("auctionId") REFERENCES "CatalogueAuction"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  EXCEPTION WHEN duplicate_object THEN NULL; END $$`,
  `DO $$ BEGIN
    ALTER TABLE "CatalogueAuctionAccess" ADD CONSTRAINT "CatalogueAuctionAccess_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  EXCEPTION WHEN duplicate_object THEN NULL; END $$`,
  `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "lastTote"    TEXT`,
  `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "lastVendor"  TEXT`,
  `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "lastReceipt" TEXT`,
  `CREATE TABLE IF NOT EXISTS "ToolModel" (
    "slot"      TEXT NOT NULL,
    "modelId"   TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    CONSTRAINT "ToolModel_pkey" PRIMARY KEY ("slot")
  )`,
  `CREATE TABLE IF NOT EXISTS "CatalogueBulkUndo" (
    "id"        TEXT NOT NULL,
    "auctionId" TEXT NOT NULL,
    "actorId"   TEXT NOT NULL,
    "actorName" TEXT NOT NULL DEFAULT '',
    "label"     TEXT NOT NULL DEFAULT '',
    "entries"   JSONB NOT NULL,
    "undone"    BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    CONSTRAINT "CatalogueBulkUndo_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE INDEX IF NOT EXISTS "CatalogueBulkUndo_auctionId_actorId_undone_createdAt_idx" ON "CatalogueBulkUndo"("auctionId", "actorId", "undone", "createdAt")`,
  `CREATE TABLE IF NOT EXISTS "ConditionWording" (
    "id"        TEXT NOT NULL,
    "label"     TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    CONSTRAINT "ConditionWording_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ConditionWording_label_key" UNIQUE ("label")
  )`,
  `CREATE TABLE IF NOT EXISTS "Announcement" (
    "id"            TEXT NOT NULL,
    "message"       TEXT NOT NULL DEFAULT '',
    "level"         TEXT NOT NULL DEFAULT 'warning',
    "active"        BOOLEAN NOT NULL DEFAULT false,
    "updatedAt"     TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    "updatedByName" TEXT,
    CONSTRAINT "Announcement_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE TABLE IF NOT EXISTS "RoleDefault" (
    "role"           TEXT NOT NULL,
    "allowedApps"    TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "appPermissions" JSONB,
    "updatedAt"      TIMESTAMP(3) NOT NULL,
    CONSTRAINT "RoleDefault_pkey" PRIMARY KEY ("role")
  )`,
  `CREATE TABLE IF NOT EXISTS "Device" (
    "id"           TEXT NOT NULL,
    "serialNumber" TEXT NOT NULL,
    "name"         TEXT NOT NULL,
    "deviceType"   TEXT NOT NULL DEFAULT 'iPad',
    "notes"        TEXT,
    "assignedToId" TEXT,
    "createdAt"    TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    "updatedAt"    TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    CONSTRAINT "Device_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Device_serialNumber_key" UNIQUE ("serialNumber")
  )`,
  `CREATE TABLE IF NOT EXISTS "ClaudeMemory" (
    "filename"  TEXT NOT NULL,
    "content"   TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    CONSTRAINT "ClaudeMemory_pkey" PRIMARY KEY ("filename")
  )`,
  `CREATE TABLE IF NOT EXISTS "MarketingDraft" (
    "id"            TEXT NOT NULL,
    "title"         TEXT NOT NULL,
    "contentType"   TEXT NOT NULL,
    "content"       TEXT NOT NULL,
    "status"        TEXT NOT NULL DEFAULT 'DRAFT',
    "publishedUrl"  TEXT,
    "createdById"   TEXT,
    "createdByName" TEXT,
    "lotsSnapshot"  JSONB,
    "notes"         TEXT,
    "createdAt"     TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    "updatedAt"     TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    CONSTRAINT "MarketingDraft_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE TABLE IF NOT EXISTS "MarketingHashtag" (
    "id"        TEXT NOT NULL,
    "category"  TEXT NOT NULL,
    "hashtags"  TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    CONSTRAINT "MarketingHashtag_pkey" PRIMARY KEY ("id")
  )`,
  // BC cataloguing-report cache: split into two modes (barcode | uniqueid).
  // Existing rows keep their default 'barcode' value, no data loss.
  `ALTER TABLE "BCCatalogueDay"   ADD COLUMN IF NOT EXISTS "mode" TEXT NOT NULL DEFAULT 'barcode'`,
  `ALTER TABLE "BCCatalogueEntry" ADD COLUMN IF NOT EXISTS "mode" TEXT NOT NULL DEFAULT 'barcode'`,
  `ALTER TABLE "BCCatalogueDay"   DROP CONSTRAINT IF EXISTS "BCCatalogueDay_pkey"`,
  `ALTER TABLE "BCCatalogueEntry" DROP CONSTRAINT IF EXISTS "BCCatalogueEntry_pkey"`,
  `ALTER TABLE "BCCatalogueDay"   ADD CONSTRAINT "BCCatalogueDay_pkey"   PRIMARY KEY ("date", "mode")`,
  `ALTER TABLE "BCCatalogueEntry" ADD CONSTRAINT "BCCatalogueEntry_pkey" PRIMARY KEY ("date", "userId", "mode")`,
  // CatalogueLot.addedToBC — manual cataloguer tick once a lot has gone over to BC
  `ALTER TABLE "CatalogueLot" ADD COLUMN IF NOT EXISTS "addedToBC" BOOLEAN NOT NULL DEFAULT FALSE`,

  // Packer — packing-floor staff list, used to generate the barcode sheet
  `CREATE TABLE IF NOT EXISTS "Packer" (
    "id"          TEXT NOT NULL,
    "name"        TEXT NOT NULL,
    "staffGroup"  TEXT NOT NULL DEFAULT 'FULL_TIME',
    "active"      BOOLEAN NOT NULL DEFAULT TRUE,
    "sortOrder"   INTEGER NOT NULL DEFAULT 0,
    "createdAt"   TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    "updatedAt"   TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    CONSTRAINT "Packer_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE INDEX IF NOT EXISTS "Packer_staffGroup_idx" ON "Packer"("staffGroup")`,
  `ALTER TABLE "Packer" ADD COLUMN IF NOT EXISTS "aliases" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[]`,

  // User.role: convert from enum Role → TEXT so admins can add custom roles.
  // Existing enum values ('ADMIN', 'COLLECTIONS', 'CATALOGUER') survive
  // unchanged as their text equivalents. The old "Role" enum type stays
  // in the DB (harmless) so we don't need a DROP TYPE.
  // The DO block makes it idempotent — repeats just check the column type.
  `DO $$
   BEGIN
     IF EXISTS (
       SELECT 1 FROM information_schema.columns
       WHERE table_name = 'User' AND column_name = 'role' AND udt_name = 'Role'
     ) THEN
       ALTER TABLE "User" ALTER COLUMN "role" DROP DEFAULT;
       ALTER TABLE "User" ALTER COLUMN "role" TYPE TEXT USING role::text;
       ALTER TABLE "User" ALTER COLUMN "role" SET DEFAULT 'COLLECTIONS';
     END IF;
   END $$`,

  // Ticket — IT problem / feature request log
  `CREATE TABLE IF NOT EXISTS "Ticket" (
    "id"             TEXT NOT NULL,
    "title"          TEXT NOT NULL,
    "description"    TEXT NOT NULL,
    "status"         TEXT NOT NULL DEFAULT 'OPEN',
    "priority"       TEXT NOT NULL DEFAULT 'MEDIUM',
    "category"       TEXT NOT NULL DEFAULT 'OTHER',
    "createdById"    TEXT,
    "createdByName"  TEXT NOT NULL,
    "assignedToId"   TEXT,
    "assignedToName" TEXT,
    "resolvedAt"     TIMESTAMP(3),
    "resolutionNote" TEXT,
    "createdAt"      TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    "updatedAt"      TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    CONSTRAINT "Ticket_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE INDEX IF NOT EXISTS "Ticket_status_idx"    ON "Ticket"("status")`,
  `CREATE INDEX IF NOT EXISTS "Ticket_priority_idx"  ON "Ticket"("priority")`,
  `CREATE INDEX IF NOT EXISTS "Ticket_createdAt_idx" ON "Ticket"("createdAt")`,

  // KnowledgeArticle — IT solutions & how-tos for the IT Help chatbot
  `CREATE TABLE IF NOT EXISTS "KnowledgeArticle" (
    "id"            TEXT NOT NULL,
    "title"         TEXT NOT NULL,
    "body"          TEXT NOT NULL,
    "tags"          TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "category"      TEXT NOT NULL DEFAULT 'GENERAL',
    "createdById"   TEXT,
    "createdByName" TEXT NOT NULL,
    "updatedById"   TEXT,
    "updatedByName" TEXT,
    "createdAt"     TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    "updatedAt"     TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    CONSTRAINT "KnowledgeArticle_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE INDEX IF NOT EXISTS "KnowledgeArticle_category_idx"  ON "KnowledgeArticle"("category")`,
  `CREATE INDEX IF NOT EXISTS "KnowledgeArticle_updatedAt_idx" ON "KnowledgeArticle"("updatedAt")`,

  `CREATE TABLE IF NOT EXISTS "TicketCategory" (
    "id"        TEXT NOT NULL,
    "key"       TEXT NOT NULL,
    "label"     TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "active"    BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    CONSTRAINT "TicketCategory_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "TicketCategory_key_key" UNIQUE ("key")
  )`,

  // EmailTemplate — pre-typed reply snippets for the IT Tools "Templates" tab
  `CREATE TABLE IF NOT EXISTS "EmailTemplate" (
    "id"        TEXT NOT NULL,
    "name"      TEXT NOT NULL,
    "category"  TEXT NOT NULL DEFAULT 'GENERAL',
    "body"      TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    CONSTRAINT "EmailTemplate_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE INDEX IF NOT EXISTS "EmailTemplate_category_idx" ON "EmailTemplate"("category")`,

  `CREATE TABLE IF NOT EXISTS "TicketComment" (
    "id"         TEXT NOT NULL,
    "ticketId"   TEXT NOT NULL,
    "authorName" TEXT NOT NULL,
    "authorId"   TEXT,
    "body"       TEXT NOT NULL,
    "createdAt"  TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    CONSTRAINT "TicketComment_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "TicketComment_ticketId_fkey" FOREIGN KEY ("ticketId")
      REFERENCES "Ticket"("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "TicketComment_ticketId_idx" ON "TicketComment"("ticketId")`,

  `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "showScanTimer" BOOLEAN NOT NULL DEFAULT true`,
  `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "timerYellowMins" INTEGER NOT NULL DEFAULT 4`,
  `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "timerRedMins" INTEGER NOT NULL DEFAULT 10`,
  // House default for the idle "warn after" threshold raised 10 → 30 mins. This
  // ALTER only changes the column default for NEW users.
  `ALTER TABLE "User" ALTER COLUMN "timerRedMins" SET DEFAULT 30`,
  // ONE-TIME backfill: move existing users still on the old 10-min default up to
  // 30. Guarded by a marker so a later Run Migrations can't re-clobber anyone an
  // admin deliberately sets back to 10. (Generic marker table for one-off fixes.)
  `CREATE TABLE IF NOT EXISTS "OneTimeBackfill" ("key" TEXT PRIMARY KEY, "appliedAt" TIMESTAMP(3) NOT NULL DEFAULT NOW())`,
  `DO $$
   BEGIN
     IF NOT EXISTS (SELECT 1 FROM "OneTimeBackfill" WHERE "key" = 'timerRedMins_10_to_30_20260721') THEN
       UPDATE "User" SET "timerRedMins" = 30 WHERE "timerRedMins" = 10;
       INSERT INTO "OneTimeBackfill" ("key") VALUES ('timerRedMins_10_to_30_20260721');
     END IF;
   END $$`,

  // Document Storage — folders and files backed by Cloudflare R2
  `CREATE TABLE IF NOT EXISTS "DocumentFolder" (
    "id"        TEXT NOT NULL,
    "name"      TEXT NOT NULL,
    "parentId"  TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DocumentFolder_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "DocumentFolder_parentId_fkey" FOREIGN KEY ("parentId")
      REFERENCES "DocumentFolder"("id") ON DELETE SET NULL ON UPDATE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS "DocumentFile" (
    "id"         TEXT NOT NULL,
    "name"       TEXT NOT NULL,
    "key"        TEXT NOT NULL,
    "size"       INTEGER NOT NULL,
    "mimeType"   TEXT NOT NULL,
    "folderId"   TEXT,
    "uploadedBy" TEXT NOT NULL,
    "createdAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DocumentFile_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "DocumentFile_folderId_fkey" FOREIGN KEY ("folderId")
      REFERENCES "DocumentFolder"("id") ON DELETE SET NULL ON UPDATE CASCADE
  )`,

  // 2026-05-22 — Auction stage flags replacing Locked/Finished
  `ALTER TABLE "CatalogueAuction" ADD COLUMN IF NOT EXISTS "catalogued"  BOOLEAN NOT NULL DEFAULT FALSE`,
  `ALTER TABLE "CatalogueAuction" ADD COLUMN IF NOT EXISTS "addedToBC"   BOOLEAN NOT NULL DEFAULT FALSE`,
  `ALTER TABLE "CatalogueAuction" ADD COLUMN IF NOT EXISTS "photography" BOOLEAN NOT NULL DEFAULT FALSE`,
  `ALTER TABLE "CatalogueAuction" ADD COLUMN IF NOT EXISTS "aiRan"       BOOLEAN NOT NULL DEFAULT FALSE`,

  // 2026-05-28 — Remove lotNumber from CatalogueLot and CatalogueTimingLog
  `ALTER TABLE "CatalogueLot" DROP COLUMN IF EXISTS "lotNumber"`,
  `ALTER TABLE "CatalogueTimingLog" DROP COLUMN IF EXISTS "lotNumber"`,

  // 2026-05-28 — AI estimate fields on CatalogueLot (separate from human estimate)
  `ALTER TABLE "CatalogueLot" ADD COLUMN IF NOT EXISTS "aiEstimateLow"  INTEGER`,
  `ALTER TABLE "CatalogueLot" ADD COLUMN IF NOT EXISTS "aiEstimateHigh" INTEGER`,

  // 2026-05-28 — Pipeline: automated batch → double check → key points run
  `CREATE TABLE IF NOT EXISTS "PipelineRun" (
    "id"        TEXT         NOT NULL,
    "code"      TEXT         NOT NULL,
    "preset"    TEXT         NOT NULL DEFAULT '',
    "model"     TEXT         NOT NULL DEFAULT '',
    "stage"     TEXT         NOT NULL DEFAULT 'batch',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    CONSTRAINT "PipelineRun_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PipelineRun_code_key" UNIQUE ("code")
  )`,
  `CREATE TABLE IF NOT EXISTS "PipelineLot" (
    "id"           TEXT         NOT NULL,
    "runId"        TEXT         NOT NULL,
    "lotId"        TEXT         NOT NULL,
    "label"        TEXT         NOT NULL,
    "batchStatus"  TEXT,
    "description"  TEXT,
    "estimate"     TEXT,
    "dcStatus"     TEXT,
    "contradictions" TEXT,
    "unsupported"  TEXT,
    "kpStatus"     TEXT,
    "revised"      TEXT,
    "kpMissing"    TEXT,
    "kpAdded"      TEXT,
    "createdAt"    TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    "updatedAt"    TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    CONSTRAINT "PipelineLot_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PipelineLot_runId_lotId_key" UNIQUE ("runId", "lotId"),
    CONSTRAINT "PipelineLot_runId_fkey" FOREIGN KEY ("runId")
      REFERENCES "PipelineRun"("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "PipelineLot_runId_idx" ON "PipelineLot"("runId")`,

  // 2026-06-01 — Preserve original raw batch text for DC before/after in review
  `ALTER TABLE "PipelineLot" ADD COLUMN IF NOT EXISTS "batchDesc" TEXT`,

  // Review tab — error flags raised by checkers against individual lots
  `ALTER TABLE "CatalogueLot" ADD COLUMN IF NOT EXISTS "reviewFlag" TEXT`,
  `ALTER TABLE "CatalogueLot" ADD COLUMN IF NOT EXISTS "reviewFlaggedBy" TEXT`,
  `ALTER TABLE "CatalogueLot" ADD COLUMN IF NOT EXISTS "reviewFlaggedAt" TIMESTAMP(3)`,

  // Auction AI — models disabled by the user (presence = disabled)
  `CREATE TABLE IF NOT EXISTS "DisabledModel" (
    "modelId"   TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DisabledModel_pkey" PRIMARY KEY ("modelId")
  )`,

  // Invoices — flat file list backed by Cloudflare R2
  `CREATE TABLE IF NOT EXISTS "InvoiceFile" (
    "id"         TEXT         NOT NULL,
    "name"       TEXT         NOT NULL,
    "key"        TEXT         NOT NULL,
    "size"       INTEGER      NOT NULL,
    "mimeType"   TEXT         NOT NULL,
    "uploadedBy" TEXT         NOT NULL,
    "createdAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "InvoiceFile_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE INDEX IF NOT EXISTS "InvoiceFile_createdAt_idx" ON "InvoiceFile"("createdAt")`,

  // 2026-06-11 — AI exclusion flag: lot description typed manually, skip all AI runs
  `ALTER TABLE "CatalogueLot" ADD COLUMN IF NOT EXISTS "aiExcluded" BOOLEAN NOT NULL DEFAULT FALSE`,

  // 2026-06-11 — AI flag note: potential cataloguer mistake flagged by the batch pipeline
  `ALTER TABLE "CatalogueLot" ADD COLUMN IF NOT EXISTS "aiFlagNote" TEXT`,

  // 2026-04-29 — MacroFile: stores uploaded macro/instruction files for Auction AI
  `CREATE TABLE IF NOT EXISTS "MacroFile" (
    "id"          TEXT         NOT NULL,
    "name"        TEXT         NOT NULL,
    "filename"    TEXT         NOT NULL,
    "description" TEXT,
    "content"     BYTEA        NOT NULL,
    "mimeType"    TEXT         NOT NULL DEFAULT 'text/plain',
    "size"        INTEGER      NOT NULL,
    "createdAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MacroFile_pkey" PRIMARY KEY ("id")
  )`,

  // 2026-06-12 — Lot change log: records every field change made via updateLot
  `CREATE TABLE IF NOT EXISTS "CatalogueLotEvent" (
    "id"          TEXT         NOT NULL,
    "lotId"       TEXT         NOT NULL,
    "auctionId"   TEXT         NOT NULL,
    "auctionCode" TEXT         NOT NULL,
    "lotBarcode"  TEXT,
    "lotTitle"    TEXT,
    "field"       TEXT         NOT NULL,
    "oldValue"    TEXT,
    "newValue"    TEXT,
    "changedBy"   TEXT         NOT NULL,
    "changedAt"   TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    CONSTRAINT "CatalogueLotEvent_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE INDEX IF NOT EXISTS "CatalogueLotEvent_lotId_idx"    ON "CatalogueLotEvent"("lotId")`,
  `CREATE INDEX IF NOT EXISTS "CatalogueLotEvent_auctionId_idx" ON "CatalogueLotEvent"("auctionId")`,
  `CREATE INDEX IF NOT EXISTS "CatalogueLotEvent_changedAt_idx" ON "CatalogueLotEvent"("changedAt")`,
  `CREATE INDEX IF NOT EXISTS "CatalogueLotEvent_field_idx"    ON "CatalogueLotEvent"("field")`,

  // 2026-06-12 — Submission photo upload token for customer-facing photo request links
  `ALTER TABLE "Submission" ADD COLUMN IF NOT EXISTS "photoUploadToken" TEXT`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Submission_photoUploadToken_key" ON "Submission"("photoUploadToken")`,

  // 2026-06-12 — External cataloguer valuation link
  `ALTER TABLE "Submission" ADD COLUMN IF NOT EXISTS "valuationToken" TEXT`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Submission_valuationToken_key" ON "Submission"("valuationToken")`,
  `ALTER TABLE "Submission" ADD COLUMN IF NOT EXISTS "valuationNotes" TEXT`,
  `ALTER TABLE "Submission" ADD COLUMN IF NOT EXISTS "valuationSubmittedAt" TIMESTAMP(3)`,
  `ALTER TABLE "Item" ADD COLUMN IF NOT EXISTS "externalEstimate" INTEGER`,
  `ALTER TABLE "Item" ADD COLUMN IF NOT EXISTS "externalNotes" TEXT`,

  // 2026-06-17 — Manual follow-up flag on submissions (to be automated later)
  `ALTER TABLE "Submission" ADD COLUMN IF NOT EXISTS "needsFollowUp" BOOLEAN NOT NULL DEFAULT FALSE`,

  // 2026-06-17 — Note of which cataloguer the valuation request was sent to (display only)
  `ALTER TABLE "Submission" ADD COLUMN IF NOT EXISTS "valuationSentTo" TEXT`,

  // 2026-06-17 — IT Job Board: jobs from the IT@vectis.co.uk inbox + the mailbox OAuth connection
  `CREATE TABLE IF NOT EXISTS "ITJob" (
    "id"             TEXT         NOT NULL,
    "title"          TEXT         NOT NULL,
    "body"           TEXT         NOT NULL DEFAULT '',
    "fromName"       TEXT,
    "fromEmail"      TEXT,
    "status"         TEXT         NOT NULL DEFAULT 'NEW',
    "source"         TEXT         NOT NULL DEFAULT 'EMAIL',
    "graphMessageId" TEXT,
    "webLink"        TEXT,
    "receivedAt"     TIMESTAMP(3),
    "createdByName"  TEXT,
    "createdAt"      TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    "updatedAt"      TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    CONSTRAINT "ITJob_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "ITJob_graphMessageId_key" ON "ITJob"("graphMessageId")`,
  `CREATE INDEX IF NOT EXISTS "ITJob_status_idx"     ON "ITJob"("status")`,
  `CREATE INDEX IF NOT EXISTS "ITJob_receivedAt_idx" ON "ITJob"("receivedAt")`,
  `CREATE TABLE IF NOT EXISTS "ITMailboxAuth" (
    "id"           TEXT         NOT NULL,
    "accessToken"  TEXT         NOT NULL,
    "refreshToken" TEXT         NOT NULL,
    "expiresAt"    TIMESTAMP(3) NOT NULL,
    "connectedBy"  TEXT,
    "lastSyncAt"   TIMESTAMP(3),
    "updatedAt"    TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    CONSTRAINT "ITMailboxAuth_pkey" PRIMARY KEY ("id")
  )`,

  // 2026-06-17 — IT Job Board upgrade: assignees, replies/threading, internal chat
  `ALTER TABLE "ITJob" ADD COLUMN IF NOT EXISTS "threadKey"      TEXT`,
  `ALTER TABLE "ITJob" ADD COLUMN IF NOT EXISTS "assignedToId"   TEXT`,
  `ALTER TABLE "ITJob" ADD COLUMN IF NOT EXISTS "assignedToName" TEXT`,
  `ALTER TABLE "ITJob" ADD COLUMN IF NOT EXISTS "hasNewReply"    BOOLEAN NOT NULL DEFAULT FALSE`,
  `CREATE INDEX IF NOT EXISTS "ITJob_threadKey_idx" ON "ITJob"("threadKey")`,
  `ALTER TABLE "User"  ADD COLUMN IF NOT EXISTS "isITStaff"      BOOLEAN NOT NULL DEFAULT FALSE`,
  `CREATE TABLE IF NOT EXISTS "ITJobMessage" (
    "id"          TEXT         NOT NULL,
    "jobId"       TEXT         NOT NULL,
    "kind"        TEXT         NOT NULL DEFAULT 'NOTE',
    "authorName"  TEXT,
    "authorEmail" TEXT,
    "body"        TEXT         NOT NULL,
    "createdAt"   TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    CONSTRAINT "ITJobMessage_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ITJobMessage_jobId_fkey" FOREIGN KEY ("jobId")
      REFERENCES "ITJob"("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "ITJobMessage_jobId_idx" ON "ITJobMessage"("jobId")`,

  // 2026-06-17 — precise reply matching via Office 365 Conversation Id
  `ALTER TABLE "ITJob" ADD COLUMN IF NOT EXISTS "conversationId" TEXT`,
  `CREATE INDEX IF NOT EXISTS "ITJob_conversationId_idx" ON "ITJob"("conversationId")`,

  // 2026-06-18 — Job Board due dates
  `ALTER TABLE "ITJob" ADD COLUMN IF NOT EXISTS "dueDate" TIMESTAMP(3)`,
  `CREATE INDEX IF NOT EXISTS "ITJob_dueDate_idx" ON "ITJob"("dueDate")`,

  // 2026-06-18 — Job Board image attachments (email images stored in R2)
  `CREATE TABLE IF NOT EXISTS "ITJobAttachment" (
    "id"        TEXT         NOT NULL,
    "jobId"     TEXT         NOT NULL,
    "messageId" TEXT,
    "filename"  TEXT         NOT NULL,
    "mimeType"  TEXT         NOT NULL,
    "size"      INTEGER      NOT NULL,
    "r2Key"     TEXT         NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    CONSTRAINT "ITJobAttachment_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ITJobAttachment_jobId_fkey" FOREIGN KEY ("jobId")
      REFERENCES "ITJob"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ITJobAttachment_messageId_fkey" FOREIGN KEY ("messageId")
      REFERENCES "ITJobMessage"("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "ITJobAttachment_jobId_idx"     ON "ITJobAttachment"("jobId")`,
  `CREATE INDEX IF NOT EXISTS "ITJobAttachment_messageId_idx" ON "ITJobAttachment"("messageId")`,

  // 2026-06-18 — Job Board: render original email HTML + mark inline images by Content-ID
  `ALTER TABLE "ITJob"           ADD COLUMN IF NOT EXISTS "bodyHtml"  TEXT`,
  `ALTER TABLE "ITJobMessage"    ADD COLUMN IF NOT EXISTS "bodyHtml"  TEXT`,
  `ALTER TABLE "ITJobAttachment" ADD COLUMN IF NOT EXISTS "contentId" TEXT`,

  // 2026-06-18 — Submissions: internal staff notes (running log)
  `CREATE TABLE IF NOT EXISTS "SubmissionNote" (
    "id"           TEXT         NOT NULL,
    "submissionId" TEXT         NOT NULL,
    "body"         TEXT         NOT NULL,
    "authorId"     TEXT,
    "authorName"   TEXT         NOT NULL,
    "createdAt"    TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    CONSTRAINT "SubmissionNote_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "SubmissionNote_submissionId_fkey" FOREIGN KEY ("submissionId")
      REFERENCES "Submission"("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "SubmissionNote_submissionId_idx" ON "SubmissionNote"("submissionId")`,

  // 2026-06-18 — Marketing Reports: saved shared layouts
  `CREATE TABLE IF NOT EXISTS "MarketingLayout" (
    "id"        TEXT         NOT NULL,
    "name"      TEXT         NOT NULL,
    "sections"  TEXT[]       NOT NULL DEFAULT ARRAY[]::TEXT[],
    "isDefault" BOOLEAN      NOT NULL DEFAULT FALSE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    CONSTRAINT "MarketingLayout_pkey" PRIMARY KEY ("id")
  )`,

  // 2026-06-19 — Marketing Reports: shared favourite sections
  `CREATE TABLE IF NOT EXISTS "MarketingFavourite" (
    "sectionId" TEXT         NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    CONSTRAINT "MarketingFavourite_pkey" PRIMARY KEY ("sectionId")
  )`,

  // 2026-06-19 — Accounts: monthly bookkeeping from scanned documents
  `CREATE TABLE IF NOT EXISTS "AccountingMonth" (
    "id"        TEXT         NOT NULL,
    "label"     TEXT         NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    CONSTRAINT "AccountingMonth_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "AccountingMonth_label_key" ON "AccountingMonth"("label")`,
  `CREATE TABLE IF NOT EXISTS "AccountingDocument" (
    "id"         TEXT             NOT NULL,
    "monthId"    TEXT             NOT NULL,
    "cardholder" TEXT             NOT NULL,
    "source"     TEXT             NOT NULL DEFAULT 'SCAN',
    "imageKey"   TEXT,
    "supplier"   TEXT             NOT NULL DEFAULT '',
    "docDate"    TIMESTAMP(3),
    "vatCode"    INTEGER          NOT NULL DEFAULT 1,
    "gross"      DOUBLE PRECISION NOT NULL DEFAULT 0,
    "vat"        DOUBLE PRECISION NOT NULL DEFAULT 0,
    "net"        DOUBLE PRECISION NOT NULL DEFAULT 0,
    "column"     TEXT             NOT NULL DEFAULT 'vectis',
    "reviewed"   BOOLEAN          NOT NULL DEFAULT FALSE,
    "aiNotes"    TEXT,
    "createdAt"  TIMESTAMP(3)     NOT NULL DEFAULT NOW(),
    "updatedAt"  TIMESTAMP(3)     NOT NULL DEFAULT NOW(),
    CONSTRAINT "AccountingDocument_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "AccountingDocument_monthId_fkey" FOREIGN KEY ("monthId")
      REFERENCES "AccountingMonth"("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "AccountingDocument_monthId_idx" ON "AccountingDocument"("monthId")`,
  `CREATE TABLE IF NOT EXISTS "AccountingSupplierRule" (
    "id"        TEXT         NOT NULL,
    "match"     TEXT         NOT NULL,
    "vatCode"   INTEGER      NOT NULL,
    "column"    TEXT         NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    CONSTRAINT "AccountingSupplierRule_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "AccountingSupplierRule_match_key" ON "AccountingSupplierRule"("match")`,
  `CREATE TABLE IF NOT EXISTS "AccountingCardholder" (
    "id"        TEXT         NOT NULL,
    "name"      TEXT         NOT NULL,
    "sortOrder" INTEGER      NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    CONSTRAINT "AccountingCardholder_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "AccountingCardholder_name_key" ON "AccountingCardholder"("name")`,
  `INSERT INTO "AccountingCardholder" ("id","name","sortOrder") VALUES
     ('seed_bgoodall','B Goodall',1),
     ('seed_jgoodall','J Goodall',2),
     ('seed_james','James',3),
     ('seed_michael','Michael',4),
     ('seed_vectis','Vectis',5)
   ON CONFLICT DO NOTHING`,

  // 2026-06-19 — Accounts: extra capture fields + AI-run flag
  `ALTER TABLE "AccountingDocument" ADD COLUMN IF NOT EXISTS "item"    TEXT    NOT NULL DEFAULT ''`,
  `ALTER TABLE "AccountingDocument" ADD COLUMN IF NOT EXISTS "website" TEXT    NOT NULL DEFAULT ''`,
  `ALTER TABLE "AccountingDocument" ADD COLUMN IF NOT EXISTS "aiRun"   BOOLEAN NOT NULL DEFAULT FALSE`,

  // 2026-06-19 — Accounts: multi-page invoices (multiple images per document)
  `ALTER TABLE "AccountingDocument" ADD COLUMN IF NOT EXISTS "images" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[]`,
  `UPDATE "AccountingDocument" SET "images" = ARRAY["imageKey"] WHERE "imageKey" IS NOT NULL AND ("images" IS NULL OR array_length("images",1) IS NULL)`,

  // 2026-06-23 — Accounts: lines split from one invoice share a splitGroupId (grouped in the UI)
  `ALTER TABLE "AccountingDocument" ADD COLUMN IF NOT EXISTS "splitGroupId" TEXT`,

  // 2026-06-23 — Accounts: capture original currency + foreign amount (for reconciliation)
  `ALTER TABLE "AccountingDocument" ADD COLUMN IF NOT EXISTS "currency"       TEXT DEFAULT 'GBP'`,
  `ALTER TABLE "AccountingDocument" ADD COLUMN IF NOT EXISTS "originalAmount" DOUBLE PRECISION`,

  // 2026-06-23 — Accounts: bank/card statement reconciliation
  `CREATE TABLE IF NOT EXISTS "BankStatement" (
    "id"        TEXT         NOT NULL,
    "monthId"   TEXT         NOT NULL,
    "label"     TEXT         NOT NULL DEFAULT '',
    "source"    TEXT         NOT NULL DEFAULT 'SCAN',
    "images"    TEXT[]       NOT NULL DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    CONSTRAINT "BankStatement_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "BankStatement_monthId_fkey" FOREIGN KEY ("monthId")
      REFERENCES "AccountingMonth"("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "BankStatement_monthId_idx" ON "BankStatement"("monthId")`,
  `CREATE TABLE IF NOT EXISTS "BankTransaction" (
    "id"             TEXT             NOT NULL,
    "statementId"    TEXT             NOT NULL,
    "monthId"        TEXT             NOT NULL,
    "postDate"       TIMESTAMP(3),
    "tranDate"       TIMESTAMP(3),
    "description"    TEXT             NOT NULL DEFAULT '',
    "reference"      TEXT             NOT NULL DEFAULT '',
    "amount"         DOUBLE PRECISION NOT NULL DEFAULT 0,
    "currency"       TEXT             NOT NULL DEFAULT 'GBP',
    "originalAmount" DOUBLE PRECISION,
    "feeAmount"      DOUBLE PRECISION,
    "direction"      TEXT             NOT NULL DEFAULT 'DEBIT',
    "matchedDocIds"  TEXT[]           NOT NULL DEFAULT ARRAY[]::TEXT[],
    "ignored"        BOOLEAN          NOT NULL DEFAULT FALSE,
    "createdAt"      TIMESTAMP(3)     NOT NULL DEFAULT NOW(),
    CONSTRAINT "BankTransaction_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "BankTransaction_statementId_fkey" FOREIGN KEY ("statementId")
      REFERENCES "BankStatement"("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "BankTransaction_statementId_idx" ON "BankTransaction"("statementId")`,
  `CREATE INDEX IF NOT EXISTS "BankTransaction_monthId_idx"     ON "BankTransaction"("monthId")`,

  // 2026-06-23 — Reconciliation: a statement belongs to one cardholder (scopes matching)
  `ALTER TABLE "BankStatement" ADD COLUMN IF NOT EXISTS "cardholder" TEXT NOT NULL DEFAULT ''`,

  // 2026-06-23 — Accounts: favourite/current month flag (pinned to top of the list)
  `ALTER TABLE "AccountingMonth" ADD COLUMN IF NOT EXISTS "favourite" BOOLEAN NOT NULL DEFAULT FALSE`,

  // 2026-06-23 — Reconciliation: mark a bank transaction as "receipt missing" (no paperwork)
  `ALTER TABLE "BankTransaction" ADD COLUMN IF NOT EXISTS "receiptMissing" BOOLEAN NOT NULL DEFAULT FALSE`,

  // 2026-06-23 — Reconciliation: park an entered line in the shared reserve (belongs to another check)
  `ALTER TABLE "AccountingDocument" ADD COLUMN IF NOT EXISTS "reserved" BOOLEAN NOT NULL DEFAULT FALSE`,

  // 2026-06-23 — Cataloguing: manageable categories + subcategories (was a hardcoded map)
  `CREATE TABLE IF NOT EXISTS "LotCategory" (
    "id"        TEXT         NOT NULL,
    "name"      TEXT         NOT NULL,
    "sortOrder" INTEGER      NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    CONSTRAINT "LotCategory_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "LotCategory_name_key" ON "LotCategory"("name")`,
  `CREATE TABLE IF NOT EXISTS "LotSubcategory" (
    "id"         TEXT    NOT NULL,
    "categoryId" TEXT    NOT NULL,
    "name"       TEXT    NOT NULL,
    "sortOrder"  INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "LotSubcategory_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "LotSubcategory_categoryId_fkey" FOREIGN KEY ("categoryId")
      REFERENCES "LotCategory"("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "LotSubcategory_categoryId_idx" ON "LotSubcategory"("categoryId")`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "LotSubcategory_categoryId_name_key" ON "LotSubcategory"("categoryId", "name")`,

  // 2026-06-26 — TRAINS: add the BC subcategory codes that were missing from the managed
  // list (Dapol O, Fleischmann HO, Heljan OO, Triang Hornby, Liliput, Mixed Lots, Rivarossi).
  // Idempotent: ON CONFLICT on (categoryId,name) skips any already present; appended after the
  // existing subs via MAX(sortOrder)+n (same as the admin "add subcategory" action). No-op if
  // the TRAINS category doesn't exist.
  `INSERT INTO "LotSubcategory" ("id","categoryId","name","sortOrder")
   SELECT v.id, c.id, v.name,
          (SELECT COALESCE(MAX(s."sortOrder"),-1) FROM "LotSubcategory" s WHERE s."categoryId" = c.id) + v.ord
   FROM "LotCategory" c,
        (VALUES
          ('seed_sub_trains_dapol_o',        'DAPOL_O',        1),
          ('seed_sub_trains_fleischmann_ho', 'FLEISCHMANN_HO', 2),
          ('seed_sub_trains_heljan_oo',      'HELJAN_OO',      3),
          ('seed_sub_trains_hornby_triang',  'HORNBY_TRIANG',  4),
          ('seed_sub_trains_liliput',        'LILIPUT',        5),
          ('seed_sub_trains_mixed',          'MIXED',          6),
          ('seed_sub_trains_rivarossi',      'RIVAROSSI',      7)
        ) AS v(id, name, ord)
   WHERE c.name = 'TRAINS'
   ON CONFLICT ("categoryId","name") DO NOTHING`,

  // 2026-06-26 — bulk-add the BC subcategories missing across all categories (211 codes), from the
  // "Auction Statistics by Sub-Category" export. Excludes the retired TRAINS item-type scheme (only
  // the current master/screenshot codes are valid). Idempotent (ON CONFLICT on categoryId,name);
  // appended per category via MAX(sortOrder)+ord. Safe to re-run.
  `INSERT INTO "LotSubcategory" ("id","categoryId","name","sortOrder")
 SELECT v.id, c.id, v.sub,
        (SELECT COALESCE(MAX(s."sortOrder"),-1) FROM "LotSubcategory" s WHERE s."categoryId" = c.id) + v.ord
 FROM "LotCategory" c
 JOIN (VALUES
   ('seed_sub_2606_1','BEARS','ACCESSORIES',1),
   ('seed_sub_2606_2','BEARS','COLLECTOR_BOOKS',2),
   ('seed_sub_2606_3','BEARS','DISNEYANA',3),
   ('seed_sub_2606_4','BEARS','FIGURES',4),
   ('seed_sub_2606_5','BEARS','FIGURES_STORAGE',5),
   ('seed_sub_2606_6','BEARS','MINIATURES',6),
   ('seed_sub_2606_7','COLLECTABLES','ANIMAL',1),
   ('seed_sub_2606_8','COLLECTABLES','BOTTLES_POTS',2),
   ('seed_sub_2606_9','COLLECTABLES','BREWERIANA',3),
   ('seed_sub_2606_10','COLLECTABLES','EPHEMERA',4),
   ('seed_sub_2606_11','COLLECTABLES','FANTASY',5),
   ('seed_sub_2606_12','COLLECTABLES','HOME',6),
   ('seed_sub_2606_13','COLLECTABLES','JEWELLERY',7),
   ('seed_sub_2606_14','COLLECTABLES','KEYRINGS',8),
   ('seed_sub_2606_15','COLLECTABLES','LIGHTING',9),
   ('seed_sub_2606_16','COLLECTABLES','MASONIC',10),
   ('seed_sub_2606_17','COLLECTABLES','MEMORABILIA',11),
   ('seed_sub_2606_18','COLLECTABLES','MILITARIA MEDALS',12),
   ('seed_sub_2606_19','COLLECTABLES','MONEYBOXES',13),
   ('seed_sub_2606_20','COLLECTABLES','PEZ',14),
   ('seed_sub_2606_21','COLLECTABLES','POSTCARDS',15),
   ('seed_sub_2606_22','COLLECTABLES','RADIO_TV_PHO',16),
   ('seed_sub_2606_23','COLLECTABLES','SEASONAL',17),
   ('seed_sub_2606_24','COLLECTABLES','SEWING',18),
   ('seed_sub_2606_25','COLLECTABLES','TEA & CIGERATTE',19),
   ('seed_sub_2606_26','COLLECTABLES','TEXTILES',20),
   ('seed_sub_2606_27','COLLECTABLES','TOBACCIANA',21),
   ('seed_sub_2606_28','COLLECTABLES','VANITY',22),
   ('seed_sub_2606_29','DOLLS','BOOKS',1),
   ('seed_sub_2606_30','DOLLS','HOUSE_FIGURES',2),
   ('seed_sub_2606_31','DOLLS','REPAIR',3),
   ('seed_sub_2606_32','GAMING','ARCADE MACHINES',1),
   ('seed_sub_2606_33','GAMING','COIN_OPERATED',2),
   ('seed_sub_2606_34','GAMING','COMPUTERS',3),
   ('seed_sub_2606_35','GAMING','ELECTRONIC GAMES',4),
   ('seed_sub_2606_36','GAMING','HANDHELD CONSOLES',5),
   ('seed_sub_2606_37','GAMING','MERCHANDISE',6),
   ('seed_sub_2606_38','KITS','KITS_AUTOMOTIVE',1),
   ('seed_sub_2606_39','KITS','KITS_BOATS_SHIPS',2),
   ('seed_sub_2606_40','KITS','KITS_BUILDINGS',3),
   ('seed_sub_2606_41','KITS','KITS_DIORAMAS',4),
   ('seed_sub_2606_42','KITS','KITS_FIGURES',5),
   ('seed_sub_2606_43','KITS','KITS_MILITARY',6),
   ('seed_sub_2606_44','KITS','KITS_OTHER',7),
   ('seed_sub_2606_45','KITS','KITS_PUBLICATIONS',8),
   ('seed_sub_2606_46','KITS','KITS_SPACECRAFT',9),
   ('seed_sub_2606_47','KITS','KITS_TOOLS_SUPPLIES',10),
   ('seed_sub_2606_48','MATCHBOX','POS_PROMO',1),
   ('seed_sub_2606_49','MILITARY','AIRFIX',1),
   ('seed_sub_2606_50','MILITARY','ALBA MINIATURES',2),
   ('seed_sub_2606_51','MILITARY','BENBROS',3),
   ('seed_sub_2606_52','MILITARY','BLENHEIM',4),
   ('seed_sub_2606_53','MILITARY','BOOKS',5),
   ('seed_sub_2606_54','MILITARY','BRITAINS ACW (LEAD)',6),
   ('seed_sub_2606_55','MILITARY','BRITAINS ACW PLASTIC',7),
   ('seed_sub_2606_56','MILITARY','BRITAINS CIVILIAN',8),
   ('seed_sub_2606_57','MILITARY','BRITAINS COWBOYS',9),
   ('seed_sub_2606_58','MILITARY','BRITAINS DEETAIL',10),
   ('seed_sub_2606_59','MILITARY','BRITAINS DELHI DURBA',11),
   ('seed_sub_2606_60','MILITARY','BRITAINS EYES RIGHT',12),
   ('seed_sub_2606_61','MILITARY','BRITAINS FARM',13),
   ('seed_sub_2606_62','MILITARY','BRITAINS FLORAL',14),
   ('seed_sub_2606_63','MILITARY','BRITAINS FOOTBALL',15),
   ('seed_sub_2606_64','MILITARY','BRITAINS HERALD',16),
   ('seed_sub_2606_65','MILITARY','BRITAINS HOME FARM',17),
   ('seed_sub_2606_66','MILITARY','BRITAINS LILLIPUT',18),
   ('seed_sub_2606_67','MILITARY','BRITAINS MEDIEVAL',19),
   ('seed_sub_2606_68','MILITARY','BRITAINS METAL MODEL',20),
   ('seed_sub_2606_69','MILITARY','BRITAINS MILITARY',21),
   ('seed_sub_2606_70','MILITARY','BRITAINS MINI GARDEN',22),
   ('seed_sub_2606_71','MILITARY','BRITAINS MOTORCYCLES',23),
   ('seed_sub_2606_72','MILITARY','BRITAINS NAPOLEONIC',24),
   ('seed_sub_2606_73','MILITARY','BRITAINS NOVELTY',25),
   ('seed_sub_2606_74','MILITARY','BRITAINS PREMIER',26),
   ('seed_sub_2606_75','MILITARY','BRITAINS RACING COL',27),
   ('seed_sub_2606_76','MILITARY','BRITAINS REGIMENTS',28),
   ('seed_sub_2606_77','MILITARY','BRITAINS ROAD',29),
   ('seed_sub_2606_78','MILITARY','BRITAINS SOLDIERS',30),
   ('seed_sub_2606_79','MILITARY','BRITAINS SWOPPETS',31),
   ('seed_sub_2606_80','MILITARY','BRITAINS VINTAGE',32),
   ('seed_sub_2606_81','MILITARY','BRITAINS WWI',33),
   ('seed_sub_2606_82','MILITARY','BRITAINS WWII',34),
   ('seed_sub_2606_83','MILITARY','BRITAINS ZOO',35),
   ('seed_sub_2606_84','MILITARY','BRITAINS ZOO (LEAD)',36),
   ('seed_sub_2606_85','MILITARY','BRITAINS ZOO-PLASTIC',37),
   ('seed_sub_2606_86','MILITARY','BRITAINS ZULU WARS',38),
   ('seed_sub_2606_87','MILITARY','C.B.G. MIGNOT',39),
   ('seed_sub_2606_88','MILITARY','CHARBENS',40),
   ('seed_sub_2606_89','MILITARY','CHERILEA',41),
   ('seed_sub_2606_90','MILITARY','CIVILIAN',42),
   ('seed_sub_2606_91','MILITARY','COLLECTORS SHOWCASE',43),
   ('seed_sub_2606_92','MILITARY','CORGI',44),
   ('seed_sub_2606_93','MILITARY','COWBOYS & INDIANS',45),
   ('seed_sub_2606_94','MILITARY','CRESCENT',46),
   ('seed_sub_2606_95','MILITARY','DEL PRADO OR SIMILAR',47),
   ('seed_sub_2606_96','MILITARY','DIORAMAS / SCENERY',48),
   ('seed_sub_2606_97','MILITARY','DORSET SOLDIERS',49),
   ('seed_sub_2606_98','MILITARY','DRAGON IN DREAM',50),
   ('seed_sub_2606_99','MILITARY','DUCAL',51),
   ('seed_sub_2606_100','MILITARY','ELASTOLIN',52),
   ('seed_sub_2606_101','MILITARY','FIGURES',53),
   ('seed_sub_2606_102','MILITARY','FIRST LEGION',54),
   ('seed_sub_2606_103','MILITARY','FORCES OF VALOR',55),
   ('seed_sub_2606_104','MILITARY','FRONTLINE FIGURES',56),
   ('seed_sub_2606_105','MILITARY','HEYDE',57),
   ('seed_sub_2606_106','MILITARY','HISTOREX',58),
   ('seed_sub_2606_107','MILITARY','HUGAR',59),
   ('seed_sub_2606_108','MILITARY','JOHILLCO',60),
   ('seed_sub_2606_109','MILITARY','JOHN JENKINS',61),
   ('seed_sub_2606_110','MILITARY','KEYMEN',62),
   ('seed_sub_2606_111','MILITARY','KING & COUNTRY',63),
   ('seed_sub_2606_112','MILITARY','KING & COUNTRY ACW',64),
   ('seed_sub_2606_113','MILITARY','KING & COUNTRY HK',65),
   ('seed_sub_2606_114','MILITARY','KING & COUNTRY NAP',66),
   ('seed_sub_2606_115','MILITARY','KING & COUNTRY WWI',67),
   ('seed_sub_2606_116','MILITARY','KING & COUNTRY WWII',68),
   ('seed_sub_2606_117','MILITARY','KIT FIGURES METAL',69),
   ('seed_sub_2606_118','MILITARY','KIT FIGURES RESIN',70),
   ('seed_sub_2606_119','MILITARY','LINEOL & ELASTOLIN',71),
   ('seed_sub_2606_120','MILITARY','LONE STAR',72),
   ('seed_sub_2606_121','MILITARY','LUCOTTE',73),
   ('seed_sub_2606_122','MILITARY','MÄRKLIN',74),
   ('seed_sub_2606_123','MILITARY','MIXED LEAD FIGURES',75),
   ('seed_sub_2606_124','MILITARY','MIXED PLASTIC FIGURE',76),
   ('seed_sub_2606_125','MILITARY','MKL MODELS',77),
   ('seed_sub_2606_126','MILITARY','NIENA',78),
   ('seed_sub_2606_127','MILITARY','ORYON',79),
   ('seed_sub_2606_128','MILITARY','OTHER',80),
   ('seed_sub_2606_129','MILITARY','OTHER PLASTIC',81),
   ('seed_sub_2606_130','MILITARY','PHILLIP SEGAL',82),
   ('seed_sub_2606_131','MILITARY','PIXYLAND-KEW',83),
   ('seed_sub_2606_132','MILITARY','SACUL',84),
   ('seed_sub_2606_133','MILITARY','SILVER DREAM STUDIOS',85),
   ('seed_sub_2606_134','MILITARY','SOLID FIGURES',86),
   ('seed_sub_2606_135','MILITARY','STADDEN',87),
   ('seed_sub_2606_136','MILITARY','STARLUX',88),
   ('seed_sub_2606_137','MILITARY','STEADFAST SOLDIERS',89),
   ('seed_sub_2606_138','MILITARY','TAYLOR & BARRETT',90),
   ('seed_sub_2606_139','MILITARY','THOMAS GUNN',91),
   ('seed_sub_2606_140','MILITARY','THOMAS GUNN WWII',92),
   ('seed_sub_2606_141','MILITARY','TIMPO LEAD',93),
   ('seed_sub_2606_142','MILITARY','TIMPO PLASTIC',94),
   ('seed_sub_2606_143','MILITARY','TIMPO ROMANS',95),
   ('seed_sub_2606_144','MILITARY','TIMPO WILD WEST',96),
   ('seed_sub_2606_145','MILITARY','TINPLATE',97),
   ('seed_sub_2606_146','MILITARY','TOY SOLDIER CENTRE',98),
   ('seed_sub_2606_147','MILITARY','TOY SOLDIERS',99),
   ('seed_sub_2606_148','MILITARY','TRADITION',100),
   ('seed_sub_2606_149','MILITARY','TRIANG',101),
   ('seed_sub_2606_150','MILITARY','TROPHY MINIATURES',102),
   ('seed_sub_2606_151','MILITARY','UNDER TWO FLAGS',103),
   ('seed_sub_2606_152','MILITARY','VERO',104),
   ('seed_sub_2606_153','MILITARY','WARGAMING',105),
   ('seed_sub_2606_154','MILITARY','WATERLINE SHIPS',106),
   ('seed_sub_2606_155','MILITARY','WEND-AL, QUIRALU',107),
   ('seed_sub_2606_156','MODELS_KITS','DRONES',1),
   ('seed_sub_2606_157','MODELS_KITS','TETHER_CARS',2),
   ('seed_sub_2606_158','MODERN_DIECAST','MOTORBIKES',1),
   ('seed_sub_2606_159','MODERN_DIECAST','PLANES AND VEHICLES',2),
   ('seed_sub_2606_160','MUSIC_MEDIA','CASSETTES',1),
   ('seed_sub_2606_161','PUBLICATIONS','ARTBOOKS',1),
   ('seed_sub_2606_162','PUBLICATIONS','FAN_ZINES',2),
   ('seed_sub_2606_163','PUBLICATIONS','HISTORICAL',3),
   ('seed_sub_2606_164','PUBLICATIONS','MANGA',4),
   ('seed_sub_2606_165','PUBLICATIONS','PRICE_GUIDES',5),
   ('seed_sub_2606_166','PUBLICATIONS','TOY REFERENCE BOOKS',6),
   ('seed_sub_2606_167','RETRO_TOYS','LEGO TV / FILM',1),
   ('seed_sub_2606_168','RETRO_TOYS','SKATEBOARDS',2),
   ('seed_sub_2606_169','SPORTS','AMERICAN_FOOTBALL',1),
   ('seed_sub_2606_170','SPORTS','BOXING',2),
   ('seed_sub_2606_171','SPORTS','CRICKET',3),
   ('seed_sub_2606_172','SPORTS','FOOTBALL_SHIRTS',4),
   ('seed_sub_2606_173','SPORTS','GOLF',5),
   ('seed_sub_2606_174','SPORTS','HOCKEY',6),
   ('seed_sub_2606_175','SPORTS','MOTOR_SPORT',7),
   ('seed_sub_2606_176','SPORTS','OLYMPICS',8),
   ('seed_sub_2606_177','SPORTS','OTHER',9),
   ('seed_sub_2606_178','SPORTS','RACING',10),
   ('seed_sub_2606_179','SPORTS','RUGBY_LEAGUE',11),
   ('seed_sub_2606_180','SPORTS','RUGBY_UNION',12),
   ('seed_sub_2606_181','SPORTS','SPORTS_STICKERS',13),
   ('seed_sub_2606_182','SPORTS','TENNIS',14),
   ('seed_sub_2606_183','SPORTS','TRADING_CARDS',15),
   ('seed_sub_2606_184','SPORTS','WRESTLING',16),
   ('seed_sub_2606_185','STAR_WARS','BOXED_ACCESSORIES',1),
   ('seed_sub_2606_186','STAR_WARS','BOXED_FIGURES_12',2),
   ('seed_sub_2606_187','STAR_WARS','CARDED_GRADED',3),
   ('seed_sub_2606_188','STAR_WARS','CARDED_UNGRADED',4),
   ('seed_sub_2606_189','STAR_WARS','CLOTHING',5),
   ('seed_sub_2606_190','STAR_WARS','COLLECTOR_PLATES',6),
   ('seed_sub_2606_191','STAR_WARS','DIECAST_MICRO',7),
   ('seed_sub_2606_192','STAR_WARS','GRADED_FIGURES_12',8),
   ('seed_sub_2606_193','STAR_WARS','LOOSE_ACCESSORIES',9),
   ('seed_sub_2606_194','STAR_WARS','LOOSE_FIGURES_12',10),
   ('seed_sub_2606_195','STAR_WARS','LOOSE_FIGURES_GRADED',11),
   ('seed_sub_2606_196','STAR_WARS','LOOSE_FIGURES_UNGRAD',12),
   ('seed_sub_2606_197','STAR_WARS','MERCHANDISE',13),
   ('seed_sub_2606_198','STAR_WARS','PROMOTIONAL',14),
   ('seed_sub_2606_199','TOY_FIGURES','CLOTHING',1),
   ('seed_sub_2606_200','TOY_FIGURES','ROLEPLAYING',2),
   ('seed_sub_2606_201','TRADING_CARDS','BOX_BREAKS',1),
   ('seed_sub_2606_202','TRADING_CARDS','CARD_SHEETS',2),
   ('seed_sub_2606_203','TRADING_CARDS','CASES',3),
   ('seed_sub_2606_204','TRADING_CARDS','GRADED_CARDS',4),
   ('seed_sub_2606_205','TRADING_CARDS','PACKS',5),
   ('seed_sub_2606_206','TRADING_CARDS','PLAYER_BUILT_DECKS',6),
   ('seed_sub_2606_207','TRADING_CARDS','PUBLICATIONS',7),
   ('seed_sub_2606_208','TRADING_CARDS','THEME DECKS',8),
   ('seed_sub_2606_209','TRADING_CARDS','TINS',9),
   ('seed_sub_2606_210','VINTAGE_DIECAST','AIRCRAFT',1),
   ('seed_sub_2606_211','VINTAGE_TOYS','NOAHS_ARKS',1)
 ) AS v(id, cat, sub, ord) ON c.name = v.cat
 ON CONFLICT ("categoryId","name") DO NOTHING`,

  // 2026-06-26 — Shipping report: parcel size + collection number on WarehouseItem
  // (synced from Receipt_Lines_Excel). Needs a full receipt-lines resync afterwards
  // to backfill historical rows. Joins to ShipmentRequestAPI.EVA_DocumentNo.
  `ALTER TABLE "WarehouseItem" ADD COLUMN IF NOT EXISTS "collectionNo"       TEXT`,
  `ALTER TABLE "WarehouseItem" ADD COLUMN IF NOT EXISTS "sizeClassification" TEXT`,
  `CREATE INDEX IF NOT EXISTS "WarehouseItem_collectionNo_idx" ON "WarehouseItem"("collectionNo")`,

  // 2026-07-07 — Accounts "Auto match / Unknown" card option: the AI reads the paying
  // card's last 4 digits off the receipt to auto-assign the card (matched against the
  // digits in the card names, e.g. "B Goodall 5895"); unresolved docs sit under the
  // "Unknown" cardholder until reconcile matches them to a card's statement.
  `ALTER TABLE "AccountingDocument" ADD COLUMN IF NOT EXISTS "cardLast4" TEXT`,

  // 2026-07-14 — iPad Acceptable Use Policy: every user reads + signs it once. One row
  // per user per policy version; the drawn signature is stored as a PNG data URL.
  `CREATE TABLE IF NOT EXISTS "TermsAcceptance" (
     "id"         TEXT NOT NULL PRIMARY KEY,
     "userId"     TEXT NOT NULL,
     "userName"   TEXT NOT NULL DEFAULT '',
     "userEmail"  TEXT NOT NULL DEFAULT '',
     "version"    TEXT NOT NULL,
     "signature"  TEXT NOT NULL,
     "acceptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
   )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "TermsAcceptance_userId_version_key" ON "TermsAcceptance"("userId","version")`,
  `CREATE INDEX IF NOT EXISTS "TermsAcceptance_userId_idx" ON "TermsAcceptance"("userId")`,

  // 2026-07-15 — Pending-migrations banner: one row ("current") holding the hash of
  // this array as of the last clean run, so the app can tell admins when a deploy has
  // brought new SQL with it.
  `CREATE TABLE IF NOT EXISTS "MigrationState" (
     "id"    TEXT NOT NULL PRIMARY KEY,
     "hash"  TEXT NOT NULL,
     "ranBy" TEXT,
     "ranAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
   )`,

  // 2026-07-15 — Photography: keep the barcode label photo that assigned a lot's
  // photos during a smart scan, so it can be checked later. Held on its own,
  // NEVER in imageUrls (which feeds the website / BC / AI descriptions).
  `ALTER TABLE "CatalogueLot" ADD COLUMN IF NOT EXISTS "labelPhotoUrl" TEXT`,

  // Access Denial Log — diagnostic table behind /admin/access-log (2026-07-16).
  `CREATE TABLE IF NOT EXISTS "AccessDenialLog" (
     "id"            TEXT NOT NULL PRIMARY KEY,
     "createdAt"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
     "appKey"        TEXT NOT NULL,
     "source"        TEXT NOT NULL,
     "referer"       TEXT,
     "sessionUserId" TEXT NOT NULL,
     "sessionEmail"  TEXT,
     "sessionName"   TEXT,
     "sessionRole"   TEXT,
     "isImpersonating" BOOLEAN NOT NULL DEFAULT FALSE,
     "adminId"       TEXT,
     "adminName"     TEXT,
     "dbUserFound"   BOOLEAN NOT NULL,
     "dbUserId"      TEXT,
     "dbEmail"       TEXT,
     "dbRole"        TEXT,
     "dbAllowedApps" TEXT[],
     "idMismatch"    BOOLEAN NOT NULL DEFAULT FALSE,
     "note"          TEXT
   )`,
  `CREATE INDEX IF NOT EXISTS "AccessDenialLog_createdAt_idx"     ON "AccessDenialLog"("createdAt")`,
  `CREATE INDEX IF NOT EXISTS "AccessDenialLog_sessionUserId_idx" ON "AccessDenialLog"("sessionUserId")`,
  // Impersonation columns — separate ALTERs so an AccessDenialLog table created
  // by an earlier run of this list also gets them.
  `ALTER TABLE "AccessDenialLog" ADD COLUMN IF NOT EXISTS "isImpersonating" BOOLEAN NOT NULL DEFAULT FALSE`,
  `ALTER TABLE "AccessDenialLog" ADD COLUMN IF NOT EXISTS "adminId"   TEXT`,
  `ALTER TABLE "AccessDenialLog" ADD COLUMN IF NOT EXISTS "adminName" TEXT`,

  // Functional indexes behind checkBarcodeAssigned (the lot wizard's "barcode
  // already assigned" check, which runs on every press of Next). They match its
  // LOWER(col) = LOWER($1) lookup; without them that query sequentially scans
  // every lot ever catalogued. Expression indexes have no schema.prisma syntax,
  // so this list is their only home — do not "tidy" them away.
  `CREATE INDEX IF NOT EXISTS "CatalogueLot_barcode_lower_idx"         ON "CatalogueLot" (LOWER("barcode"))`,
  `CREATE INDEX IF NOT EXISTS "CatalogueLot_receiptUniqueId_lower_idx" ON "CatalogueLot" (LOWER("receiptUniqueId"))`,

  // Report-only day exclusions — an admin can hide a single day from a
  // cataloguer's performance report (fixes averages skewed by odd/half days)
  // without touching the underlying timing logs.
  `CREATE TABLE IF NOT EXISTS "ReportExcludedDay" (
    "id"             TEXT NOT NULL,
    "userId"         TEXT NOT NULL,
    "day"            TEXT NOT NULL,
    "excludedById"   TEXT NOT NULL,
    "excludedByName" TEXT NOT NULL,
    "excludedAt"     TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    CONSTRAINT "ReportExcludedDay_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "ReportExcludedDay_userId_day_key" ON "ReportExcludedDay"("userId","day")`,
  `CREATE INDEX IF NOT EXISTS "ReportExcludedDay_userId_idx" ON "ReportExcludedDay"("userId")`,

  // Tamper-proof idle-gate decision log — records the server's idle decision on
  // every meaningful save plus what the device clock/timezone claimed, exposing a
  // phone whose time was changed to dodge the 9–5 working-hours check.
  `CREATE TABLE IF NOT EXISTS "IdleGateDecision" (
    "id"          TEXT NOT NULL,
    "createdAt"   TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    "userId"      TEXT NOT NULL,
    "userName"    TEXT NOT NULL,
    "auctionId"   TEXT,
    "reason"      TEXT NOT NULL,
    "blocked"     BOOLEAN NOT NULL DEFAULT FALSE,
    "idleMs"      INTEGER NOT NULL DEFAULT 0,
    "since"       TIMESTAMP(3),
    "thresholdMs" INTEGER NOT NULL DEFAULT 0,
    "clientNow"   TIMESTAMP(3),
    "clientTz"    TEXT,
    "userAgent"   TEXT,
    CONSTRAINT "IdleGateDecision_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE INDEX IF NOT EXISTS "IdleGateDecision_userId_createdAt_idx" ON "IdleGateDecision"("userId","createdAt")`,
  `CREATE INDEX IF NOT EXISTS "IdleGateDecision_createdAt_idx" ON "IdleGateDecision"("createdAt")`,

  // Per-auction Review tab key point matching mode — "strict" (exact wording,
  // e.g. trains) or "relaxed" (reworded facts allowed, e.g. Dolls & Bears).
  // Chosen in Auction Settings.
  `ALTER TABLE "CatalogueAuction" ADD COLUMN IF NOT EXISTS "reviewKpMode" TEXT NOT NULL DEFAULT 'strict'`,

  // Optional MAC address column on the Devices register.
  `ALTER TABLE "Device" ADD COLUMN IF NOT EXISTS "macAddress" TEXT`,

  // The little blue count-up lot timer, split out from showScanTimer (the away
  // prompt) so it has its own per-user toggle. Off by default.
  `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "showLotTimer" BOOLEAN NOT NULL DEFAULT FALSE`,

  // Categorised, drag-orderable Auction AI instructions list.
  `ALTER TABLE "AiPreset" ADD COLUMN IF NOT EXISTS "category" TEXT`,
  `ALTER TABLE "AiPreset" ADD COLUMN IF NOT EXISTS "sortOrder" INTEGER NOT NULL DEFAULT 0`,
  `CREATE TABLE IF NOT EXISTS "AiPresetCategory" (
    "name"      TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "AiPresetCategory_pkey" PRIMARY KEY ("name")
  )`,

  `CREATE TABLE IF NOT EXISTS "ManagerPortalHiddenCategory" (
    "category"     TEXT NOT NULL,
    "hiddenById"   TEXT NOT NULL,
    "hiddenByName" TEXT NOT NULL,
    "hiddenAt"     TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    CONSTRAINT "ManagerPortalHiddenCategory_pkey" PRIMARY KEY ("category")
  )`,

  // ── Lot Wizard "Resume lot": the in-progress lot, autosaved as they type ──
  // One row per user per sale. Photos are not kept (photoCount is only so the
  // resume banner can say how many need retaking).
  `CREATE TABLE IF NOT EXISTS "CatalogueLotDraft" (
    "id"              TEXT NOT NULL,
    "auctionId"       TEXT NOT NULL,
    "userId"          TEXT NOT NULL,
    "step"            INTEGER NOT NULL DEFAULT 2,
    "vendor"          TEXT NOT NULL DEFAULT '',
    "tote"            TEXT NOT NULL DEFAULT '',
    "receipt"         TEXT NOT NULL DEFAULT '',
    "barcode"         TEXT NOT NULL DEFAULT '',
    "keyPoints"       TEXT NOT NULL DEFAULT '',
    "aiExcluded"      BOOLEAN NOT NULL DEFAULT FALSE,
    "manualDesc"      TEXT NOT NULL DEFAULT '',
    "category"        TEXT NOT NULL DEFAULT '',
    "subCategory"     TEXT NOT NULL DEFAULT '',
    "brand"           TEXT NOT NULL DEFAULT '',
    "estimateLow"     TEXT NOT NULL DEFAULT '',
    "estimateHigh"    TEXT NOT NULL DEFAULT '',
    "cond1"           TEXT NOT NULL DEFAULT '',
    "cond2"           TEXT NOT NULL DEFAULT '',
    "boxOn"           BOOLEAN NOT NULL DEFAULT FALSE,
    "boxPrefixMode"   TEXT NOT NULL DEFAULT 'Box is',
    "boxCustomPrefix" TEXT NOT NULL DEFAULT '',
    "boxCond1"        TEXT NOT NULL DEFAULT '',
    "boxCond2"        TEXT NOT NULL DEFAULT '',
    "parcel"          TEXT NOT NULL DEFAULT '',
    "photoCount"      INTEGER NOT NULL DEFAULT 0,
    "startedAt"       TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    "updatedAt"       TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    CONSTRAINT "CatalogueLotDraft_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "CatalogueLotDraft_auctionId_userId_key" ON "CatalogueLotDraft"("auctionId", "userId")`,
  `CREATE INDEX IF NOT EXISTS "CatalogueLotDraft_userId_idx" ON "CatalogueLotDraft"("userId")`,
  `DO $$ BEGIN
    ALTER TABLE "CatalogueLotDraft" ADD CONSTRAINT "CatalogueLotDraft_auctionId_fkey"
      FOREIGN KEY ("auctionId") REFERENCES "CatalogueAuction"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  EXCEPTION WHEN duplicate_object THEN NULL; END $$`,
  `DO $$ BEGIN
    ALTER TABLE "CatalogueLotDraft" ADD CONSTRAINT "CatalogueLotDraft_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  EXCEPTION WHEN duplicate_object THEN NULL; END $$`,

  // ── Tote Check → "Match BC": what BC still needs putting right ──
  // Written when a lot's wrong Vendor/Receipt is corrected to the BC tote data,
  // because afterwards the lot no longer carries the wrong values.
  `CREATE TABLE IF NOT EXISTS "CatalogueBcCorrection" (
    "id"              TEXT NOT NULL,
    "auctionId"       TEXT NOT NULL,
    "lotId"           TEXT NOT NULL,
    "barcode"         TEXT,
    "receiptUniqueId" TEXT,
    "title"           TEXT,
    "tote"            TEXT,
    "oldVendor"       TEXT,
    "oldReceipt"      TEXT,
    "newVendor"       TEXT,
    "newReceipt"      TEXT,
    "done"            BOOLEAN NOT NULL DEFAULT FALSE,
    "doneBy"          TEXT,
    "doneAt"          TIMESTAMP(3),
    "correctedBy"     TEXT,
    "createdAt"       TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    "updatedAt"       TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    CONSTRAINT "CatalogueBcCorrection_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "CatalogueBcCorrection_auctionId_lotId_key" ON "CatalogueBcCorrection"("auctionId", "lotId")`,
  `CREATE INDEX IF NOT EXISTS "CatalogueBcCorrection_auctionId_done_idx" ON "CatalogueBcCorrection"("auctionId", "done")`,
  `DO $$ BEGIN
    ALTER TABLE "CatalogueBcCorrection" ADD CONSTRAINT "CatalogueBcCorrection_auctionId_fkey"
      FOREIGN KEY ("auctionId") REFERENCES "CatalogueAuction"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  EXCEPTION WHEN duplicate_object THEN NULL; END $$`,

  // ── IT Tools → BC Source: the Evo-soft AL source, uploaded as a zip ──
  `CREATE TABLE IF NOT EXISTS "BcSourceFile" (
    "id"         TEXT NOT NULL,
    "extension"  TEXT NOT NULL,
    "path"       TEXT NOT NULL,
    "name"       TEXT NOT NULL,
    "kind"       TEXT NOT NULL,
    "content"    TEXT NOT NULL,
    "size"       INTEGER NOT NULL,
    "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    CONSTRAINT "BcSourceFile_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "BcSourceFile_path_key" ON "BcSourceFile"("path")`,
  `CREATE INDEX IF NOT EXISTS "BcSourceFile_extension_idx" ON "BcSourceFile"("extension")`,
  `CREATE TABLE IF NOT EXISTS "BcSourceGuide" (
    "extension"   TEXT NOT NULL,
    "content"     TEXT NOT NULL,
    "model"       TEXT,
    "generatedBy" TEXT,
    "edited"      BOOLEAN NOT NULL DEFAULT FALSE,
    "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    "updatedAt"   TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    CONSTRAINT "BcSourceGuide_pkey" PRIMARY KEY ("extension")
  )`,

  // Admin-corrected AI prices (USD per 1M tokens) for the run cost estimator.
  `CREATE TABLE IF NOT EXISTS "AiModelRate" (
    "modelId"    TEXT NOT NULL,
    "inputPerM"  DOUBLE PRECISION NOT NULL,
    "outputPerM" DOUBLE PRECISION NOT NULL,
    "updatedAt"  TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    CONSTRAINT "AiModelRate_pkey" PRIMARY KEY ("modelId")
  )`,
  // End of Day → BC: per-lot, per-check "ignore this warning" (stale-sync
  // false flags). Report-only and reversible from the page.
  `CREATE TABLE IF NOT EXISTS "EodCheckDismissal" (
    "id"          TEXT NOT NULL,
    "lotId"       TEXT NOT NULL,
    "checkKey"    TEXT NOT NULL,
    "dismissedBy" TEXT,
    "dismissedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EodCheckDismissal_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "EodCheckDismissal_lotId_checkKey_key" ON "EodCheckDismissal"("lotId", "checkKey")`,
  // Activity timer: an optional note shown above the reasons in the popup.
  `ALTER TABLE "IdleTimerConfig" ADD COLUMN IF NOT EXISTS "message" TEXT`,
  // Facilities → First Aid. Everything except AccidentReport is shown on the PUBLIC page.
  `CREATE TABLE IF NOT EXISTS "FirstAider" (
    "id" TEXT NOT NULL, "name" TEXT NOT NULL, "roleTitle" TEXT, "location" TEXT, "phone" TEXT,
    "photoKey" TEXT, "sortOrder" INTEGER NOT NULL DEFAULT 0, "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "FirstAider_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE TABLE IF NOT EXISTS "FirstAidKit" (
    "id" TEXT NOT NULL, "kind" TEXT NOT NULL DEFAULT 'KIT', "label" TEXT NOT NULL, "whereText" TEXT,
    "photoKey" TEXT, "sortOrder" INTEGER NOT NULL DEFAULT 0, "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "FirstAidKit_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE TABLE IF NOT EXISTS "FirstAidInfo" (
    "id" TEXT NOT NULL DEFAULT 'global', "emergencySteps" TEXT, "siteAddress" TEXT,
    "assemblyPoint" TEXT, "extraNotes" TEXT, "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "FirstAidInfo_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE TABLE IF NOT EXISTS "AccidentReport" (
    "id" TEXT NOT NULL, "reporterName" TEXT NOT NULL, "reporterPhone" TEXT, "injuredName" TEXT,
    "happenedAt" TEXT, "location" TEXT, "description" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'NEW', "handledBy" TEXT, "handledAt" TIMESTAMP(3), "ipHash" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AccidentReport_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE INDEX IF NOT EXISTS "AccidentReport_createdAt_idx" ON "AccidentReport"("createdAt")`,
  `CREATE INDEX IF NOT EXISTS "AccidentReport_ipHash_createdAt_idx" ON "AccidentReport"("ipHash", "createdAt")`,
  // Accident book (BI 510) fields — parts 1-3 public, part 4 employer-only.
  `ALTER TABLE "AccidentReport" ADD COLUMN IF NOT EXISTS "injuredAddress" TEXT`,
  `ALTER TABLE "AccidentReport" ADD COLUMN IF NOT EXISTS "injuredOccupation" TEXT`,
  `ALTER TABLE "AccidentReport" ADD COLUMN IF NOT EXISTS "reporterAddress" TEXT`,
  `ALTER TABLE "AccidentReport" ADD COLUMN IF NOT EXISTS "reporterOccupation" TEXT`,
  `ALTER TABLE "AccidentReport" ADD COLUMN IF NOT EXISTS "happenedOn" TIMESTAMP(3)`,
  `ALTER TABLE "AccidentReport" ADD COLUMN IF NOT EXISTS "injuryDetails" TEXT`,
  `ALTER TABLE "AccidentReport" ADD COLUMN IF NOT EXISTS "reportedOn" TIMESTAMP(3)`,
  `ALTER TABLE "AccidentReport" ADD COLUMN IF NOT EXISTS "recordedBy" TEXT`,
  `ALTER TABLE "AccidentReport" ADD COLUMN IF NOT EXISTS "riddorReportable" BOOLEAN`,
  `ALTER TABLE "AccidentReport" ADD COLUMN IF NOT EXISTS "riddorRef" TEXT`,
  `ALTER TABLE "AccidentReport" ADD COLUMN IF NOT EXISTS "employerNotes" TEXT`,
  // Facilities → Site Plan: one drawing any app can mark up.
  `CREATE TABLE IF NOT EXISTS "SitePlan" (
    "id" TEXT NOT NULL, "name" TEXT NOT NULL, "imageKey" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true, "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SitePlan_pkey" PRIMARY KEY ("id")
  )`,
  `ALTER TABLE "FirstAidKit" ADD COLUMN IF NOT EXISTS "planId" TEXT`,
  `ALTER TABLE "FirstAidKit" ADD COLUMN IF NOT EXISTS "pinX" DOUBLE PRECISION`,
  `ALTER TABLE "FirstAidKit" ADD COLUMN IF NOT EXISTS "pinY" DOUBLE PRECISION`,
  // Marketing Reports → Business Plan tab: saved plans, their objectives and actions.
  `CREATE TABLE IF NOT EXISTS "MarketingPlan" (
    "id" TEXT NOT NULL, "name" TEXT NOT NULL, "periodLabel" TEXT,
    "status" TEXT NOT NULL DEFAULT 'DRAFT', "rangeKey" TEXT NOT NULL DEFAULT '28d',
    "ukOnly" BOOLEAN NOT NULL DEFAULT false, "excludeBots" BOOLEAN NOT NULL DEFAULT false,
    "summary" TEXT, "audience" TEXT, "competitors" TEXT,
    "snapshot" JSONB, "snapshotAt" TIMESTAMP(3), "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "MarketingPlan_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE TABLE IF NOT EXISTS "MarketingPlanObjective" (
    "id" TEXT NOT NULL, "planId" TEXT NOT NULL, "title" TEXT NOT NULL,
    "metric" TEXT, "baseline" TEXT, "target" TEXT, "dueBy" TEXT, "notes" TEXT,
    "source" TEXT NOT NULL DEFAULT 'manual', "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MarketingPlanObjective_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE TABLE IF NOT EXISTS "MarketingPlanAction" (
    "id" TEXT NOT NULL, "planId" TEXT NOT NULL, "channel" TEXT NOT NULL DEFAULT 'other',
    "title" TEXT NOT NULL, "detail" TEXT, "owner" TEXT, "dueBy" TEXT,
    "effort" TEXT, "impact" TEXT, "status" TEXT NOT NULL DEFAULT 'TODO',
    "source" TEXT NOT NULL DEFAULT 'manual', "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MarketingPlanAction_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE INDEX IF NOT EXISTS "MarketingPlanObjective_planId_idx" ON "MarketingPlanObjective"("planId")`,
  `CREATE INDEX IF NOT EXISTS "MarketingPlanAction_planId_idx" ON "MarketingPlanAction"("planId")`,
  `DO $$ BEGIN
    ALTER TABLE "MarketingPlanObjective" ADD CONSTRAINT "MarketingPlanObjective_planId_fkey"
      FOREIGN KEY ("planId") REFERENCES "MarketingPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  EXCEPTION WHEN duplicate_object THEN NULL; END $$`,
  `DO $$ BEGIN
    ALTER TABLE "MarketingPlanAction" ADD CONSTRAINT "MarketingPlanAction_planId_fkey"
      FOREIGN KEY ("planId") REFERENCES "MarketingPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  EXCEPTION WHEN duplicate_object THEN NULL; END $$`,
  // Auto Pipeline overnight queue — one row per sale waiting its turn.
  `CREATE TABLE IF NOT EXISTS "PipelineQueueItem" (
    "id" TEXT NOT NULL, "code" TEXT NOT NULL, "auctionId" TEXT,
    "position" INTEGER NOT NULL DEFAULT 0, "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "preset" TEXT NOT NULL DEFAULT '', "model" TEXT NOT NULL DEFAULT '', "fallbackModel" TEXT NOT NULL DEFAULT '',
    "grounded" BOOLEAN NOT NULL DEFAULT false, "autoApply" BOOLEAN NOT NULL DEFAULT true,
    "onlyWithPhotos" BOOLEAN NOT NULL DEFAULT false, "skipHasDesc" BOOLEAN NOT NULL DEFAULT false,
    "kpRelaxed" BOOLEAN NOT NULL DEFAULT false,
    "stage" TEXT NOT NULL DEFAULT 'batch', "done" INTEGER NOT NULL DEFAULT 0,
    "total" INTEGER NOT NULL DEFAULT 0, "skipped" INTEGER NOT NULL DEFAULT 0,
    "retryAfter" TIMESTAMP(3), "lastMessage" TEXT, "logText" TEXT,
    "startedAt" TIMESTAMP(3), "finishedAt" TIMESTAMP(3), "heartbeatAt" TIMESTAMP(3),
    "addedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PipelineQueueItem_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE INDEX IF NOT EXISTS "PipelineQueueItem_status_position_idx" ON "PipelineQueueItem"("status", "position")`,
  // Admin → Patches & Changes: the development record + saved manager reports.
  `CREATE TABLE IF NOT EXISTS "DeployChange" (
    "id" TEXT NOT NULL, "sha" TEXT NOT NULL, "subject" TEXT NOT NULL, "author" TEXT,
    "committedAt" TIMESTAMP(3) NOT NULL, "source" TEXT NOT NULL DEFAULT 'git', "environment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DeployChange_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "DeployChange_sha_key" ON "DeployChange"("sha")`,
  `CREATE INDEX IF NOT EXISTS "DeployChange_committedAt_idx" ON "DeployChange"("committedAt")`,
  `CREATE TABLE IF NOT EXISTS "ChangeReport" (
    "id" TEXT NOT NULL, "title" TEXT NOT NULL,
    "periodFrom" TIMESTAMP(3) NOT NULL, "periodTo" TIMESTAMP(3) NOT NULL,
    "body" TEXT NOT NULL, "changeCount" INTEGER NOT NULL DEFAULT 0,
    "model" TEXT, "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ChangeReport_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE INDEX IF NOT EXISTS "ChangeReport_createdAt_idx" ON "ChangeReport"("createdAt")`,
  // Facilities → Induction: the deck as editable slides, the signable forms, and the signatures.
  `CREATE TABLE IF NOT EXISTS "InductionSlide" (
    "id" TEXT NOT NULL, "title" TEXT NOT NULL, "subtitle" TEXT, "body" TEXT,
    "imageKey" TEXT, "videoUrl" TEXT, "liveBlock" TEXT NOT NULL DEFAULT 'NONE', "notes" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0, "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "InductionSlide_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE INDEX IF NOT EXISTS "InductionSlide_sortOrder_idx" ON "InductionSlide"("sortOrder")`,
  `CREATE TABLE IF NOT EXISTS "InductionForm" (
    "id" TEXT NOT NULL, "key" TEXT NOT NULL, "title" TEXT NOT NULL,
    "intro" TEXT, "body" TEXT, "declaration" TEXT,
    "askCompany" BOOLEAN NOT NULL DEFAULT true, "askJobTitle" BOOLEAN NOT NULL DEFAULT true,
    "askStartDate" BOOLEAN NOT NULL DEFAULT false, "askNotes" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true, "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "InductionForm_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "InductionForm_key_key" ON "InductionForm"("key")`,
  `CREATE TABLE IF NOT EXISTS "InductionFormItem" (
    "id" TEXT NOT NULL, "formId" TEXT NOT NULL, "label" TEXT NOT NULL, "detail" TEXT,
    "required" BOOLEAN NOT NULL DEFAULT true, "sortOrder" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "InductionFormItem_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE INDEX IF NOT EXISTS "InductionFormItem_formId_idx" ON "InductionFormItem"("formId")`,
  `DO $$ BEGIN
    ALTER TABLE "InductionFormItem" ADD CONSTRAINT "InductionFormItem_formId_fkey"
      FOREIGN KEY ("formId") REFERENCES "InductionForm"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  EXCEPTION WHEN duplicate_object THEN NULL; END $$`,
  // ⚠ No foreign key to InductionForm on purpose — a signed record must survive the form being
  // edited or deleted, so the wording is snapshotted onto the row instead.
  `CREATE TABLE IF NOT EXISTS "InductionSignature" (
    "id" TEXT NOT NULL, "formId" TEXT NOT NULL, "formKey" TEXT NOT NULL DEFAULT '',
    "formTitle" TEXT NOT NULL, "bodySnapshot" TEXT, "declarationSnapshot" TEXT, "items" JSONB,
    "personName" TEXT NOT NULL, "company" TEXT, "jobTitle" TEXT, "startDate" TEXT, "notes" TEXT,
    "signature" TEXT NOT NULL, "takenById" TEXT, "takenByName" TEXT,
    "signedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "InductionSignature_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE INDEX IF NOT EXISTS "InductionSignature_formId_idx" ON "InductionSignature"("formId")`,
  `CREATE INDEX IF NOT EXISTS "InductionSignature_personName_idx" ON "InductionSignature"("personName")`,
  `CREATE INDEX IF NOT EXISTS "InductionSignature_signedAt_idx" ON "InductionSignature"("signedAt")`,
  `ALTER TABLE "InductionSlide" ADD COLUMN IF NOT EXISTS "layout" TEXT NOT NULL DEFAULT 'CONTENT'`,
  `ALTER TABLE "InductionSlide" ADD COLUMN IF NOT EXISTS "graphic" TEXT`,
  // One-off: give the slides that were seeded BEFORE layouts and graphics existed their proper
  // look, so nobody has to set 21 dropdowns by hand.
  // ⚠ Every statement is guarded on "graphic" IS NULL — i.e. "this slide has never been through
  // this" — and the last one stamps every remaining slide, so the whole block can only ever
  // affect a row once. Re-running Run Migrations cannot undo a choice made afterwards.
  `UPDATE "InductionSlide" SET "layout"='TITLE', "graphic"='NONE'
     WHERE "graphic" IS NULL AND "title" IN ('Health & Safety Induction', 'Any questions?')`,
  `UPDATE "InductionSlide" SET "layout"='STATEMENT', "graphic"='NONE'
     WHERE "graphic" IS NULL AND "title" IN ('Personal effects', 'Data protection', 'Waste and recycling', 'Risk assessments')`,
  `UPDATE "InductionSlide" SET "graphic"='EXTINGUISHERS' WHERE "graphic" IS NULL AND "title" = 'Fire equipment'`,
  `UPDATE "InductionSlide" SET "graphic"='STEPS' WHERE "graphic" IS NULL AND "title" = 'In an emergency'`,
  `UPDATE "InductionSlide" SET "layout"='CARDS', "graphic"='NONE'
     WHERE "graphic" IS NULL AND "title" IN ('Potential workplace hazards', 'Objectives of this induction', 'Who to speak to')`,
  `UPDATE "InductionSlide" SET "graphic"='NONE' WHERE "graphic" IS NULL`,
  // A cataloguer who writes their own descriptions — every lot they create is excluded from AI.
  `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "manualDescriptions" BOOLEAN NOT NULL DEFAULT false`,
  // Review tab — a key-point mismatch confirmed as a cataloguer mistake (the key points were
  // wrong, the description is right), so the lot stops counting as needing attention.
  `ALTER TABLE "CatalogueLot" ADD COLUMN IF NOT EXISTS "kpFixNote" TEXT`,
  `ALTER TABLE "CatalogueLot" ADD COLUMN IF NOT EXISTS "kpFixedBy" TEXT`,
  `ALTER TABLE "CatalogueLot" ADD COLUMN IF NOT EXISTS "kpFixedAt" TIMESTAMP(3)`,
  // Who catalogued a BC line, for the ~50k rows where EVA_CataloguedBy is blank.
  `ALTER TABLE "WarehouseItem" ADD COLUMN IF NOT EXISTS "cataloguedByUser" TEXT`,
  `ALTER TABLE "WarehouseItem" ADD COLUMN IF NOT EXISTS "bcCreatedBy" TEXT`,
  // What's in a tote (BC's articleCategory / articleSubcategory) — shown on the Admin Centre.
  `ALTER TABLE "WarehouseTote" ADD COLUMN IF NOT EXISTS "category" TEXT`,
  `ALTER TABLE "WarehouseTote" ADD COLUMN IF NOT EXISTS "subCategory" TEXT`,
  // BC's free-text "Contents Description" for a tote — shown to the cataloguer in the lot wizard.
  `ALTER TABLE "WarehouseTote" ADD COLUMN IF NOT EXISTS "contents" TEXT`,
  // When a cataloguer last STARTED a lot, stamped by the server — the idle gap is measured
  // to here rather than to the save, so a lot's own working time isn't counted as a break.
  `CREATE TABLE IF NOT EXISTS "CataloguerLotStart" (
     "userId"    TEXT NOT NULL,
     "startedAt" TIMESTAMP(3) NOT NULL,
     CONSTRAINT "CataloguerLotStart_pkey" PRIMARY KEY ("userId")
   )`,
  `DO $$ BEGIN
    ALTER TABLE "CataloguerLotStart" ADD CONSTRAINT "CataloguerLotStart_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  EXCEPTION WHEN duplicate_object THEN NULL; END $$`,
  // Auction Manager ⭐ — the sales a person is working on, pinned to the top. Per user.
  `CREATE TABLE IF NOT EXISTS "CatalogueAuctionFavourite" (
     "userId"    TEXT NOT NULL,
     "auctionId" TEXT NOT NULL,
     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
     CONSTRAINT "CatalogueAuctionFavourite_pkey" PRIMARY KEY ("userId", "auctionId")
   )`,
  `CREATE INDEX IF NOT EXISTS "CatalogueAuctionFavourite_auctionId_idx" ON "CatalogueAuctionFavourite"("auctionId")`,
  `DO $$ BEGIN
    ALTER TABLE "CatalogueAuctionFavourite" ADD CONSTRAINT "CatalogueAuctionFavourite_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  EXCEPTION WHEN duplicate_object THEN NULL; END $$`,
  `DO $$ BEGIN
    ALTER TABLE "CatalogueAuctionFavourite" ADD CONSTRAINT "CatalogueAuctionFavourite_auctionId_fkey"
      FOREIGN KEY ("auctionId") REFERENCES "CatalogueAuction"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  EXCEPTION WHEN duplicate_object THEN NULL; END $$`,
  // ── IT & Admin → Training ──
  // A course per panel of the Hub, editable in the app. Reads are try/caught everywhere
  // because the code reaches Railway before this button is pressed.
  `CREATE TABLE IF NOT EXISTS "TrainingModule" (
     "id"        TEXT NOT NULL,
     "key"       TEXT NOT NULL,
     "title"     TEXT NOT NULL,
     "icon"      TEXT NOT NULL DEFAULT '📘',
     "blurb"     TEXT,
     "href"      TEXT,
     "appKey"    TEXT,
     "accent"    TEXT NOT NULL DEFAULT 'indigo',
     "sortOrder" INTEGER NOT NULL DEFAULT 0,
     "active"    BOOLEAN NOT NULL DEFAULT true,
     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
     CONSTRAINT "TrainingModule_pkey" PRIMARY KEY ("id")
   )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "TrainingModule_key_key" ON "TrainingModule"("key")`,
  `CREATE INDEX IF NOT EXISTS "TrainingModule_sortOrder_idx" ON "TrainingModule"("sortOrder")`,
  `CREATE TABLE IF NOT EXISTS "TrainingSlide" (
     "id"        TEXT NOT NULL,
     "moduleId"  TEXT NOT NULL,
     "title"     TEXT NOT NULL,
     "subtitle"  TEXT,
     "body"      TEXT,
     "imageKey"  TEXT,
     "videoUrl"  TEXT,
     "layout"    TEXT NOT NULL DEFAULT 'CONTENT',
     "graphic"   TEXT NOT NULL DEFAULT 'NONE',
     "tryHref"   TEXT,
     "tryLabel"  TEXT,
     "notes"     TEXT,
     "sortOrder" INTEGER NOT NULL DEFAULT 0,
     "active"    BOOLEAN NOT NULL DEFAULT true,
     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
     CONSTRAINT "TrainingSlide_pkey" PRIMARY KEY ("id")
   )`,
  `CREATE INDEX IF NOT EXISTS "TrainingSlide_moduleId_sortOrder_idx" ON "TrainingSlide"("moduleId", "sortOrder")`,
  `DO $$ BEGIN
    ALTER TABLE "TrainingSlide" ADD CONSTRAINT "TrainingSlide_moduleId_fkey"
      FOREIGN KEY ("moduleId") REFERENCES "TrainingModule"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  EXCEPTION WHEN duplicate_object THEN NULL; END $$`,
  `CREATE TABLE IF NOT EXISTS "TrainingExercise" (
     "id"        TEXT NOT NULL,
     "moduleId"  TEXT NOT NULL,
     "title"     TEXT NOT NULL,
     "brief"     TEXT NOT NULL,
     "panel"     TEXT,
     "kind"      TEXT NOT NULL DEFAULT 'FREE_TEXT',
     "params"    JSONB,
     "expected"  TEXT,
     "hint"      TEXT,
     "explain"   TEXT,
     "sortOrder" INTEGER NOT NULL DEFAULT 0,
     "active"    BOOLEAN NOT NULL DEFAULT true,
     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
     CONSTRAINT "TrainingExercise_pkey" PRIMARY KEY ("id")
   )`,
  `CREATE INDEX IF NOT EXISTS "TrainingExercise_moduleId_sortOrder_idx" ON "TrainingExercise"("moduleId", "sortOrder")`,
  `DO $$ BEGIN
    ALTER TABLE "TrainingExercise" ADD CONSTRAINT "TrainingExercise_moduleId_fkey"
      FOREIGN KEY ("moduleId") REFERENCES "TrainingModule"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  EXCEPTION WHEN duplicate_object THEN NULL; END $$`,
  `CREATE TABLE IF NOT EXISTS "TrainingProgress" (
     "userId"      TEXT NOT NULL,
     "moduleId"    TEXT NOT NULL,
     "userName"    TEXT NOT NULL DEFAULT '',
     "slidesSeen"  INTEGER NOT NULL DEFAULT 0,
     "deckDoneAt"  TIMESTAMP(3),
     "passedIds"   TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
     "attempts"    INTEGER NOT NULL DEFAULT 0,
     "lastAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
     "completedAt" TIMESTAMP(3),
     CONSTRAINT "TrainingProgress_pkey" PRIMARY KEY ("userId", "moduleId")
   )`,
  `CREATE INDEX IF NOT EXISTS "TrainingProgress_moduleId_idx" ON "TrainingProgress"("moduleId")`,
  // ── Admin → Saved AI Flags ──
  // A frozen copy of the Review tab's flagged lots, taken before an AI run overwrites them.
  // No foreign keys on purpose — an archive must outlive the lot and the sale.
  `CREATE TABLE IF NOT EXISTS "SavedAiFlag" (
     "id"              TEXT NOT NULL,
     "batchId"         TEXT NOT NULL,
     "label"           TEXT NOT NULL DEFAULT '',
     "auctionId"       TEXT NOT NULL,
     "auctionCode"     TEXT NOT NULL DEFAULT '',
     "auctionName"     TEXT NOT NULL DEFAULT '',
     "lotId"           TEXT NOT NULL,
     "barcode"         TEXT,
     "receiptUniqueId" TEXT,
     "title"           TEXT NOT NULL DEFAULT '',
     "keyPoints"       TEXT,
     "description"     TEXT,
     "condition"       TEXT,
     "category"        TEXT,
     "subCategory"     TEXT,
     "brand"           TEXT,
     "estimateLow"     INTEGER,
     "estimateHigh"    INTEGER,
     "aiEstimateLow"   INTEGER,
     "aiEstimateHigh"  INTEGER,
     "imageUrls"       TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
     "cataloguedBy"    TEXT,
     "aiFlagNote"      TEXT,
     "reviewFlag"      TEXT,
     "reviewFlaggedBy" TEXT,
     "reviewFlaggedAt" TIMESTAMP(3),
     "kpFixNote"       TEXT,
     "kpFixedBy"       TEXT,
     "kpFixedAt"       TIMESTAMP(3),
     "kpMode"          TEXT NOT NULL DEFAULT 'strict',
     "savedAt"         TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
     "savedById"       TEXT,
     "savedByName"     TEXT NOT NULL DEFAULT '',
     CONSTRAINT "SavedAiFlag_pkey" PRIMARY KEY ("id")
   )`,
  `CREATE INDEX IF NOT EXISTS "SavedAiFlag_batchId_idx" ON "SavedAiFlag"("batchId")`,
  `CREATE INDEX IF NOT EXISTS "SavedAiFlag_auctionId_idx" ON "SavedAiFlag"("auctionId")`,
  `CREATE INDEX IF NOT EXISTS "SavedAiFlag_savedAt_idx" ON "SavedAiFlag"("savedAt")`,
  // Added after the table — safe on an environment that already created it.
  `ALTER TABLE "SavedAiFlag" ADD COLUMN IF NOT EXISTS "kpFixedBy" TEXT`,
  `ALTER TABLE "SavedAiFlag" ADD COLUMN IF NOT EXISTS "kpFixedAt" TIMESTAMP(3)`,
  `ALTER TABLE "SavedAiFlag" ADD COLUMN IF NOT EXISTS "kpMode" TEXT NOT NULL DEFAULT 'strict'`,
  // ── Training → sign-off ──
  // No foreign keys on purpose: a signed record must outlive the course it refers to.
  `CREATE TABLE IF NOT EXISTS "TrainingSignature" (
     "id"          TEXT NOT NULL,
     "userId"      TEXT NOT NULL,
     "userName"    TEXT NOT NULL,
     "userEmail"   TEXT,
     "moduleId"    TEXT NOT NULL,
     "moduleKey"   TEXT NOT NULL,
     "moduleTitle" TEXT NOT NULL,
     "slidesTotal" INTEGER NOT NULL DEFAULT 0,
     "tasksTotal"  INTEGER NOT NULL DEFAULT 0,
     "tasksPassed" INTEGER NOT NULL DEFAULT 0,
     "declaration" TEXT NOT NULL,
     "signature"   TEXT NOT NULL,
     "signedAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
     CONSTRAINT "TrainingSignature_pkey" PRIMARY KEY ("id")
   )`,
  `CREATE INDEX IF NOT EXISTS "TrainingSignature_moduleKey_idx" ON "TrainingSignature"("moduleKey")`,
  `CREATE INDEX IF NOT EXISTS "TrainingSignature_userId_idx" ON "TrainingSignature"("userId")`,
  `CREATE INDEX IF NOT EXISTS "TrainingSignature_signedAt_idx" ON "TrainingSignature"("signedAt")`,

  // Overnight AI Upgrade runs (2026-08-20) — the queue gains a run kind, and the
  // rewrites are held per lot for morning review (nothing applies until accepted).
  `ALTER TABLE "PipelineQueueItem" ADD COLUMN IF NOT EXISTS "kind" TEXT NOT NULL DEFAULT 'pipeline'`,
  `ALTER TABLE "PipelineQueueItem" ADD COLUMN IF NOT EXISTS "upgradeModes" TEXT NOT NULL DEFAULT ''`,
  `CREATE TABLE IF NOT EXISTS "UpgradeLot" (
    "id"        TEXT NOT NULL,
    "queueId"   TEXT NOT NULL,
    "lotId"     TEXT NOT NULL,
    "label"     TEXT NOT NULL DEFAULT '',
    "original"  TEXT NOT NULL DEFAULT '',
    "revised"   TEXT NOT NULL DEFAULT '',
    "status"    TEXT NOT NULL DEFAULT 'done',
    "accepted"  BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "UpgradeLot_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "UpgradeLot_queueId_fkey" FOREIGN KEY ("queueId")
      REFERENCES "PipelineQueueItem"("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "UpgradeLot_queueId_lotId_key" ON "UpgradeLot"("queueId", "lotId")`,
  `CREATE INDEX IF NOT EXISTS "UpgradeLot_queueId_idx" ON "UpgradeLot"("queueId")`,

  // 2026-08-26 — Terms & Signatures: an admin can withdraw somebody's acceptance so they have
  // to sign the policy again. The live TermsAcceptance row is deleted (that is what makes the
  // gate re-prompt) and copied here first, so the withdrawn signature is not destroyed.
  `CREATE TABLE IF NOT EXISTS "TermsRevocation" (
    "id"          TEXT NOT NULL PRIMARY KEY,
    "userId"      TEXT NOT NULL,
    "userName"    TEXT NOT NULL DEFAULT '',
    "userEmail"   TEXT NOT NULL DEFAULT '',
    "version"     TEXT NOT NULL,
    "signature"   TEXT NOT NULL,
    "acceptedAt"  TIMESTAMP(3) NOT NULL,
    "revokedAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedById" TEXT NOT NULL,
    "revokedBy"   TEXT NOT NULL DEFAULT '',
    "reason"      TEXT NOT NULL DEFAULT ''
  )`,
  `CREATE INDEX IF NOT EXISTS "TermsRevocation_userId_idx" ON "TermsRevocation"("userId")`,
  `CREATE INDEX IF NOT EXISTS "TermsRevocation_revokedAt_idx" ON "TermsRevocation"("revokedAt")`,

  // Quick mode on a queued sale — the runner paces itself instead of waiting a
  // flat 12s between lots. Default false, so every existing row is unchanged.
  `ALTER TABLE "PipelineQueueItem" ADD COLUMN IF NOT EXISTS "fastMode" BOOLEAN NOT NULL DEFAULT false`,

  // Archive an Auction AI instruction: out of the Instructions list and out of
  // every run dropdown, but still resolvable by key so a queued overnight sale
  // holding that name keeps running. Default false, so nothing is hidden today.
  `ALTER TABLE "AiPreset" ADD COLUMN IF NOT EXISTS "archived" BOOLEAN NOT NULL DEFAULT FALSE`,

  // IT Tools → Screen Recorder: one row per recording, written only after the
  // file has landed in R2 (the browser uploads straight there).
  `CREATE TABLE IF NOT EXISTS "ScreenRecording" (
    "id"             TEXT NOT NULL,
    "title"          TEXT NOT NULL,
    "key"            TEXT NOT NULL,
    "contentType"    TEXT NOT NULL,
    "sizeBytes"      INTEGER NOT NULL,
    "durationMs"     INTEGER NOT NULL,
    "recordedBy"     TEXT NOT NULL,
    "recordedByName" TEXT NOT NULL,
    "createdAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ScreenRecording_pkey" PRIMARY KEY ("id")
  )`,

  // IT Tools → Screenshots: one row per saved, marked-up screenshot; the PNG
  // is already in R2 before the row exists.
  `CREATE TABLE IF NOT EXISTS "ScreenCapture" (
    "id"          TEXT NOT NULL,
    "title"       TEXT NOT NULL,
    "key"         TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "sizeBytes"   INTEGER NOT NULL,
    "width"       INTEGER NOT NULL,
    "height"      INTEGER NOT NULL,
    "takenBy"     TEXT NOT NULL,
    "takenByName" TEXT NOT NULL,
    "createdAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ScreenCapture_pkey" PRIMARY KEY ("id")
  )`,

  // Databases → Lot Archive: the pre-BC lot history from the old system's export.
  `CREATE TABLE IF NOT EXISTS "ArchiveLot" (
    "id"           TEXT NOT NULL,
    "auctionId"    INTEGER NOT NULL,
    "auctionDate"  TIMESTAMP(3),
    "saleTitle"    TEXT NOT NULL,
    "lot"          INTEGER NOT NULL,
    "description"  TEXT NOT NULL,
    "estimateLow"  DOUBLE PRECISION,
    "estimateHigh" DOUBLE PRECISION,
    "hammerPrice"  DOUBLE PRECISION,
    "imageKeys"    TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "importedAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ArchiveLot_pkey" PRIMARY KEY ("id")
  )`,
  // (The sale + lot unique index that used to be created here is gone: identity is the
  // LotID — see the later block, which also drops it where it still exists.)
  `CREATE INDEX IF NOT EXISTS "ArchiveLot_auctionDate_idx" ON "ArchiveLot"("auctionDate")`,
  `CREATE INDEX IF NOT EXISTS "ArchiveLot_hammerPrice_idx" ON "ArchiveLot"("hammerPrice")`,
  `CREATE TABLE IF NOT EXISTS "ArchiveImport" (
    "id"        TEXT NOT NULL,
    "key"       TEXT NOT NULL,
    "filename"  TEXT NOT NULL,
    "totalRows" INTEGER NOT NULL DEFAULT 0,
    "offset"    INTEGER NOT NULL DEFAULT 0,
    "added"     INTEGER NOT NULL DEFAULT 0,
    "skipped"   INTEGER NOT NULL DEFAULT 0,
    "bad"       INTEGER NOT NULL DEFAULT 0,
    "done"      BOOLEAN NOT NULL DEFAULT false,
    "error"     TEXT,
    "startedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ArchiveImport_pkey" PRIMARY KEY ("id")
  )`,
  // Lot Archive ← the website: LotIDs, photo paths and sales pulled from vectis.co.uk.
  `ALTER TABLE "ArchiveLot"
    ADD COLUMN IF NOT EXISTS "lotId" TEXT,
    ADD COLUMN IF NOT EXISTS "siteLotId" INTEGER,
    ADD COLUMN IF NOT EXISTS "sitePhoto" TEXT,
    ADD COLUMN IF NOT EXISTS "photoKey" TEXT,
    ADD COLUMN IF NOT EXISTS "siteHammerPrice" DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS "source" TEXT NOT NULL DEFAULT 'sheet'`,
  `ALTER TABLE "ArchiveLot" ADD COLUMN IF NOT EXISTS "photoXlKey" TEXT`,
  `ALTER TABLE "ArchiveLot" ADD COLUMN IF NOT EXISTS "siteLink" TEXT`,
  // Databases → BC Database: the website's long description / link / photo per BC lot.
  `CREATE TABLE IF NOT EXISTS "BcLotWeb" (
    "uniqueId"        TEXT NOT NULL,
    "auctionCode"     TEXT,
    "lotNumber"       INTEGER,
    "description"     TEXT,
    "siteLotId"       INTEGER,
    "siteLink"        TEXT,
    "sitePhoto"       TEXT,
    "photoKey"        TEXT,
    "photoXlKey"      TEXT,
    "siteHammerPrice" DOUBLE PRECISION,
    "pulledAt"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BcLotWeb_pkey" PRIMARY KEY ("uniqueId")
  )`,
  `CREATE INDEX IF NOT EXISTS "BcLotWeb_auctionCode_idx" ON "BcLotWeb"("auctionCode")`,
  // ⚠ MISSED WHEN IT SHIPPED (added 2026-09-09). The Prisma migration for siteSaleId existed as a
  // file but never made it into this array, so the Run Migrations button had nothing to run and
  // production never got the column — while staging had it and looked fine. Everything that reads
  // BcLotWeb then failed on production only, which is the most misleading shape a bug can take.
  // Which website sale number a lot came from, so the next collection starts after it.
  `ALTER TABLE "BcLotWeb" ADD COLUMN IF NOT EXISTS "siteSaleId" INTEGER`,
  `CREATE INDEX IF NOT EXISTS "BcLotWeb_siteSaleId_idx" ON "BcLotWeb"("siteSaleId")`,
  `CREATE INDEX IF NOT EXISTS "WarehouseItem_auctionDate_idx" ON "WarehouseItem"("auctionDate")`,
  `CREATE INDEX IF NOT EXISTS "WarehouseItem_hammerPrice_idx" ON "WarehouseItem"("hammerPrice")`,
  // Identity is the LotID: sale + lot number repeats within multi-day sales.
  `DROP INDEX IF EXISTS "ArchiveLot_auctionId_lot_key"`,
  `DROP INDEX IF EXISTS "ArchiveLot_lotId_idx"`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "ArchiveLot_lotId_key" ON "ArchiveLot"("lotId")`,
  `CREATE INDEX IF NOT EXISTS "ArchiveLot_auctionId_lot_idx" ON "ArchiveLot"("auctionId", "lot")`,
  `CREATE TABLE IF NOT EXISTS "ArchiveSale" (
    "siteId"    INTEGER NOT NULL,
    "auctionId" INTEGER,
    "title"     TEXT NOT NULL,
    "saleDate"  TIMESTAMP(3),
    "lots"      INTEGER NOT NULL DEFAULT 0,
    "finished"  BOOLEAN NOT NULL DEFAULT false,
    "pulledAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ArchiveSale_pkey" PRIMARY KEY ("siteId")
  )`,
  `CREATE INDEX IF NOT EXISTS "ArchiveSale_auctionId_idx" ON "ArchiveSale"("auctionId")`,

  // BC's own truth about which receipt a tote is on. EVA_TOT_ReceiptTote is keyed on
  // (Receipt No., Line No.), so one tote number can sit on several receipts — WarehouseTote is
  // unique on toteNo and keeps only one. Separate table on purpose: every existing check reads
  // WarehouseTote and must keep reporting exactly what it reports today.
  `CREATE TABLE IF NOT EXISTS "WarehouseReceiptTote" (
    "id"          TEXT NOT NULL,
    "bcSystemId"  TEXT NOT NULL,
    "receiptNo"   TEXT NOT NULL,
    "toteNo"      TEXT NOT NULL,
    "lineNo"      INTEGER,
    "vendorNo"    TEXT,
    "vendorName"  TEXT,
    "catalogued"  BOOLEAN NOT NULL DEFAULT false,
    "bcCreatedAt" TIMESTAMP(3),
    "syncedAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "WarehouseReceiptTote_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "WarehouseReceiptTote_bcSystemId_key" ON "WarehouseReceiptTote"("bcSystemId")`,
  `CREATE INDEX IF NOT EXISTS "WarehouseReceiptTote_toteNo_idx" ON "WarehouseReceiptTote"("toteNo")`,
  `CREATE INDEX IF NOT EXISTS "WarehouseReceiptTote_receiptNo_idx" ON "WarehouseReceiptTote"("receiptNo")`,
  `CREATE INDEX IF NOT EXISTS "WarehouseReceiptTote_toteNo_catalogued_idx" ON "WarehouseReceiptTote"("toteNo", "catalogued")`,

  // The tote/vendor/receipt a cataloguer was last on, per SALE. Was three columns on User — one
  // slot per person shared by every sale, tab and iPad, so whichever saved last overwrote the rest.
  `CREATE TABLE IF NOT EXISTS "CatalogueLastBatch" (
    "id"        TEXT NOT NULL,
    "userId"    TEXT NOT NULL,
    "auctionId" TEXT NOT NULL,
    "tote"      TEXT,
    "vendor"    TEXT,
    "receipt"   TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CatalogueLastBatch_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "CatalogueLastBatch_userId_auctionId_key" ON "CatalogueLastBatch"("userId", "auctionId")`,
  `CREATE INDEX IF NOT EXISTS "CatalogueLastBatch_userId_idx" ON "CatalogueLastBatch"("userId")`,

  // Vendor (consignor) addresses from BC, for BC Reports → Vendor Locations.
  `CREATE TABLE IF NOT EXISTS "BcVendor" (
    "id"          TEXT NOT NULL,
    "vendorNo"    TEXT NOT NULL,
    "name"        TEXT,
    "address"     TEXT,
    "address2"    TEXT,
    "city"        TEXT,
    "county"      TEXT,
    "postCode"    TEXT,
    "countryCode" TEXT,
    "source"      TEXT,
    "syncedAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BcVendor_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "BcVendor_vendorNo_key" ON "BcVendor"("vendorNo")`,
  `CREATE INDEX IF NOT EXISTS "BcVendor_countryCode_idx" ON "BcVendor"("countryCode")`,
  `CREATE INDEX IF NOT EXISTS "BcVendor_postCode_idx" ON "BcVendor"("postCode")`,

  // Which database a website job is running for: "abc", "bc" or "both".
  `ALTER TABLE "ArchiveJob" ADD COLUMN IF NOT EXISTS "scope" TEXT`,

  // A country the HUB worked out for a vendor BC has none for — AI or set by hand on the report.
  `ALTER TABLE "BcVendor" ADD COLUMN IF NOT EXISTS "resolvedCountry" TEXT`,
  `ALTER TABLE "BcVendor" ADD COLUMN IF NOT EXISTS "resolvedBy"      TEXT`,
  `ALTER TABLE "BcVendor" ADD COLUMN IF NOT EXISTS "resolvedNote"    TEXT`,
  `ALTER TABLE "BcVendor" ADD COLUMN IF NOT EXISTS "resolvedAt"      TIMESTAMP(3)`,
  `CREATE TABLE IF NOT EXISTS "ArchiveJob" (
    "id"        TEXT NOT NULL,
    "cursor"    INTEGER NOT NULL DEFAULT 0,
    "total"     INTEGER NOT NULL DEFAULT 0,
    "sales"     INTEGER NOT NULL DEFAULT 0,
    "matched"   INTEGER NOT NULL DEFAULT 0,
    "added"     INTEGER NOT NULL DEFAULT 0,
    "done"      BOOLEAN NOT NULL DEFAULT false,
    "error"     TEXT,
    "note"      TEXT,
    "startedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ArchiveJob_pkey" PRIMARY KEY ("id")
  )`,

  // 🚦 Status Centre (/admin/status) + the admin bell — current state per service, every check
  // result (uptime history, pruned after 30 days), and the bell's notifications. See lib/status/.
  `CREATE TABLE IF NOT EXISTS "StatusService" (
    "service"       TEXT NOT NULL,
    "state"         TEXT NOT NULL,
    "summary"       TEXT NOT NULL,
    "detail"        JSONB,
    "latencyMs"     INTEGER,
    "since"         TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastCheckedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastOkAt"      TIMESTAMP(3),
    "badSince"      TIMESTAMP(3),
    "failStreak"    INTEGER NOT NULL DEFAULT 0,
    "notifiedState" TEXT,
    CONSTRAINT "StatusService_pkey" PRIMARY KEY ("service")
  )`,
  `CREATE TABLE IF NOT EXISTS "StatusCheck" (
    "id"        TEXT NOT NULL,
    "service"   TEXT NOT NULL,
    "state"     TEXT NOT NULL,
    "summary"   TEXT NOT NULL,
    "latencyMs" INTEGER,
    "checkedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "StatusCheck_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE INDEX IF NOT EXISTS "StatusCheck_service_checkedAt_idx" ON "StatusCheck"("service", "checkedAt")`,
  `CREATE INDEX IF NOT EXISTS "StatusCheck_checkedAt_idx" ON "StatusCheck"("checkedAt")`,
  `CREATE TABLE IF NOT EXISTS "Notification" (
    "id"        TEXT NOT NULL,
    "kind"      TEXT NOT NULL,
    "level"     TEXT NOT NULL,
    "title"     TEXT NOT NULL,
    "body"      TEXT,
    "href"      TEXT,
    "audience"  TEXT NOT NULL DEFAULT 'ADMIN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE INDEX IF NOT EXISTS "Notification_createdAt_idx" ON "Notification"("createdAt")`,
  `CREATE TABLE IF NOT EXISTS "NotificationSeen" (
    "userId" TEXT NOT NULL,
    "seenAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "NotificationSeen_pkey" PRIMARY KEY ("userId")
  )`,

  // 📝 Feedback surveys (Admin → Feedback) — written-answer questions sent to chosen roles/people as a
  // popup; one response row per person per survey (LATER = put off, SUBMITTED = done). See lib/feedback.ts.
  `CREATE TABLE IF NOT EXISTS "FeedbackSurvey" (
    "id"              TEXT NOT NULL,
    "title"           TEXT NOT NULL,
    "intro"           TEXT,
    "questions"       JSONB NOT NULL DEFAULT '[]',
    "status"          TEXT NOT NULL DEFAULT 'DRAFT',
    "audienceRoles"   TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "audienceUserIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "createdById"     TEXT,
    "createdByName"   TEXT,
    "openedAt"        TIMESTAMP(3),
    "closedAt"        TIMESTAMP(3),
    "createdAt"       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FeedbackSurvey_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE INDEX IF NOT EXISTS "FeedbackSurvey_status_idx" ON "FeedbackSurvey"("status")`,
  `CREATE TABLE IF NOT EXISTS "FeedbackResponse" (
    "id"          TEXT NOT NULL,
    "surveyId"    TEXT NOT NULL,
    "userId"      TEXT NOT NULL,
    "userName"    TEXT,
    "status"      TEXT NOT NULL,
    "answers"     JSONB NOT NULL DEFAULT '[]',
    "submittedAt" TIMESTAMP(3),
    "createdAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FeedbackResponse_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "FeedbackResponse_surveyId_fkey" FOREIGN KEY ("surveyId") REFERENCES "FeedbackSurvey"("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "FeedbackResponse_surveyId_userId_key" ON "FeedbackResponse"("surveyId", "userId")`,
  `CREATE INDEX IF NOT EXISTS "FeedbackResponse_userId_idx" ON "FeedbackResponse"("userId")`,

  // 🔎 Website Search spelling help — every word in our lot descriptions with how often it appears, and a
  // trigram index (pg_trgm) so a typo finds the real word. Built by lib/search-words.ts. ⚠ Prisma can't express
  // the gin_trgm_ops index, so it lives only here.
  `CREATE EXTENSION IF NOT EXISTS pg_trgm`,
  `CREATE TABLE IF NOT EXISTS "SearchWord" (
    "word" TEXT NOT NULL,
    "n"    INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "SearchWord_pkey" PRIMARY KEY ("word")
  )`,
  `CREATE INDEX IF NOT EXISTS "SearchWord_word_trgm_idx" ON "SearchWord" USING gin ("word" gin_trgm_ops)`,
  `CREATE TABLE IF NOT EXISTS "SearchWordState" (
    "id"            TEXT NOT NULL,
    "builtAt"       TIMESTAMP(3),
    "words"         INTEGER NOT NULL DEFAULT 0,
    "buildingSince" TIMESTAMP(3),
    "error"         TEXT,
    CONSTRAINT "SearchWordState_pkey" PRIMARY KEY ("id")
  )`,
  // 🔎 Spelling list v2 (2026-09-10): the accented spellings seen for each word (marklin → märklin),
  // a version so a changed list rebuilds itself, and an UNLOGGED scratch table the build fills in
  // 5,000-row batches — one query over 1.2 million descriptions held the database for minutes.
  `ALTER TABLE "SearchWord" ADD COLUMN IF NOT EXISTS "forms" TEXT[]`,
  `ALTER TABLE "SearchWordState" ADD COLUMN IF NOT EXISTS "version" INTEGER NOT NULL DEFAULT 1`,
  `CREATE UNLOGGED TABLE IF NOT EXISTS "SearchWordBuild" (
    "raw" TEXT NOT NULL,
    "n"   INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "SearchWordBuild_pkey" PRIMARY KEY ("raw")
  )`,
  // 🚦 Status Centre: a check can be switched off (2026-09-22) — who and when; NULL = on. ⚠ Nullable
  // with NO default on purpose: Prisma writes a literal default into every INSERT, so a "DEFAULT TRUE"
  // column mirrored as @default(true) would have failed every result write until this ran.
  `ALTER TABLE "StatusService" ADD COLUMN IF NOT EXISTS "disabledAt" TIMESTAMP(3)`,
  `ALTER TABLE "StatusService" ADD COLUMN IF NOT EXISTS "disabledBy" TEXT`,
  // 🖼 Databases → Sales (2026-09-22): each sale's BC code and cover picture — the website's
  // "hero" — its address on the site's S3 and our own copy in R2 once the heroes job has run.
  `ALTER TABLE "ArchiveSale" ADD COLUMN IF NOT EXISTS "code" TEXT`,
  `ALTER TABLE "ArchiveSale" ADD COLUMN IF NOT EXISTS "heroUrl" TEXT`,
  `ALTER TABLE "ArchiveSale" ADD COLUMN IF NOT EXISTS "heroKey" TEXT`,
  `ALTER TABLE "ArchiveSale" ADD COLUMN IF NOT EXISTS "heroAt" TIMESTAMP(3)`,

  // Databases → News (2026-09-23): every News & Stories article on vectis.co.uk — text and cover
  // picture — collected on an office machine (scripts/collect-news.mjs) and loaded on the page; the
  // test website's news pages read it.
  `CREATE TABLE IF NOT EXISTS "SiteNewsArticle" (
    "id"          INTEGER NOT NULL,
    "alias"       TEXT NOT NULL,
    "title"       TEXT NOT NULL,
    "sefLink"     TEXT,
    "categoryId"  INTEGER,
    "category"    TEXT,
    "tags"        TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "featured"    BOOLEAN NOT NULL DEFAULT false,
    "hits"        INTEGER NOT NULL DEFAULT 0,
    "introText"   TEXT,
    "fullText"    TEXT,
    "publishedAt" TIMESTAMP(3),
    "modifiedAt"  TIMESTAMP(3),
    "imagePath"   TEXT,
    "imageAlt"    TEXT,
    "imageKey"    TEXT,
    "imageAt"     TIMESTAMP(3),
    "pulledAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SiteNewsArticle_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE INDEX IF NOT EXISTS "SiteNewsArticle_publishedAt_idx" ON "SiteNewsArticle"("publishedAt")`,
  `CREATE INDEX IF NOT EXISTS "SiteNewsArticle_categoryId_idx" ON "SiteNewsArticle"("categoryId")`,
  `CREATE INDEX IF NOT EXISTS "SiteNewsArticle_alias_idx" ON "SiteNewsArticle"("alias")`,
  // The article's own page — the real text (the feed's is flattened) and the pictures inside it.
  `ALTER TABLE "SiteNewsArticle" ADD COLUMN IF NOT EXISTS "bodyHtml" TEXT`,
  `ALTER TABLE "SiteNewsArticle" ADD COLUMN IF NOT EXISTS "bodyImages" JSONB`,
  `ALTER TABLE "SiteNewsArticle" ADD COLUMN IF NOT EXISTS "bodyImageKeys" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[]`,

  // Databases → News (2026-09-23): the website's department pages, collected alongside the news.
  `CREATE TABLE IF NOT EXISTS "SiteDepartment" (
    "slug"          TEXT NOT NULL,
    "name"          TEXT NOT NULL,
    "order"         INTEGER NOT NULL DEFAULT 0,
    "siteLink"      TEXT,
    "pageTitle"     TEXT,
    "heading"       TEXT,
    "heroPath"      TEXT,
    "heroKey"       TEXT,
    "tilePath"      TEXT,
    "tileKey"       TEXT,
    "copyHtml"      TEXT,
    "highlights"    JSONB,
    "highlightKeys" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "newsAliases"   TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "newsCategory"  TEXT,
    "saleKeywords"  TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "siteSaleIds"   INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[],
    "pulledAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SiteDepartment_pkey" PRIMARY KEY ("slug")
  )`,
  // The department page's side box (video, text, prices-achieved picture) and the pictures inside its copy.
  `ALTER TABLE "SiteDepartment" ADD COLUMN IF NOT EXISTS "sideHtml" TEXT`,
  `ALTER TABLE "SiteDepartment" ADD COLUMN IF NOT EXISTS "extraImages" JSONB`,
  `ALTER TABLE "SiteDepartment" ADD COLUMN IF NOT EXISTS "extraImageKeys" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[]`,

  // The department pages look a highlighted lot up by the WEBSITE'S lot id to link to our own results
  // page — without these, every department page scanned ArchiveLot (956k rows) and BcLotWeb (2026-09-24).
  `CREATE INDEX IF NOT EXISTS "ArchiveLot_siteLotId_idx" ON "ArchiveLot"("siteLotId")`,
  `CREATE INDEX IF NOT EXISTS "BcLotWeb_siteLotId_idx" ON "BcLotWeb"("siteLotId")`,

  // Test website's banner: which part of a slide's picture stays when it is cropped (2026-09-24).
  `ALTER TABLE "HeroSlide" ADD COLUMN IF NOT EXISTS "imageFocus" TEXT`,
  // The test website's stats band counts the sold lots; without this the count read all 956k
  // ArchiveLot rows. Partial — only the sold rows — so it is small. Prisma's schema can't express
  // a partial index; this line and its migration file are its only definition (2026-09-24).
  `CREATE INDEX IF NOT EXISTS "ArchiveLot_sold_idx" ON "ArchiveLot" ("hammerPrice") WHERE "hammerPrice" > 0 OR "siteHammerPrice" > 0`,
  // Test website's banner editor: each slide's look (colours, placement, shade, extras) as JSON (2026-09-24).
  `ALTER TABLE "HeroSlide" ADD COLUMN IF NOT EXISTS "style" JSONB`,

  // Test website's page editor (Website → Pages, 2026-09-24): each page's blocks, and every publish kept.
  `CREATE TABLE IF NOT EXISTS "SitePage" (
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "draft" JSONB,
    "published" JSONB,
    "seoTitle" TEXT,
    "seoDescription" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedBy" TEXT,
    "publishedAt" TIMESTAMP(3),
    "publishedBy" TEXT,
    CONSTRAINT "SitePage_pkey" PRIMARY KEY ("slug")
  )`,
  `CREATE TABLE IF NOT EXISTS "SitePageVersion" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "seoTitle" TEXT,
    "seoDescription" TEXT,
    "publishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "publishedBy" TEXT,
    CONSTRAINT "SitePageVersion_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE INDEX IF NOT EXISTS "SitePageVersion_slug_publishedAt_idx" ON "SitePageVersion"("slug", "publishedAt")`,
  `DO $$ BEGIN
    ALTER TABLE "SitePageVersion" ADD CONSTRAINT "SitePageVersion_slug_fkey" FOREIGN KEY ("slug") REFERENCES "SitePage"("slug") ON DELETE CASCADE ON UPDATE CASCADE;
  EXCEPTION WHEN duplicate_object THEN NULL; END $$`,
  // Photo Prep → Image chat (2026-09-29): saved conversations, private to the person who made
  // them. Pictures are in R2 under image-chat/<id>/.
  `CREATE TABLE IF NOT EXISTS "ImageChat" (
    "id"        TEXT NOT NULL,
    "userId"    TEXT NOT NULL,
    "title"     TEXT NOT NULL,
    "turns"     JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ImageChat_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE INDEX IF NOT EXISTS "ImageChat_userId_updatedAt_idx" ON "ImageChat"("userId", "updatedAt")`,
  // Office PC model trial (2026-10-01): a machine in the office runs an open-weight model and
  // PULLS description jobs from the Hub (lib/local-ai.ts). Preview only — never written to a lot.
  `CREATE TABLE IF NOT EXISTS "LocalAiWorker" (
    "id"         TEXT NOT NULL,
    "name"       TEXT NOT NULL,
    "tokenHash"  TEXT NOT NULL,
    "createdAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdBy"  TEXT NOT NULL,
    "lastSeenAt" TIMESTAMP(3),
    "lastModel"  TEXT,
    "lastInfo"   TEXT,
    "disabledAt" TIMESTAMP(3),
    CONSTRAINT "LocalAiWorker_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "LocalAiWorker_tokenHash_key" ON "LocalAiWorker"("tokenHash")`,
  `CREATE TABLE IF NOT EXISTS "LocalAiJob" (
    "id"                TEXT NOT NULL,
    "batchId"           TEXT NOT NULL,
    "status"            TEXT NOT NULL DEFAULT 'QUEUED',
    "createdAt"         TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdBy"         TEXT NOT NULL,
    "auctionCode"       TEXT NOT NULL,
    "lotId"             TEXT NOT NULL,
    "lotLabel"          TEXT NOT NULL,
    "presetKey"         TEXT NOT NULL,
    "systemInstruction" TEXT NOT NULL,
    "userPrompt"        TEXT NOT NULL,
    "imageUrls"         TEXT[] DEFAULT ARRAY[]::TEXT[],
    "workerId"          TEXT,
    "leasedAt"          TIMESTAMP(3),
    "leaseExpiresAt"    TIMESTAMP(3),
    "finishedAt"        TIMESTAMP(3),
    "model"             TEXT,
    "description"       TEXT,
    "estimate"          TEXT,
    "flag"              TEXT,
    "rawResponse"       TEXT,
    "error"             TEXT,
    "promptTokens"      INTEGER,
    "outputTokens"      INTEGER,
    "ms"                INTEGER,
    "imageCount"        INTEGER,
    CONSTRAINT "LocalAiJob_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE INDEX IF NOT EXISTS "LocalAiJob_batchId_idx" ON "LocalAiJob"("batchId")`,
  `CREATE INDEX IF NOT EXISTS "LocalAiJob_status_createdAt_idx" ON "LocalAiJob"("status", "createdAt")`,
  `DO $$ BEGIN
    ALTER TABLE "LocalAiJob" ADD CONSTRAINT "LocalAiJob_workerId_fkey" FOREIGN KEY ("workerId") REFERENCES "LocalAiWorker"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  EXCEPTION WHEN duplicate_object THEN NULL; END $$`,
  // What the AI assumed about a lot + Double Check's look-again at each named object
  // (2026-10-01, the Sindy microphone that became "a silver baton"). Advisory; one row per lot.
  `CREATE TABLE IF NOT EXISTS "CatalogueLotAiCheck" (
    "id"        TEXT NOT NULL,
    "lotId"     TEXT NOT NULL,
    "assumed"   TEXT[] DEFAULT ARRAY[]::TEXT[],
    "objects"   JSONB,
    "model"     TEXT,
    "source"    TEXT,
    "checkedBy" TEXT,
    "checkedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CatalogueLotAiCheck_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "CatalogueLotAiCheck_lotId_key" ON "CatalogueLotAiCheck"("lotId")`,
  `DO $$ BEGIN
    ALTER TABLE "CatalogueLotAiCheck" ADD CONSTRAINT "CatalogueLotAiCheck_lotId_fkey" FOREIGN KEY ("lotId") REFERENCES "CatalogueLot"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  EXCEPTION WHEN duplicate_object THEN NULL; END $$`,
  // Goods In (2026-10-15) — the Hub's own check-in: customers' terms, receipts, totes/pallets,
  // locations, every move, and the number series. New tables only; nothing from BC.
  `CREATE TABLE IF NOT EXISTS "GoodsInCustomer" (
    "contactId"      TEXT NOT NULL,
    "vendorNo"       TEXT,
    "mobile"         TEXT,
    "town"           TEXT,
    "county"         TEXT,
    "country"        TEXT,
    "vatRegNo"       TEXT,
    "commission"     DOUBLE PRECISION,
    "lottingFee"     DOUBLE PRECISION,
    "photographyFee" DOUBLE PRECISION,
    "unsoldFee"      DOUBLE PRECISION,
    "createdAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GoodsInCustomer_pkey" PRIMARY KEY ("contactId")
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "GoodsInCustomer_vendorNo_key" ON "GoodsInCustomer"("vendorNo")`,
  // ⚠ undefined_column too (2026-10-23): "One customer database" below renames contactId to
  // customerId, so on every later run this column is gone (42703) — skip it then.
  `DO $$ BEGIN
    ALTER TABLE "GoodsInCustomer" ADD CONSTRAINT "GoodsInCustomer_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  EXCEPTION WHEN duplicate_object OR undefined_column THEN NULL; END $$`,
  `CREATE TABLE IF NOT EXISTS "GoodsInReceipt" (
    "id"             TEXT NOT NULL,
    "contactId"      TEXT NOT NULL,
    "vendorNo"       TEXT,
    "customer"       JSONB,
    "commission"     DOUBLE PRECISION,
    "lottingFee"     DOUBLE PRECISION,
    "photographyFee" DOUBLE PRECISION,
    "unsoldFee"      DOUBLE PRECISION,
    "reservePercent" INTEGER,
    "ownerConfirmed" BOOLEAN,
    "agentConfirmed" BOOLEAN,
    "notes"          TEXT,
    "status"         TEXT,
    "createdById"    TEXT,
    "createdByName"  TEXT,
    "createdAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "printedAt"      TIMESTAMP(3),
    "emailedAt"      TIMESTAMP(3),
    "emailedTo"      TEXT,
    CONSTRAINT "GoodsInReceipt_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE INDEX IF NOT EXISTS "GoodsInReceipt_contactId_idx" ON "GoodsInReceipt"("contactId")`,
  `CREATE INDEX IF NOT EXISTS "GoodsInReceipt_createdAt_idx" ON "GoodsInReceipt"("createdAt")`,
  `DO $$ BEGIN
    ALTER TABLE "GoodsInReceipt" ADD CONSTRAINT "GoodsInReceipt_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  EXCEPTION WHEN duplicate_object THEN NULL; END $$`,
  `CREATE TABLE IF NOT EXISTS "GoodsInContainer" (
    "id"             TEXT NOT NULL,
    "receiptId"      TEXT NOT NULL,
    "kind"           TEXT NOT NULL,
    "category"       TEXT,
    "description"    TEXT,
    "status"         TEXT,
    "locationCode"   TEXT,
    "locationKind"   TEXT,
    "movedAt"        TIMESTAMP(3),
    "labelPrintedAt" TIMESTAMP(3),
    "createdByName"  TEXT,
    "createdAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GoodsInContainer_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE INDEX IF NOT EXISTS "GoodsInContainer_receiptId_idx" ON "GoodsInContainer"("receiptId")`,
  `CREATE INDEX IF NOT EXISTS "GoodsInContainer_locationCode_idx" ON "GoodsInContainer"("locationCode")`,
  `CREATE INDEX IF NOT EXISTS "GoodsInContainer_status_idx" ON "GoodsInContainer"("status")`,
  `DO $$ BEGIN
    ALTER TABLE "GoodsInContainer" ADD CONSTRAINT "GoodsInContainer_receiptId_fkey" FOREIGN KEY ("receiptId") REFERENCES "GoodsInReceipt"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  EXCEPTION WHEN duplicate_object THEN NULL; END $$`,
  `CREATE TABLE IF NOT EXISTS "GoodsInLocation" (
    "code"      TEXT NOT NULL,
    "name"      TEXT,
    "kind"      TEXT,
    "active"    BOOLEAN,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GoodsInLocation_pkey" PRIMARY KEY ("code")
  )`,
  `CREATE TABLE IF NOT EXISTS "GoodsInMovement" (
    "id"           TEXT NOT NULL,
    "containerId"  TEXT,
    "lotId"        TEXT,
    "barcode"      TEXT,
    "locationCode" TEXT NOT NULL,
    "fromCode"     TEXT,
    "note"         TEXT,
    "movedById"    TEXT,
    "movedByName"  TEXT,
    "movedAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GoodsInMovement_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE INDEX IF NOT EXISTS "GoodsInMovement_containerId_movedAt_idx" ON "GoodsInMovement"("containerId", "movedAt")`,
  `CREATE INDEX IF NOT EXISTS "GoodsInMovement_lotId_movedAt_idx" ON "GoodsInMovement"("lotId", "movedAt")`,
  `CREATE INDEX IF NOT EXISTS "GoodsInMovement_barcode_idx" ON "GoodsInMovement"("barcode")`,
  `CREATE INDEX IF NOT EXISTS "GoodsInMovement_locationCode_idx" ON "GoodsInMovement"("locationCode")`,
  `DO $$ BEGIN
    ALTER TABLE "GoodsInMovement" ADD CONSTRAINT "GoodsInMovement_containerId_fkey" FOREIGN KEY ("containerId") REFERENCES "GoodsInContainer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  EXCEPTION WHEN duplicate_object THEN NULL; END $$`,
  `CREATE TABLE IF NOT EXISTS "GoodsInCounter" (
    "key"       TEXT NOT NULL,
    "prefix"    TEXT NOT NULL,
    "next"      INTEGER NOT NULL,
    "width"     INTEGER NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedBy" TEXT,
    CONSTRAINT "GoodsInCounter_pkey" PRIMARY KEY ("key")
  )`,
  `CREATE TABLE IF NOT EXISTS "GoodsInMailAuth" (
    "id"           TEXT NOT NULL,
    "mailbox"      TEXT,
    "accessToken"  TEXT NOT NULL,
    "refreshToken" TEXT NOT NULL,
    "expiresAt"    TIMESTAMP(3) NOT NULL,
    "connectedBy"  TEXT,
    "updatedAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GoodsInMailAuth_pkey" PRIMARY KEY ("id")
  )`,
  // Goods In customer agreement (2026-10-16) — a customer's usual reserve, when they signed the vendor
  // terms and any special arrangement, for the Fees & agreement tab. New table only.
  `CREATE TABLE IF NOT EXISTS "GoodsInAgreement" (
    "contactId"          TEXT NOT NULL,
    "reservePercent"     INTEGER,
    "termsSignedAt"      TIMESTAMP(3),
    "termsRecordedBy"    TEXT,
    "specialArrangement" TEXT,
    "updatedByName"      TEXT,
    "createdAt"          TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"          TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GoodsInAgreement_pkey" PRIMARY KEY ("contactId")
  )`,
  // ⚠ undefined_column too — the column is renamed to customerId further down (as GoodsInCustomer above).
  `DO $$ BEGIN
    ALTER TABLE "GoodsInAgreement" ADD CONSTRAINT "GoodsInAgreement_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  EXCEPTION WHEN duplicate_object OR undefined_column THEN NULL; END $$`,
  // Goods In scanner app (2026-10-16) — every scan the handheld scanner sent in, keyed by the scanner's
  // own id for it so an offline scan replayed twice is applied once. New table only, no foreign keys.
  `CREATE TABLE IF NOT EXISTS "GoodsInScanEvent" (
    "id"         TEXT NOT NULL,
    "userId"     TEXT NOT NULL,
    "userName"   TEXT,
    "deviceId"   TEXT,
    "action"     TEXT NOT NULL,
    "item"       TEXT,
    "location"   TEXT,
    "scannedAt"  TIMESTAMP(3) NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "outcome"    TEXT NOT NULL,
    "message"    TEXT,
    CONSTRAINT "GoodsInScanEvent_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE INDEX IF NOT EXISTS "GoodsInScanEvent_userId_receivedAt_idx" ON "GoodsInScanEvent"("userId", "receivedAt")`,
  `CREATE INDEX IF NOT EXISTS "GoodsInScanEvent_deviceId_receivedAt_idx" ON "GoodsInScanEvent"("deviceId", "receivedAt")`,
  // Goods In scanner sign-in cards (2026-10-16) — a QR card a worker scans to sign in to the handheld
  // scanner only. Just a hash of the card's code is kept. New table only, no foreign keys.
  `CREATE TABLE IF NOT EXISTS "GoodsInScannerPass" (
    "id"            TEXT NOT NULL,
    "userId"        TEXT NOT NULL,
    "userName"      TEXT,
    "tokenHash"     TEXT NOT NULL,
    "label"         TEXT,
    "createdAt"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById"   TEXT,
    "createdByName" TEXT,
    "lastUsedAt"    TIMESTAMP(3),
    "revokedAt"     TIMESTAMP(3),
    "revokedByName" TEXT,
    CONSTRAINT "GoodsInScannerPass_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "GoodsInScannerPass_tokenHash_key" ON "GoodsInScannerPass"("tokenHash")`,
  `CREATE INDEX IF NOT EXISTS "GoodsInScannerPass_userId_idx" ON "GoodsInScannerPass"("userId")`,
  // Goods In → Reports (2026-10-20): the per-person report reads moves and handheld scans by date range.
  // Indexes only; the report works (more slowly) before they exist.
  `CREATE INDEX IF NOT EXISTS "GoodsInMovement_movedAt_idx" ON "GoodsInMovement"("movedAt")`,
  `CREATE INDEX IF NOT EXISTS "GoodsInScanEvent_scannedAt_idx" ON "GoodsInScanEvent"("scannedAt")`,
  // Goods In handheld scanner (2026-10-21): failed scans the worker acknowledged on the pop-up, for
  // Reports. New table only, no foreign keys.
  `CREATE TABLE IF NOT EXISTS "GoodsInScanAck" (
    "id"             TEXT NOT NULL,
    "userId"         TEXT NOT NULL,
    "userName"       TEXT,
    "deviceId"       TEXT,
    "code"           TEXT,
    "problem"        TEXT NOT NULL,
    "reason"         TEXT,
    "scanId"         TEXT,
    "scannedAt"      TIMESTAMP(3),
    "shownAt"        TIMESTAMP(3) NOT NULL,
    "acknowledgedAt" TIMESTAMP(3) NOT NULL,
    "receivedAt"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GoodsInScanAck_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE INDEX IF NOT EXISTS "GoodsInScanAck_userId_acknowledgedAt_idx" ON "GoodsInScanAck"("userId", "acknowledgedAt")`,
  `CREATE INDEX IF NOT EXISTS "GoodsInScanAck_acknowledgedAt_idx" ON "GoodsInScanAck"("acknowledgedAt")`,
  // Retired personal tables (removed 2026-10-19). Empty on production; safe to delete this line
  // once Run Migrations has been pressed there.
  `DO $$ DECLARE t text; BEGIN
    FOR t IN SELECT table_name FROM information_schema.tables
             WHERE table_schema = 'public' AND table_name ~ '^(Jordan|Mcoc)[A-Z]' LOOP
      EXECUTE format('DROP TABLE IF EXISTS %I CASCADE', t);
    END LOOP;
  END $$`,
  // Admin → Home Page Cards — the whole home page layout as one JSON document (2026-10-19).
  `CREATE TABLE IF NOT EXISTS "HomePageLayout" (
    "id"        TEXT NOT NULL DEFAULT 'global',
    "data"      JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedBy" TEXT,
    CONSTRAINT "HomePageLayout_pkey" PRIMARY KEY ("id")
  )`,
  // Customers — the Hub's own customer database, filled nightly from BC (2026-10-20).
  `CREATE TABLE IF NOT EXISTS "Customer" (
    "id" TEXT NOT NULL,
    "contactNo" TEXT, "vendorNo" TEXT, "buyerNo" TEXT,
    "name" TEXT, "name2" TEXT, "email" TEXT, "email2" TEXT, "phone" TEXT, "mobile" TEXT, "mobile2" TEXT,
    "address" TEXT, "address2" TEXT, "address3" TEXT, "city" TEXT, "county" TEXT, "postCode" TEXT, "countryCode" TEXT,
    "vatRegNo" TEXT, "eoriNumber" TEXT, "currencyCode" TEXT, "blocked" TEXT, "websiteId" TEXT,
    "paddleNo" TEXT, "permanentPaddleNo" TEXT, "permanentBuyer" BOOLEAN, "trustedBuyer" BOOLEAN,
    "preferentialTelephoneBuyer" BOOLEAN, "privateTrade" TEXT, "buyerPremiumDiscPct" DOUBLE PRECISION,
    "doNotEmailResults" BOOLEAN, "doNotChargeStdDelivery" BOOLEAN,
    "bcContact" JSONB, "bcVendor" JSONB, "bcBuyer" JSONB, "bcWeb" JSONB,
    "bcCreatedAt" TIMESTAMP(3), "bcModifiedAt" TIMESTAMP(3),
    "source" TEXT NOT NULL DEFAULT 'bc', "syncedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Customer_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Customer_contactNo_key" ON "Customer"("contactNo")`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Customer_vendorNo_key" ON "Customer"("vendorNo")`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Customer_buyerNo_key" ON "Customer"("buyerNo")`,
  `CREATE INDEX IF NOT EXISTS "Customer_email_idx" ON "Customer"("email")`,
  `CREATE INDEX IF NOT EXISTS "Customer_postCode_idx" ON "Customer"("postCode")`,
  `CREATE INDEX IF NOT EXISTS "Customer_name_idx" ON "Customer"("name")`,
  `CREATE TABLE IF NOT EXISTS "CustomerShipTo" (
    "id" TEXT NOT NULL, "bcSystemId" TEXT NOT NULL, "buyerNo" TEXT NOT NULL, "customerId" TEXT,
    "code" TEXT, "name" TEXT, "name2" TEXT, "address" TEXT, "address2" TEXT, "city" TEXT, "county" TEXT,
    "postCode" TEXT, "countryCode" TEXT, "email" TEXT, "phone" TEXT, "bc" JSONB,
    "syncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CustomerShipTo_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "CustomerShipTo_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "CustomerShipTo_bcSystemId_key" ON "CustomerShipTo"("bcSystemId")`,
  `CREATE INDEX IF NOT EXISTS "CustomerShipTo_buyerNo_idx" ON "CustomerShipTo"("buyerNo")`,
  `CREATE INDEX IF NOT EXISTS "CustomerShipTo_customerId_idx" ON "CustomerShipTo"("customerId")`,
  // Customers — BC's contact and vendor cards, kept whole per person (2026-10-20).
  `CREATE TABLE IF NOT EXISTS "CustomerBcCard" (
    "customerId" TEXT NOT NULL, "contactCard" JSONB, "vendorCard" JSONB,
    "syncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CustomerBcCard_pkey" PRIMARY KEY ("customerId"),
    CONSTRAINT "CustomerBcCard_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  // Customers — where each stage of the BC copy has got to, so it can copy only changes and carry on (2026-10-21).
  `CREATE TABLE IF NOT EXISTS "CustomerSyncState" (
    "phase" TEXT NOT NULL, "since" TIMESTAMP(3), "passStartedAt" TIMESTAMP(3), "passMode" TEXT,
    "nextLink" TEXT, "total" INTEGER, "done" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CustomerSyncState_pkey" PRIMARY KEY ("phase")
  )`,
  // Two-factor login (2026-10-22) — its own table, never columns on "User" (login lockout rule).
  `CREATE TABLE IF NOT EXISTS "UserTwoFactor" (
    "userId" TEXT NOT NULL, "required" BOOLEAN NOT NULL DEFAULT false, "secret" TEXT, "enabledAt" TIMESTAMP(3),
    "backupCodes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[], "lastStep" INTEGER,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedByName" TEXT,
    CONSTRAINT "UserTwoFactor_pkey" PRIMARY KEY ("userId")
  )`,
  // Accounts → Paid, not collected (2026-10-22) — buyers who have paid but not collected, and what
  // was done about each. New tables only.
  `CREATE TABLE IF NOT EXISTS "UncollectedPaid" (
    "id"            TEXT NOT NULL,
    "source"        TEXT NOT NULL DEFAULT 'manual',
    "bcKey"         TEXT,
    "buyerNo"       TEXT,
    "customerId"    TEXT,
    "buyerName"     TEXT NOT NULL,
    "email"         TEXT,
    "phone"         TEXT,
    "saleCode"      TEXT,
    "invoiceNo"     TEXT,
    "lots"          INTEGER,
    "amountPaid"    DOUBLE PRECISION,
    "paidAt"        TIMESTAMP(3),
    "status"        TEXT NOT NULL DEFAULT 'waiting',
    "nextChaseAt"   TIMESTAMP(3),
    "storageFrom"   TIMESTAMP(3),
    "notes"         TEXT,
    "createdById"   TEXT,
    "createdByName" TEXT,
    "createdAt"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt"      TIMESTAMP(3),
    CONSTRAINT "UncollectedPaid_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "UncollectedPaid_bcKey_key" ON "UncollectedPaid"("bcKey")`,
  `CREATE INDEX IF NOT EXISTS "UncollectedPaid_status_idx" ON "UncollectedPaid"("status")`,
  `CREATE INDEX IF NOT EXISTS "UncollectedPaid_paidAt_idx" ON "UncollectedPaid"("paidAt")`,
  `CREATE INDEX IF NOT EXISTS "UncollectedPaid_buyerNo_idx" ON "UncollectedPaid"("buyerNo")`,
  `CREATE INDEX IF NOT EXISTS "UncollectedPaid_nextChaseAt_idx" ON "UncollectedPaid"("nextChaseAt")`,
  `CREATE TABLE IF NOT EXISTS "UncollectedPaidEvent" (
    "id"     TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "kind"   TEXT NOT NULL,
    "text"   TEXT,
    "byId"   TEXT,
    "byName" TEXT,
    "at"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "UncollectedPaidEvent_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE INDEX IF NOT EXISTS "UncollectedPaidEvent_caseId_at_idx" ON "UncollectedPaidEvent"("caseId", "at")`,
  `DO $$ BEGIN
    ALTER TABLE "UncollectedPaidEvent" ADD CONSTRAINT "UncollectedPaidEvent_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "UncollectedPaid"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  EXCEPTION WHEN duplicate_object THEN NULL; END $$`,
  // Accounts → Paid, not collected: each run of the BC check that fills it (2026-10-22). New table only.
  `CREATE TABLE IF NOT EXISTS "UncollectedSyncRun" (
    "id"         TEXT NOT NULL,
    "startedAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "trigger"    TEXT NOT NULL,
    "byName"     TEXT,
    "ok"         BOOLEAN,
    "lotsSeen"   INTEGER,
    "buyers"     INTEGER,
    "found"      INTEGER,
    "added"      INTEGER,
    "updated"    INTEGER,
    "closed"     INTEGER,
    "note"       TEXT,
    "error"      TEXT,
    CONSTRAINT "UncollectedSyncRun_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE INDEX IF NOT EXISTS "UncollectedSyncRun_startedAt_idx" ON "UncollectedSyncRun"("startedAt")`,
  // Accounts → Paid, not collected: storage charge settings, one row (2026-10-23). New table only.
  `CREATE TABLE IF NOT EXISTS "UncollectedSettings" (
    "id"            TEXT NOT NULL,
    "graceDays"     INTEGER,
    "ratePence"     INTEGER,
    "period"        TEXT,
    "vatPercent"    DOUBLE PRECISION,
    "updatedByName" TEXT,
    "updatedAt"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "UncollectedSettings_pkey" PRIMARY KEY ("id")
  )`,
  // Accounts → Paid, not collected: each case's collection dockets and their shipment requests from BC —
  // the shipment number, its status and who packed it (2026-10-23). New table only.
  `CREATE TABLE IF NOT EXISTS "UncollectedShipping" (
    "caseId"        TEXT NOT NULL,
    "collectionNos" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "shipmentNos"   TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "packedBy"      TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "shipments"     JSONB NOT NULL DEFAULT '[]'::jsonb,
    "checkedAt"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "UncollectedShipping_pkey" PRIMARY KEY ("caseId")
  )`,
  `CREATE INDEX IF NOT EXISTS "UncollectedShipping_checkedAt_idx" ON "UncollectedShipping"("checkedAt")`,
  `DO $$ BEGIN
    ALTER TABLE "UncollectedShipping" ADD CONSTRAINT "UncollectedShipping_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "UncollectedPaid"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  EXCEPTION WHEN duplicate_object THEN NULL; END $$`,
  // Customers → Notes & calls (2026-10-23), and the vendor-number indexes the customer list and page
  // read by — without them every row's receipt and lot counts were a full scan (7.9 s a page).
  `CREATE TABLE IF NOT EXISTS "CustomerNote" (
    "id" TEXT NOT NULL, "customerId" TEXT NOT NULL, "kind" TEXT NOT NULL DEFAULT 'note', "text" TEXT NOT NULL,
    "followUpAt" TIMESTAMP(3), "followUpDone" BOOLEAN NOT NULL DEFAULT false, "byId" TEXT, "byName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CustomerNote_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "CustomerNote_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "CustomerNote_customerId_createdAt_idx" ON "CustomerNote"("customerId", "createdAt")`,
  `CREATE INDEX IF NOT EXISTS "CustomerNote_followUpAt_idx" ON "CustomerNote"("followUpAt")`,
  `CREATE INDEX IF NOT EXISTS "Customer_contactNo_idx" ON "Customer"("contactNo")`,
  `CREATE INDEX IF NOT EXISTS "Customer_vendorNo_idx" ON "Customer"("vendorNo")`,
  `CREATE INDEX IF NOT EXISTS "Customer_buyerNo_idx" ON "Customer"("buyerNo")`,
  `CREATE INDEX IF NOT EXISTS "WarehouseItem_vendorNo_idx" ON "WarehouseItem"("vendorNo")`,
  `CREATE INDEX IF NOT EXISTS "WarehouseReceiptTote_vendorNo_idx" ON "WarehouseReceiptTote"("vendorNo")`,
  `CREATE INDEX IF NOT EXISTS "WarehouseTote_vendorNo_idx" ON "WarehouseTote"("vendorNo")`,
  `CREATE INDEX IF NOT EXISTS "CatalogueLot_vendor_idx" ON "CatalogueLot"("vendor")`,
  // One customer database (2026-10-23): Goods In and Submissions keyed to Customer, not the old Contact.
  // Re-keys GoodsInCustomer / GoodsInAgreement (0 rows on production) and adds customerId to receipts and submissions.
  `ALTER TABLE "GoodsInReceipt" ADD COLUMN IF NOT EXISTS "customerId" TEXT`,
  `ALTER TABLE "GoodsInReceipt" ALTER COLUMN "contactId" DROP NOT NULL`,
  `CREATE INDEX IF NOT EXISTS "GoodsInReceipt_customerId_idx" ON "GoodsInReceipt"("customerId")`,
  `DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GoodsInReceipt_customerId_fkey') THEN
    ALTER TABLE "GoodsInReceipt" ADD CONSTRAINT "GoodsInReceipt_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$`,
  `ALTER TABLE "GoodsInCustomer" DROP CONSTRAINT IF EXISTS "GoodsInCustomer_contactId_fkey"`,
  `DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'GoodsInCustomer' AND column_name = 'contactId') THEN
    ALTER TABLE "GoodsInCustomer" RENAME COLUMN "contactId" TO "customerId";
  END IF;
END $$`,
  `DELETE FROM "GoodsInCustomer" WHERE "customerId" NOT IN (SELECT "id" FROM "Customer")`,
  `DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GoodsInCustomer_customerId_fkey') THEN
    ALTER TABLE "GoodsInCustomer" ADD CONSTRAINT "GoodsInCustomer_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$`,
  `ALTER TABLE "GoodsInAgreement" DROP CONSTRAINT IF EXISTS "GoodsInAgreement_contactId_fkey"`,
  `DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'GoodsInAgreement' AND column_name = 'contactId') THEN
    ALTER TABLE "GoodsInAgreement" RENAME COLUMN "contactId" TO "customerId";
  END IF;
END $$`,
  `DELETE FROM "GoodsInAgreement" WHERE "customerId" NOT IN (SELECT "id" FROM "Customer")`,
  `DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GoodsInAgreement_customerId_fkey') THEN
    ALTER TABLE "GoodsInAgreement" ADD CONSTRAINT "GoodsInAgreement_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$`,
  `ALTER TABLE "Submission" ADD COLUMN IF NOT EXISTS "customerId" TEXT`,
  `ALTER TABLE "Submission" ALTER COLUMN "contactId" DROP NOT NULL`,
  `CREATE INDEX IF NOT EXISTS "Submission_customerId_idx" ON "Submission"("customerId")`,
  `DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Submission_customerId_fkey') THEN
    ALTER TABLE "Submission" ADD CONSTRAINT "Submission_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$`,
  // BC's receipts and totes copied INTO Goods In's own tables (2026-10-23, lib/goods-in/bc-mirror.ts):
  // source "bc" = copied from Business Central, read-only until WAREHOUSE_OWNER=hub.
  `ALTER TABLE "GoodsInReceipt" ADD COLUMN IF NOT EXISTS "source" TEXT`,
  `ALTER TABLE "GoodsInReceipt" ADD COLUMN IF NOT EXISTS "bcSyncedAt" TIMESTAMP(3)`,
  `ALTER TABLE "GoodsInReceipt" ADD COLUMN IF NOT EXISTS "bcData" JSONB`,
  `ALTER TABLE "GoodsInContainer" ADD COLUMN IF NOT EXISTS "source" TEXT`,
  `ALTER TABLE "GoodsInContainer" ADD COLUMN IF NOT EXISTS "bcSyncedAt" TIMESTAMP(3)`,
  `ALTER TABLE "GoodsInContainer" ADD COLUMN IF NOT EXISTS "bcData" JSONB`,
  `CREATE INDEX IF NOT EXISTS "GoodsInReceipt_source_idx" ON "GoodsInReceipt"("source")`,
  `CREATE INDEX IF NOT EXISTS "GoodsInContainer_source_idx" ON "GoodsInContainer"("source")`,
  // Accounts → Refunds (2026-10-26): refund requests (the Hub's public form, staff, the old log), their
  // lots and money, and their timeline. New tables only.
  `CREATE TABLE IF NOT EXISTS "Refund" (
    "id"              TEXT NOT NULL,
    "ref"             INTEGER NOT NULL,
    "source"          TEXT NOT NULL DEFAULT 'form',
    "importKey"       TEXT,
    "receivedAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "name"            TEXT NOT NULL,
    "email"           TEXT,
    "customerNo"      TEXT,
    "customerId"      TEXT,
    "party"           TEXT NOT NULL DEFAULT 'buyer',
    "saleCode"        TEXT,
    "auctionDate"     TIMESTAMP(3),
    "lotsText"        TEXT,
    "reason"          TEXT NOT NULL DEFAULT 'other',
    "details"         TEXT,
    "photoKeys"       TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "status"          TEXT NOT NULL DEFAULT 'new',
    "solution"        TEXT,
    "percentText"     TEXT,
    "hammerPence"     INTEGER,
    "commissionPence" INTEGER,
    "postagePence"    INTEGER,
    "totalPence"      INTEGER,
    "refCode"         TEXT,
    "dealtWithName"   TEXT,
    "dealtWithId"     TEXT,
    "processedAt"     TIMESTAMP(3),
    "accountsDoneAt"  TIMESTAMP(3),
    "accountsDoneBy"  TEXT,
    "notes"           TEXT,
    "importedRaw"     JSONB,
    "ipHash"          TEXT,
    "suspect"         BOOLEAN NOT NULL DEFAULT false,
    "closedAt"        TIMESTAMP(3),
    "createdAt"       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Refund_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Refund_ref_key" ON "Refund"("ref")`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Refund_importKey_key" ON "Refund"("importKey")`,
  `CREATE INDEX IF NOT EXISTS "Refund_status_idx" ON "Refund"("status")`,
  `CREATE INDEX IF NOT EXISTS "Refund_receivedAt_idx" ON "Refund"("receivedAt")`,
  `CREATE INDEX IF NOT EXISTS "Refund_customerNo_idx" ON "Refund"("customerNo")`,
  `CREATE INDEX IF NOT EXISTS "Refund_ipHash_receivedAt_idx" ON "Refund"("ipHash", "receivedAt")`,
  `CREATE TABLE IF NOT EXISTS "RefundLot" (
    "id"              TEXT NOT NULL,
    "refundId"        TEXT NOT NULL,
    "position"        INTEGER NOT NULL DEFAULT 0,
    "saleCode"        TEXT,
    "lotNo"           TEXT NOT NULL,
    "uniqueId"        TEXT,
    "description"     TEXT,
    "hammerPence"     INTEGER,
    "commissionPence" INTEGER,
    "basis"           TEXT NOT NULL DEFAULT 'percent',
    "percent"         DOUBLE PRECISION,
    "setAmountPence"  INTEGER,
    "fromBc"          BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "RefundLot_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE INDEX IF NOT EXISTS "RefundLot_refundId_idx" ON "RefundLot"("refundId")`,
  `DO $$ BEGIN
    ALTER TABLE "RefundLot" ADD CONSTRAINT "RefundLot_refundId_fkey" FOREIGN KEY ("refundId") REFERENCES "Refund"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  EXCEPTION WHEN duplicate_object THEN NULL; END $$`,
  `CREATE TABLE IF NOT EXISTS "RefundEvent" (
    "id"       TEXT NOT NULL,
    "refundId" TEXT NOT NULL,
    "kind"     TEXT NOT NULL,
    "text"     TEXT,
    "byId"     TEXT,
    "byName"   TEXT,
    "at"       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RefundEvent_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE INDEX IF NOT EXISTS "RefundEvent_refundId_at_idx" ON "RefundEvent"("refundId", "at")`,
  `DO $$ BEGIN
    ALTER TABLE "RefundEvent" ADD CONSTRAINT "RefundEvent_refundId_fkey" FOREIGN KEY ("refundId") REFERENCES "Refund"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  EXCEPTION WHEN duplicate_object THEN NULL; END $$`,
  // Refunds (2026-10-26): each lot's BC barcode and receipt number, pulled from BC with its hammer, and
  // which of its boxes BC filled (a box typed in by hand is never replaced by a BC lookup).
  `ALTER TABLE "RefundLot" ADD COLUMN IF NOT EXISTS "barcode" TEXT`,
  `ALTER TABLE "RefundLot" ADD COLUMN IF NOT EXISTS "receiptNo" TEXT`,
  `ALTER TABLE "RefundLot" ADD COLUMN IF NOT EXISTS "hammerFromBc" BOOLEAN NOT NULL DEFAULT false`,
  `ALTER TABLE "RefundLot" ADD COLUMN IF NOT EXISTS "descriptionFromBc" BOOLEAN NOT NULL DEFAULT false`,
  `ALTER TABLE "RefundLot" ADD COLUMN IF NOT EXISTS "refsRead" BOOLEAN NOT NULL DEFAULT false`,
  // Refunds (2026-10-28): the commission box holds what BC charged (buyer's premium + any web premium).
  `ALTER TABLE "RefundLot" ADD COLUMN IF NOT EXISTS "commissionFromBc" BOOLEAN NOT NULL DEFAULT false`,
  // Auction → Auctioneering Schedule (2026-10-28): staff list, one schedule per sale, pinned weekly defaults.
  `CREATE TABLE IF NOT EXISTS "AuctionScheduleStaff" (
    "id"         TEXT NOT NULL,
    "name"       TEXT NOT NULL,
    "auctioneer" BOOLEAN NOT NULL DEFAULT false,
    "vectis"     BOOLEAN NOT NULL DEFAULT false,
    "saleroom"   BOOLEAN NOT NULL DEFAULT false,
    "createdAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AuctionScheduleStaff_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE TABLE IF NOT EXISTS "AuctionSchedule" (
    "auctionId" TEXT NOT NULL,
    "data"      JSONB NOT NULL,
    "updatedBy" TEXT NOT NULL DEFAULT '',
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AuctionSchedule_pkey" PRIMARY KEY ("auctionId")
  )`,
  `CREATE TABLE IF NOT EXISTS "AuctionScheduleDefault" (
    "id"        TEXT NOT NULL,
    "data"      JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AuctionScheduleDefault_pkey" PRIMARY KEY ("id")
  )`,
  // Admin & Operations → Barcode Labels (2026-10-28): each PDF of Lot ID labels made, so the next run
  // for a sale carries on from the last number.
  `CREATE TABLE IF NOT EXISTS "BarcodeLabelRun" (
    "id"         TEXT NOT NULL PRIMARY KEY,
    "saleCode"   TEXT NOT NULL,
    "saleDate"   TEXT,
    "fromNo"     INTEGER NOT NULL,
    "toNo"       INTEGER NOT NULL,
    "count"      INTEGER NOT NULL,
    "startAt"    INTEGER NOT NULL DEFAULT 1,
    "madeById"   TEXT,
    "madeByName" TEXT NOT NULL,
    "madeAt"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS "BarcodeLabelRun_saleCode_madeAt_idx" ON "BarcodeLabelRun"("saleCode", "madeAt")`,
  `CREATE INDEX IF NOT EXISTS "BarcodeLabelRun_madeAt_idx" ON "BarcodeLabelRun"("madeAt")`,
  // Admin & Operations → Collection bookings (2026-11-23): trips out to collect a vendor's items, the
  // hotel stays on them, and everything that happened on each booking.
  `CREATE TABLE IF NOT EXISTS "CollectionBooking" (
    "id"            TEXT NOT NULL PRIMARY KEY,
    "ref"           SERIAL NOT NULL,
    "status"        TEXT NOT NULL DEFAULT 'NEW',
    "ownerId"       TEXT,
    "ownerName"     TEXT,
    "pickedUpAt"    TIMESTAMP(3),
    "vendorName"    TEXT NOT NULL DEFAULT '',
    "vendorNo"      TEXT NOT NULL DEFAULT '',
    "phone"         TEXT NOT NULL DEFAULT '',
    "email"         TEXT NOT NULL DEFAULT '',
    "address"       TEXT NOT NULL DEFAULT '',
    "postcode"      TEXT NOT NULL DEFAULT '',
    "lat"           DOUBLE PRECISION,
    "lng"           DOUBLE PRECISION,
    "area"          TEXT,
    "geoPostcode"   TEXT,
    "collectFrom"   TIMESTAMP(3),
    "collectTo"     TIMESTAMP(3),
    "timeWindow"    TEXT NOT NULL DEFAULT '',
    "description"   TEXT NOT NULL DEFAULT '',
    "size"          TEXT NOT NULL DEFAULT '',
    "requirements"  TEXT NOT NULL DEFAULT '',
    "photoKeys"     TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "drivers"       TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "vanId"         TEXT,
    "needsHotel"    BOOLEAN NOT NULL DEFAULT false,
    "createdById"   TEXT,
    "createdByName" TEXT NOT NULL DEFAULT '',
    "createdAt"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt"      TIMESTAMP(3)
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "CollectionBooking_ref_key" ON "CollectionBooking"("ref")`,
  `CREATE INDEX IF NOT EXISTS "CollectionBooking_status_idx" ON "CollectionBooking"("status")`,
  `CREATE INDEX IF NOT EXISTS "CollectionBooking_collectFrom_idx" ON "CollectionBooking"("collectFrom")`,
  `CREATE INDEX IF NOT EXISTS "CollectionBooking_ownerId_idx" ON "CollectionBooking"("ownerId")`,
  `CREATE TABLE IF NOT EXISTS "CollectionHotel" (
    "id"             TEXT NOT NULL PRIMARY KEY,
    "bookingId"      TEXT NOT NULL,
    "name"           TEXT NOT NULL DEFAULT '',
    "address"        TEXT NOT NULL DEFAULT '',
    "phone"          TEXT NOT NULL DEFAULT '',
    "checkIn"        TIMESTAMP(3),
    "checkOut"       TIMESTAMP(3),
    "rooms"          TEXT NOT NULL DEFAULT '',
    "guests"         TEXT NOT NULL DEFAULT '',
    "confirmationNo" TEXT NOT NULL DEFAULT '',
    "bookedVia"      TEXT NOT NULL DEFAULT '',
    "costPence"      INTEGER,
    "payment"        TEXT NOT NULL DEFAULT '',
    "notes"          TEXT NOT NULL DEFAULT '',
    "fileKeys"       TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "createdAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CollectionHotel_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "CollectionBooking"("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "CollectionHotel_bookingId_idx" ON "CollectionHotel"("bookingId")`,
  `CREATE TABLE IF NOT EXISTS "CollectionBookingEvent" (
    "id"        TEXT NOT NULL PRIMARY KEY,
    "bookingId" TEXT NOT NULL,
    "kind"      TEXT NOT NULL,
    "text"      TEXT NOT NULL DEFAULT '',
    "byId"      TEXT,
    "byName"    TEXT NOT NULL DEFAULT '',
    "at"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CollectionBookingEvent_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "CollectionBooking"("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "CollectionBookingEvent_bookingId_at_idx" ON "CollectionBookingEvent"("bookingId", "at")`,
  // Collection bookings (2026-11-24): which CRM submission a booking was made from.
  `ALTER TABLE "CollectionBooking" ADD COLUMN IF NOT EXISTS "submissionId" TEXT`,
  `CREATE INDEX IF NOT EXISTS "CollectionBooking_submissionId_idx" ON "CollectionBooking"("submissionId")`,
  // Accounts → Purchase orders (2026-12-14): purchase requests, their lines, the approvers list and the
  // history. PO numbers come from their own sequence when a request is first approved.
  `CREATE TABLE IF NOT EXISTS "PurchaseRequisition" (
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
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "PurchaseRequisition_ref_key" ON "PurchaseRequisition"("ref")`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "PurchaseRequisition_poNumber_key" ON "PurchaseRequisition"("poNumber")`,
  `CREATE INDEX IF NOT EXISTS "PurchaseRequisition_status_idx" ON "PurchaseRequisition"("status")`,
  `CREATE INDEX IF NOT EXISTS "PurchaseRequisition_requestedById_idx" ON "PurchaseRequisition"("requestedById")`,
  `CREATE SEQUENCE IF NOT EXISTS "PurchaseRequisition_po_seq" START 1`,
  `CREATE TABLE IF NOT EXISTS "PurchaseRequisitionLine" (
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
  )`,
  `CREATE INDEX IF NOT EXISTS "PurchaseRequisitionLine_requisitionId_idx" ON "PurchaseRequisitionLine"("requisitionId")`,
  `CREATE TABLE IF NOT EXISTS "PurchaseApprover" (
    "userId"      TEXT NOT NULL PRIMARY KEY,
    "name"        TEXT NOT NULL DEFAULT '',
    "limitPence"  INTEGER,
    "addedByName" TEXT NOT NULL DEFAULT '',
    "createdAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS "PurchaseRequisitionEvent" (
    "id"            TEXT NOT NULL PRIMARY KEY,
    "requisitionId" TEXT,
    "kind"          TEXT NOT NULL,
    "text"          TEXT NOT NULL DEFAULT '',
    "byId"          TEXT,
    "byName"        TEXT NOT NULL DEFAULT '',
    "at"            TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PurchaseRequisitionEvent_requisitionId_fkey" FOREIGN KEY ("requisitionId") REFERENCES "PurchaseRequisition"("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "PurchaseRequisitionEvent_requisitionId_at_idx" ON "PurchaseRequisitionEvent"("requisitionId", "at")`,
  `CREATE INDEX IF NOT EXISTS "PurchaseRequisitionEvent_kind_at_idx" ON "PurchaseRequisitionEvent"("kind", "at")`,
]

// Fingerprint of every statement above. Changes the moment a migration is added,
// removed or edited — which is exactly when the banner should come back.
export const MIGRATIONS_HASH = createHash("sha256").update(MIGRATIONS.join("\n")).digest("hex")
