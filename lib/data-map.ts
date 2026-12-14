// The data map — every table in the Hub's database, in plain English.
//
// Rendered as a section on Admin → Data & Compliance. Its job is to answer
// "what does the Hub actually hold, and where does a given thing live?"
// without anyone reading schema.prisma or clicking through Browse Any Table.
//
// ⚠ HAND-WRITTEN ON PURPOSE. The point is the plain-English sentence, which
// nothing can generate — a field list is not an explanation. The page checks
// this map against the real model list at render time and says so if a table
// is missing, so a new model shows up as a gap instead of vanishing quietly.
//
// ⚠ ADD A LINE HERE WHENEVER YOU ADD A PRISMA MODEL. Same standing rule as the
// STORES / PROCESSORS / MONITORING arrays on that page.
//
// `personal` marks whose personal data a table holds, because that is what the
// compliance page exists for:
//   customer — customers, vendors and bidders
//   staff    — Vectis staff (monitoring included)
//   public   — people with no Hub account at all (accident reports, inductions)
// No marker means no personal data: settings, lists, wording, cached figures.

export type PersonalKind = "customer" | "staff" | "public"

export type DataMapTable = {
  /** Prisma model name, exactly as in schema.prisma — the page matches on this. */
  model: string
  /** One sentence, plain English. What is in it, in the words the team uses. */
  what: string
  personal?: PersonalKind
  /** Set when a table is no longer written to, and say why. */
  dormant?: boolean
}

export type DataMapArea = {
  area: string
  blurb: string
  tables: DataMapTable[]
}

export const DATA_MAP: DataMapArea[] = [
  {
    area: "Staff, access and devices",
    blurb: "Who can sign in, what they are allowed to open, and the kit they use.",
    tables: [
      { model: "User", personal: "staff", what: "A staff account: name, email, username, hashed password, role, which apps they may open, their timer settings, and the last tote, vendor and receipt they typed." },
      { model: "BCToken", personal: "staff", what: "One person's Business Central sign-in token, so the BC tools can read BC as them. Tokens only — no password." },
      { model: "Department", what: "The departments, and which sale types each one is allowed to see." },
      { model: "UserTwoFactor", personal: "staff", what: "Two-factor login: whether a person must use it, their authenticator secret (encrypted), and when it was set up." },
      { model: "UserDepartment", personal: "staff", what: "Which staff belong to which department." },
      { model: "RoleDefault", what: "The apps, permissions and dashboard a new account gets for each role." },
      { model: "DashboardLayout", personal: "staff", what: "The widgets each person has chosen for their own home page." },
      { model: "TermsAcceptance", personal: "staff", what: "Who accepted the tablet terms, which version they signed, and their drawn signature." },
      { model: "TermsRevocation", personal: "staff", what: "A terms acceptance an admin has cancelled so the person signs again: what they had signed and when, who revoked it and why. Kept rather than deleted, so the old signature is still on record." },
      { model: "AccessDenialLog", personal: "staff", what: "Every time someone was refused an app: what their session claimed and what the database actually said. The diagnostic behind the cataloguer bounce." },
      { model: "Device", personal: "staff", what: "The tablets and scanners: serial number, type, MAC address and who has it." },
      { model: "Packer", personal: "staff", what: "The packing staff list — full time, agency or ex-staff — with the name aliases their labels come through under." },
      { model: "AppCard", what: "The Hub's app cards: order, label, description, and whether each is visible or pinned." },
      { model: "Customer", what: "The Hub's own customer database: one row per person (seller, buyer or both) with their contact details and buyer settings, copied every night from Business Central, plus everything BC sent about them. No bank details." },
      { model: "CustomerBcCard", what: "Business Central's contact card and vendor card for each customer, kept whole: ID and anti-money-laundering checks, approvals, date of birth, nationality, and the seller's commission terms. Bank details are removed before storing." },
      { model: "CustomerSyncState", what: "How far each stage of the nightly customer copy from Business Central has got, so it can copy only what changed and carry on after a stop. No personal data." },
      { model: "CustomerShipTo", what: "Delivery addresses a buyer has on file, copied from Business Central." },
      { model: "CustomerNote", personal: "customer", what: "Notes, calls, emails and visits staff record against a customer in the Hub, with who wrote each and any follow-up date. The Hub's own record — nothing here goes to Business Central." },
      { model: "HomePageLayout", what: "How the Hub home page is laid out for everyone: the sections and their order, names, icons and colours, and which section each app card sits in." },
      { model: "Announcement", what: "The site-wide banner message and how loudly it is shown." },
      { model: "AppReload", what: "A one-line token that tells open tabs to reload themselves after a release." },
      { model: "IdleTimerConfig", what: "The activity timer's settings: the amber and red thresholds, the reasons offered, and the wording." },
      { model: "MigrationState", what: "Which database migrations the Run Migrations button has already applied." },
    ],
  },
  {
    area: "Customers and submissions",
    blurb: "People who sell to us or buy from us, and the items they offer.",
    tables: [
      { model: "Contact", personal: "customer", what: "The old test customer record from before the Customers section (name, address, phone, email). Nothing new is written to it; old submissions and test receipts still point at it." },
      { model: "CustomerAccount", personal: "customer", what: "A website account for bidding: sign-in details, session token, and shipping and billing addresses." },
      { model: "Submission", personal: "customer", what: "An item offered to us: which customer it is from (the Customers record — an enquiry from someone BC hasn't got yet makes a Hub prospect there), how it came in, its status through the pipeline, follow-ups, and who is handling it." },
      { model: "SubmissionNote", personal: "customer", what: "Staff notes written against a submission." },
      { model: "Item", what: "The individual items in a submission, with their photos and any estimate the customer was given elsewhere." },
      { model: "Valuation", what: "A cataloguer's estimate and comments on a submission item." },
      { model: "ContactLog", personal: "customer", what: "A record of contacting the customer: method, notes, outcome, and whether it was a follow-up." },
      { model: "Logistics", personal: "customer", what: "How a submission's items reach us — collection address, name, phone and email, and whether they have arrived." },
    ],
  },
  {
    area: "Cataloguing",
    blurb: "Sales, lots, and everything the cataloguing tools write.",
    tables: [
      { model: "CatalogueAuction", what: "A sale: code, name, date, type, and the flags for where it has got to — catalogued, added to BC, photographed, published, complete." },
      { model: "CatalogueLot", personal: "customer", what: "The lot itself: title, description, key points, barcode, tote, receipt, vendor, estimates, condition, photos and status. The single most important table in the Hub." },
      { model: "CatalogueAuctionAccess", personal: "staff", what: "Extra people let into one sale, beyond what their department would give them." },
      { model: "CatalogueAuctionFavourite", personal: "staff", what: "The ⭐ sales each person is currently working on. Per person, not a status on the sale." },
      { model: "LotCategory", what: "The cataloguing categories, in the order they appear in the dropdowns." },
      { model: "LotSubcategory", what: "The subcategories under each category." },
      { model: "ConditionWording", what: "The box and packaging condition wording presets offered in the lot editors." },
      { model: "CataloguePhotoSession", what: "A Photo Only session: the barcode label photo, the item photos taken with it, and who took them." },
      { model: "CatalogueBulkUndo", personal: "staff", what: "One bulk change made on Manage Lots, kept in full so it can be undone." },
      { model: "CatalogueLotEvent", personal: "staff", what: "The Lot Change Log: every lot created, edited, photographed or deleted — old value, new value, which tool did it, and who." },
      { model: "CatalogueLastBatch", personal: "staff", what: "The tote, vendor and receipt each cataloguer was last using, kept per sale, so coming back to a sale picks up that sale's batch and never one from another sale." },
      { model: "EodCheckDismissal", what: "End of Day warnings someone has ticked as “ignore”, so the panels show live problems only." },
      { model: "CatalogueBcCorrection", what: "The ticks on the BC Corrections list. The list itself is worked out live from the BC tote data — these rows only remember what has been dealt with." },
      { model: "SavedAiFlag", what: "A snapshot of an AI-flagged lot exactly as it was when someone saved it off to look at later." },
      { model: "ManagerPortalHiddenCategory", what: "Categories hidden from the Manager Portal's tote-dates view, and who hid them." },
      { model: "WebDescription", what: "The sale description written for the website." },
      { model: "ConditionReport", personal: "customer", what: "A condition report a customer has emailed in, pulled from the mailbox and matched to a sale and lot: their name, email, phone and question." },
      { model: "CatalogueLotDraft", dormant: true, what: "Held the Lot Wizard's half-finished lots for the Resume banner. That feature was removed on 7 August 2026, so nothing writes here any more." },
      { model: "SearchWord", what: "Website Search's spelling list: every word in the lot descriptions, how often it appears and its accented spellings, so a misspelt search still finds the lot. Rebuilt from the descriptions weekly." },
      { model: "SearchWordState", what: "When that spelling list was last built, how many words it holds, and any error from the last build." },
      { model: "SearchWordBuild", what: "Scratch space the spelling-list build counts words into; empty between builds." },
    ],
  },
  {
    area: "AI and the overnight pipeline",
    blurb: "The instructions, the runs, and what each run produced.",
    tables: [
      { model: "AiPreset", what: "The AI instructions themselves — the one source every run resolves against. Editing an instruction means editing a row here." },
      { model: "AiPresetCategory", what: "How those instructions are grouped and ordered on the Instructions tab." },
      { model: "PipelineRun", what: "One Auto Pipeline run: the sale, the instruction, the model, and which stage it reached." },
      { model: "LocalAiWorker", personal: "staff", what: "The office PC that runs an open AI model for the comparison trial: its name, who made its token (the token itself is never stored, only a fingerprint), and when it last asked for work." },
      { model: "LocalAiJob", personal: "staff", what: "One lot sent to the office PC's model for comparison in Instructions Testing: the prompt it was given, which photos, what it wrote back, and who queued it. Preview only — never copied onto the lot." },
      { model: "CatalogueLotAiCheck", personal: "staff", what: "For a lot the AI described: which facts it says came from its own knowledge rather than the photos or key points, what Double Check saw when it looked again at each object the description names, and who ticked it as checked. Advisory — it never changes the description." },
      { model: "PipelineLot", what: "One lot's journey through a pipeline run — the generated description, the double-check findings, the key-point fixes, and whether it was applied to the catalogue." },
      { model: "PipelineQueueItem", personal: "staff", what: "A sale queued for the overnight run with its own settings, plus the progress the server-side runner reports back and who queued it." },
      { model: "UpgradeLot", what: "An overnight AI Upgrade's rewrite, held back for the morning review page. Nothing reaches the catalogue until someone accepts it." },
      { model: "AuctionRun", what: "A saved Auction AI run — the sale code, the instruction used and when." },
      { model: "AuctionLot", what: "One lot inside a saved run: what the AI produced, what it started from, and which key points it thought were missing or added." },
      { model: "DisabledModel", what: "AI models switched off so they stop appearing in the pickers." },
      { model: "ToolModel", what: "Which AI model each tool uses." },
      { model: "AiModelRate", what: "The per-million-token prices behind the run cost estimates. An unpriced model reads as “price not set”, never as free." },
      { model: "BcSourceFile", what: "The uploaded Business Central extension source code. Vendor code — no personal data." },
      { model: "BcSourceGuide", what: "The AI-written guide to each BC extension, and whether a person has edited it since." },
    ],
  },
  {
    area: "Staff activity and monitoring",
    blurb: "The most sensitive area in the Hub — see the monitoring note above.",
    tables: [
      { model: "CatalogueTimingLog", personal: "staff", what: "How long each lot took and how long its key points took, per person, per sale." },
      { model: "IdleLog", personal: "staff", what: "A break or gap in someone's work, how long it ran, the reason they gave and any notes." },
      { model: "IdleGateDecision", personal: "staff", what: "Every time the activity gate ran: how long the gap was, whether they were blocked, and what the device's own clock and timezone claimed against the real time." },
      { model: "CataloguerLotStart", personal: "staff", what: "When each person started the lot they are on, stamped by the server rather than the tablet." },
      { model: "ResearchLog", personal: "staff", what: "Time spent on the Research tab, per person." },
      { model: "ReportExcludedUser", personal: "staff", what: "People left out of the report maths, and who excluded them." },
      { model: "ReportExcludedDay", personal: "staff", what: "Single days left out of one person's report maths — an odd day that would otherwise distort the figures." },
    ],
  },
  {
    area: "Business Central (the synced copy)",
    blurb: "Our cache of what BC holds. BC is the source of truth; these tables are a read-only copy that a sync refreshes.",
    tables: [
      { model: "WarehouseItem", personal: "customer", what: "BC's items as last synced: barcode, unique ID, receipt, vendor number, name and email, tote, location, lot number, estimates, hammer price and who catalogued it." },
      { model: "WarehouseTote", personal: "customer", what: "BC's receipt totes as last synced — tote number to receipt to vendor. What every tote check compares against." },
      { model: "WarehouseReceiptTote", personal: "customer", what: "BC's receipt totes with every row kept — a tote number re-used on more than one receipt appears once for each, with the vendor number and name — so the Lot Wizard can ask which receipt is meant instead of guessing. Tote Check, End of Day and the other tote checks still read WarehouseTote." },
      { model: "BcVendor", personal: "customer", what: "BC's auction vendors with their names and addresses, for BC Reports → Vendor Locations — the only place the Hub holds a vendor's address. BC's own country is kept exactly as given (usually blank); a country the Hub worked out, by AI or by hand, sits in separate columns and is always shown as worked out." },
      { model: "WarehouseSyncLog", what: "Each sync run: what it pulled, how far it got, and any error." },
      { model: "BCCatalogueDay", what: "A day's BC cataloguing figures and when they were fetched." },
      { model: "BCCatalogueEntry", personal: "staff", what: "How many items each person catalogued in BC on a given day." },
      { model: "BCPackingDay", what: "A day's BC packing figures and when they were fetched." },
      { model: "BCPackingEntry", personal: "staff", what: "How many lots each packer handled on a given day, per document." },
    ],
  },
  {
    area: "Past sales (the ABC and BC Databases)",
    blurb: "Every lot Vectis has sold, kept for research and sold prices. Descriptions, estimates, hammer prices and photos only — no buyer or vendor details. The photos themselves live in Cloudflare R2.",
    tables: [
      { model: "ArchiveLot", what: "The ABC Database: every lot sold before Business Central, 1999 to 2023, imported from the old system's export — sale, lot number, description, estimates and hammer price, plus the website's LotID, link and photo where the website pull matched it. The pull only fills in blanks; it never adds or overwrites a lot." },
      { model: "ArchiveSale", what: "Each sale as the website lists it — its own sale number, the old system's AuctionID, title, date, lot count and whether it has finished — so the website pull knows which sales it can read." },
      { model: "ArchiveImport", personal: "staff", what: "One upload of the old system's spreadsheet into the ABC Database: the file, how far through it the import has got, the rows added, skipped and unreadable, and who started it." },
      { model: "ArchiveJob", personal: "staff", what: "The two long-running website jobs behind both databases — reading lots from vectis.co.uk and copying their photos into R2 — with how far each has got, any error and who started it, so a stopped job carries on from where it was." },
      { model: "BcLotWeb", what: "The BC Database's website half: the full description, link and photo for each Business Central lot, keyed on BC's unique ID — BC itself only holds a 250-character short description. Collected on an office machine and loaded in, because the website won't answer the Hub's server; the lot's figures stay on WarehouseItem." },
    ],
  },
  {
    area: "Internal warehouse",
    blurb: "Vectis's own warehouse records — separate from the BC copy above.",
    tables: [
      { model: "WarehouseReceipt", personal: "customer", what: "A receipt booked in here: the customer it belongs to, its commission rate and status." },
      { model: "WarehouseContainer", what: "A box or tote of goods on a receipt, with its description and category." },
      { model: "WarehouseLocation", what: "The shelf and location codes goods can be put in." },
      { model: "WarehouseMovement", personal: "staff", what: "Every move of a container to a location, with who moved it and when." },
      { model: "GoodsInCustomer", personal: "customer", what: "The Goods In half of a Customers record (one row per customer): their Hub-given vendor number and the commission and fees their receipts carry." },
      { model: "GoodsInAgreement", personal: "customer", what: "A Goods In customer's standing agreement: their usual reserve, when they signed Vectis's vendor terms and who recorded it, and any special arrangement agreed with them." },
      { model: "GoodsInReceipt", personal: "customer", what: "A Goods In receipt — what a customer handed in and on what terms — with a copy of their name, address and contact details as they were on the day, who booked it in, and when it was printed or emailed. Receipts booked in Business Central are copied in nightly too (source \"bc\"), with what BC's copy held for them." },
      { model: "GoodsInContainer", personal: "staff", what: "A tote or pallet on a Goods In receipt: its category and description, where it is now, and who booked it in. Totes booked in Business Central are copied in nightly too (source \"bc\")." },
      { model: "GoodsInLocation", what: "The places Goods In can put things — storage locations, cataloguing benches and shelves." },
      { model: "GoodsInMovement", personal: "staff", what: "Every move of a tote, pallet or single lot to a location, with who moved it and when." },
      { model: "GoodsInCounter", what: "The next receipt, tote, pallet and vendor number Goods In will hand out, and who last set it." },
      { model: "GoodsInMailAuth", personal: "staff", what: "The sign-in that lets Goods In email receipts from the Vectis mailbox: the mailbox, the access tokens and who connected it." },
      { model: "GoodsInScannerPass", personal: "staff", what: "Scanner sign-in cards: whose card it is, a one-way hash of its code (never the code itself), who made it and when, when it was last used, and whether it has been cancelled." },
      { model: "GoodsInScanAck", personal: "staff", what: "Failed scans a warehouse worker acknowledged on the handheld scanner's pop-up: who, which barcode, what went wrong, on which scanner, when it was scanned and when they acknowledged it." },
      { model: "GoodsInScanEvent", personal: "staff", what: "Every scan the warehouse handheld scanner app sent in: who scanned what at which location, on which scanner, when it was scanned and when the Hub got it, and what happened." },
    ],
  },
  {
    area: "Packing and dispatch",
    blurb: "Getting sold lots to the buyer.",
    tables: [
      { model: "Parcel", personal: "customer", what: "A parcel for Royal Mail: recipient name, address, email and phone, weight, service, special instructions, tracking number and the label PDF." },
      { model: "ParcelLot", what: "Which lots are in which parcel." },
    ],
  },
  {
    area: "Live auction and bidding",
    blurb: "The sale as it runs.",
    tables: [
      { model: "LiveAuction", what: "A sale's live state — running or not, and which lot is up." },
      { model: "BidderRegistration", personal: "customer", what: "A customer registered to bid on a sale, and that they accepted the terms." },
      { model: "CommissionBid", personal: "customer", what: "A maximum bid a customer left on a lot before the sale, with any notes." },
    ],
  },
  {
    area: "Marketing and website",
    blurb: "Copy, images, plans and the public site's front page.",
    tables: [
      { model: "MarketingDraft", what: "A piece of generated marketing copy, its type and status, and a snapshot of the lots it was written from." },
      { model: "MarketingHashtag", what: "The hashtag bank, by category." },
      { model: "SocialPost", what: "A social post: the copy, its image, hashtags, and when it is scheduled or was posted." },
      { model: "SocialImage", what: "The images uploaded for social posts, with their labels and tags." },
      { model: "MarketingLayout", what: "A saved arrangement of the Marketing Reports sections." },
      { model: "MarketingFavourite", what: "The report sections someone has pinned." },
      { model: "MarketingPlan", what: "A saved business plan — its summary, audience and competitors, plus a FROZEN copy of the analytics figures as they were when the plan was made." },
      { model: "MarketingPlanObjective", what: "A target on a plan: the measure, where it started, where it should get to and by when." },
      { model: "MarketingPlanAction", what: "A job on a plan's to-do list: channel, owner, effort, impact and status." },
      { model: "HeroSlide", what: "The website's hero carousel slides — title, subtitle, button, image, each slide's look (colours, placement, shade) and whether it is live." },
      { model: "SiteDepartment", what: "The website's 28 department pages — menu name, banner and tile pictures, the \"sell with us\" copy, the hand-picked highlighted lots, and the words used to find each department's past sales and news — collected from vectis.co.uk for the test website. Public content; nothing personal." },
      { model: "SiteNewsArticle", what: "Every News & Stories article on vectis.co.uk — title, full text, category, tags, date and cover picture — collected on an office machine for the test website's news pages. The site's own public content; nothing personal." },
      { model: "SitePage", what: "The test website's pages as built in the page editor (Website → Pages) — each page's blocks, its draft and published versions, its search-engine title and description, and who last saved and published it." },
      { model: "SitePageVersion", what: "Every publish of a test-website page, kept so a page can be put back to how it was — the page's blocks and who published them, when." },
    ],
  },
  {
    area: "IT helpdesk and knowledge",
    blurb: "Tickets, the mailbox jobs behind them, and the IT knowledge base.",
    tables: [
      { model: "Ticket", personal: "staff", what: "A helpdesk ticket: what is wrong, its priority and status, who raised it, who it is assigned to and how it was resolved." },
      { model: "TicketComment", personal: "staff", what: "A comment on a ticket, with its author." },
      { model: "TicketCategory", what: "The ticket categories and their order." },
      { model: "KnowledgeArticle", personal: "staff", what: "An IT knowledge-base article, its tags and who wrote or last edited it." },
      { model: "ITJob", personal: "staff", what: "A job pulled from the IT mailbox: the sender's name and email, the message, its status and who is on it." },
      { model: "ITJobMessage", personal: "staff", what: "A reply on an IT job, inbound or outbound, with its author." },
      { model: "ITJobAttachment", what: "A file attached to an IT job or one of its messages, stored in R2." },
      { model: "ITMailboxAuth", what: "The sign-in token that lets the Hub read the IT mailbox. Token only — no password." },
      { model: "ConditionMailboxAuth", what: "The same, for the condition-report mailbox, plus which folder it watches." },
      { model: "EmailTemplate", what: "Reusable email wording, by category." },
      { model: "MacroFile", what: "The macro files staff download — the AutoHotkey scripts and their descriptions." },
    ],
  },
  {
    area: "Accounts",
    blurb: "Card and bank statement reconciliation. Admin only.",
    tables: [
      { model: "AccountingMonth", what: "A month of card and bank paperwork, and whether it is starred." },
      { model: "AccountingDocument", what: "One receipt or invoice: supplier, item, website, date, VAT code, gross, VAT and net, its image, and whether it has been reviewed." },
      { model: "AccountingSupplierRule", what: "A rule that sets a supplier's VAT code and column automatically when its name matches." },
      { model: "AccountingCardholder", personal: "staff", what: "The people whose cards are reconciled." },
      { model: "UncollectedPaid", personal: "customer", what: "A buyer who has paid for their lots but not collected them: their name, buyer number, email and phone, the sale, invoice, number of lots, amount paid and when, where the case stands, the next chase date and when storage charges start." },
      { model: "UncollectedSettings", what: "How storage is charged on paid-but-uncollected lots: the free days after payment, the rate per lot, per day or week, and VAT — and who last changed it." },
      { model: "UncollectedSyncRun", personal: "staff", what: "Each run of the nightly BC check that fills Paid, not collected: when it ran, who started it, how many lots and buyers it looked at, what it added, updated and closed, and any error." },
      { model: "UncollectedPaidEvent", personal: "customer", what: "Everything done about an uncollected case — calls, emails, letters, notes and changes of status, including what was said to or about the buyer — with which member of staff did it and when." },
      { model: "Refund", personal: "customer", what: "A refund request: the customer's name, email and C-number, buyer or vendor, the sale, lot numbers and auction date, why (damaged, missing parts, described incorrectly, lost…), what they wrote, their photos, and how staff dealt with it — status, who dealt with it, refund / return / payout, the amounts, postage, the accounts ref code, when it was paid and ticked complete for accounts. From the public refund form a hash of the sender's IP is kept for rate limiting (never the IP itself)." },
      { model: "RefundLot", what: "The lots on a refund request and what each refunds — sale, lot number, BC unique ID, description, hammer, commission, % or set amount." },
      { model: "RefundEvent", personal: "staff", what: "Everything done on a refund request — status changes, notes, amounts agreed, paid, complete for accounts — with which member of staff did it and when." },
      { model: "UncollectedShipping", personal: "staff", what: "Where an uncollected case stands for shipping, copied from BC by the nightly check: the collection docket numbers of its lots, the shipment request numbers on them with their status, date and tracking number, and who packed them (a member of staff's name)." },
      { model: "BankStatement", personal: "staff", what: "An uploaded statement: its label, whose card it is, and the page images." },
      { model: "BankTransaction", what: "A single line on a statement — dates, description, reference, amount and any fee — and which documents it was matched to." },
      { model: "PurchaseRequisition", personal: "staff", what: "A purchase request: what it's for and why, the department, nominal code, when it's needed and where it goes, the supplier's name, contact, email, phone and address, the quote, the totals, its quotes and invoices, who asked for it, who approved, rejected or sent it back and what they said, the PO number, and when it was ordered and received and by whom." },
      { model: "PurchaseRequisitionLine", what: "A line on a purchase request: what it is, how many, the price of one, the VAT rate, and its net and VAT." },
      { model: "PurchaseApprover", personal: "staff", what: "Who may approve purchase requests and up to what amount, and who added them." },
      { model: "PurchaseRequisitionEvent", personal: "staff", what: "Everything done on a purchase request — made, changed (with the before and after), sent for approval, approved, rejected, sent back, ordered, received, cancelled, notes and files — and every change to the approvers list, with which member of staff did it and when." },
    ],
  },
  {
    area: "Facilities",
    blurb: "First aid, the building plan and inductions. ⚠ The first aid page is the only page outside the staff login, so some of this is readable by anyone on site.",
    tables: [
      { model: "FirstAider", personal: "staff", what: "The first aiders shown on the PUBLIC first aid page: name, job title, where they sit, phone number and photo." },
      { model: "FirstAidKit", what: "Where each first aid kit and defibrillator is, including its pin on the site plan." },
      { model: "FirstAidInfo", what: "The emergency steps, site address, assembly point and any extra notes on the public page." },
      { model: "AccidentReport", personal: "public", what: "The accident book. Sent from the public page by anyone on site: the injured person's name, address and occupation, what happened and the injury — so it routinely holds health information about a named person. An employer-only section is added inside the Hub. A salted hash of the sender's IP is kept to rate-limit the form; the address itself is never stored." },
      { model: "SitePlan", what: "The building drawing that other records pin onto. Images only." },
      { model: "Van", what: "One of the collection vans: registration, details, last known mileage, when its MOT, tax, service and insurance are due, and whether it is still in service." },
      { model: "VanRecord", personal: "staff", what: "One MOT, service, repair, tax or insurance entry on a van, with the cost, the garage, any attached invoice or certificate, and who recorded it." },
      { model: "VanTrip", personal: "staff", what: "A van sign-out: which staff member took it, when, what for, the mileage out and back, and when it came back." },
      { model: "CollectionBooking", personal: "customer", what: "A collection trip to a vendor (Collection bookings): the vendor's name, number, phone, email and address, where the postcode is on the map (latitude, longitude and council area, from postcodes.io — for the miles to nearby collections), the collection date(s) and time, what's being collected and roughly how much, special requirements, photos of the items, which drivers and van are going, whether it needs a hotel, where it stands, which member of staff picked it up, and the CRM submission it was booked from (when it came from one)." },
      { model: "CollectionHotel", personal: "staff", what: "A hotel stay on a collection trip: the hotel's name, address and phone, check-in and check-out, the rooms, which staff are staying, the booking confirmation number and file, how it was booked, the cost and how it was paid." },
      { model: "CollectionBookingEvent", personal: "staff", what: "Everything done on a collection booking — created, picked up, notes, each change with its before and after, status changes, photos and files — with which member of staff did it and when." },
      { model: "BarcodeLabelRun", personal: "staff", what: "One PDF of Lot ID barcode labels made on Barcode Labels: the sale and its date, the first and last running number, where on the first sheet it started, and who made it when." },
      { model: "AuctionScheduleStaff", personal: "staff", what: "The people on the Auctioneering Schedule's list: a name and whether they auction, clerk on the Saleroom and/or clerk on Vectis." },
      { model: "AuctionSchedule", personal: "staff", what: "One sale's auctioneering schedule: the start time and the names of who auctions, who clerks each hour on each platform, late cover and telephone bids." },
      { model: "AuctionScheduleDefault", personal: "staff", what: "The names pinned to the same slot every week, one set per weekday, used to fill in each new week." },
      { model: "InductionSlide", what: "The induction slides: text, image, video and layout." },
      { model: "InductionForm", what: "A form new starters read and sign, including which details it asks for." },
      { model: "InductionFormItem", what: "One point on an induction form, and whether it must be ticked." },
      { model: "InductionSignature", personal: "public", what: "A signed induction: typed name, company, job title, start date, the exact wording they agreed to, which points they ticked, their drawn signature and which staff member took it. ⚠ These people usually have no Hub account — new starters, agency staff and contractors." },
    ],
  },
  {
    area: "Training",
    blurb: "The in-app training decks and who has completed them.",
    tables: [
      { model: "TrainingModule", what: "A training module: its title, blurb, icon and which app it teaches." },
      { model: "TrainingSlide", what: "A slide in a module — text, image, video and where its “try it” button goes." },
      { model: "TrainingExercise", what: "A practice task in a module: the brief, the expected answer, the hint and the explanation." },
      { model: "TrainingProgress", personal: "staff", what: "How far each person has got: slides seen, tasks passed, attempts and when they finished." },
      { model: "TrainingSignature", personal: "staff", what: "The declaration signed at the end of a module, with the drawn signature and the score at the time." },
    ],
  },
  {
    area: "Documents and files",
    blurb: "File stores. The files themselves live in Cloudflare R2 — these tables hold the names, sizes and folder structure.",
    tables: [
      { model: "DocumentFolder", what: "A folder in the Admin document store, and its parent." },
      { model: "DocumentFile", personal: "staff", what: "A file in the document store: name, size, type, and who uploaded it." },
      { model: "InvoiceFile", personal: "staff", what: "A file in the invoice store: name, size, type, and who uploaded it." },
      { model: "ScreenRecording", personal: "staff", what: "A recording from IT Tools → Screen Recorder: its title, length, size and who recorded it. The video is in R2 and shows whatever was on that screen, which can include customer or staff details." },
      { model: "ScreenCapture", personal: "staff", what: "A screenshot from IT Tools → Screenshots: its title, size and who took it. The marked-up image is in R2 and, like a recording, shows whatever was on screen." },
      { model: "ImageChat", personal: "staff", what: "A saved conversation from Photo Prep → Image chat — what the person asked for and the pictures made (the pictures are in R2). Private to the person who made it." },
    ],
  },
  {
    area: "The app's own record of itself",
    blurb: "What the Hub keeps about the Hub.",
    tables: [
      { model: "PatchNote", what: "The “what's new” note shown to staff in a popup." },
      { model: "PatchNoteSeen", personal: "staff", what: "Who has seen which patch note." },
      { model: "DeployChange", what: "The commits captured at each release — the history behind Admin → Patches & Changes." },
      { model: "ChangeReport", what: "A saved AI progress report for a period, and how many changes it covered." },
      { model: "StatusService", what: "The Status Centre's current light for each outside service and part of the Hub: working, not working or couldn't tell, and since when." },
      { model: "StatusCheck", what: "The Status Centre's history — each check's result and how long it took. Kept for 30 days." },
      { model: "Notification", what: "An alert in the admin bell, such as a service going down or coming back." },
      { model: "NotificationSeen", personal: "staff", what: "When each admin last opened the bell, so it knows what is unread." },
      { model: "FeedbackSurvey", personal: "staff", what: "A Hub feedback survey: its questions, whether it is open, and which roles or named people it goes to." },
      { model: "FeedbackResponse", personal: "staff", what: "One person's answers to a feedback survey, stored with their name and the exact wording of each question they answered." },
      { model: "ClaudeMemory", dormant: true, what: "An older store for the Claude memory notes. The viewer at Admin → Claude Memory is a static page now, so nothing writes here — it only still appears in the backups." },
    ],
  },
]

/** Every model named in the map, for the completeness check on the page. */
export const MAPPED_MODELS: string[] = DATA_MAP.flatMap(a => a.tables.map(t => t.model))

export const DATA_MAP_COUNTS = {
  areas:  DATA_MAP.length,
  tables: MAPPED_MODELS.length,
  personal: MAPPED_MODELS.length - DATA_MAP.flatMap(a => a.tables).filter(t => !t.personal).length,
}
