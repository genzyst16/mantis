# MANTIS System Specification

> **MANTIS** — *Maintenance Audit, Notification, Tracking & Inspection System*  
> **Version:** `2.0.0` (from `package.json`)  
> **Document Generated:** December 29, 2026  
> **Repository Root:** `d:\GenzApps\mantis`

---

## 1. System Overview & Core Objectives

### Application Purpose
**MANTIS** is a full-stack, mobile-first Progressive Web App (PWA) for multi-property facility operations, maintenance auditing, preventive/corrective tracking, and field inspection verification. It unifies QR-based geofenced checkpoint inspections, room daily checklists, equipment & HVAC maintenance registries, utility meter monitoring, project management, and an Acumatica ERP–integrated job order portal in a single Next.js + Supabase platform.

### User Roles & Access Levels
Access is governed by two complementary layers:
1. **Portal Access Level (`profiles.access_level`)** — enforced in `src/lib/supabase/middleware.ts`:
   - `dashboard` (default): Access to mobile field worker routes (`/dashboard/*`). Blocked from `/admin/*`.
   - `admin`: Access to administrative routes (`/admin/*`). Redirected away from `/dashboard/*`.
   - Both/hybrid (any value other than strict `dashboard`/`admin`, e.g., `both`): Can switch between `/admin` and `/dashboard` via the header button.
2. **RBAC Roles & Super Admin (`profiles.role_id`, `profiles.is_super_admin`)**:
   - **Super Admin** (`is_super_admin = true`): Bypasses all permission checks in `src/lib/permissions.ts`.
   - **Admin / Administrator**: Typically granted all module `.view`, `.manage`, `.create`, `.edit`, and `.delete` permissions via `role_permissions`.
   - **Field Maintenance / Technicians**: Scan QR codes, submit geofenced inspections, complete daily room checklists, update assigned corrective action tasks with photo proof, and receive Web Push alerts.
   - **Property Managers**: Dedicated executive/oversight portal (`/property-manager` and `/property-manager/mobile`) aggregating property health, tasks, utilities, HVAC, and room status.
   - **Job Order Requestors (Internal or Acumatica ERP SSO Users)**: Submit and track facility job order requests via `/job-orders` (including iframe embedding inside Acumatica ERP).

### Primary Workflows
1. **QR Checkpoint Inspection Workflow**: Field personnel scan a checkpoint QR code (`/dashboard/scan`) → server validates active token & optional Haversine geofence + GPS accuracy → creates a 90-second `scan_sessions` record → inspector fills dynamic template form (`/dashboard/inspection/[sessionId]`) with photo proof → server checks final GPS distance, detects duplicate photo hashes, creates a locked `inspection_reports` row with `inspection_values` and `inspection_photos`, and marks the scan session `USED`.
2. **Corrective Actions & Task Lifecycle**: Findings generate `corrective_actions` tasks assigned to personnel or left `Unassigned` (property-scoped queue). Users can endorse, take, comment, update status, and complete tasks with multi-photo proof (3–6 photos stored in `task-photos`). All transitions are recorded in `task_history`.
3. **Daily Room Checklists**: Staff inspect guest/facility rooms daily against configurable `room_inspection_items` (`/dashboard/room-checklist` and `/admin/room-checklist`), mark rooms as `Used`/`Not Used`, flag `Needs Attention` / `Out of Order`, upload evidence to `room-checklists`, and clear prior findings with full history in `room_checklist_history`.
4. **Equipment, Repairs & HVAC Maintenance**: Track equipment assets (including `load_capacity` for Generator Sets and optional `room_id` linking), log repairs/PM records (`equipment_maintenance_logs`), and manage HVAC units (`hvac_units`) with scheduled cleaning intervals and technical service logs (`hvac_service_logs`).
5. **Utilities Monitoring**: Register electricity and water meters (`utility_outlets`, supporting 3-phase electricity multipliers), record periodic meter readings (`utility_readings`) with generated `consumption` and `actual_consumption` columns, optional occupancy rates, and meter photos (`utility-readings`).
6. **Projects & Milestones**: Manage capital/operational facility projects (`projects`), categorized by `project_categories`, with ordered `project_milestones`, budgets, actual costs, progress tracking, and timeline notes (`project_updates`).
7. **Job Order Portal & Acumatica ERP SSO**: Standalone or iframe-embedded portal (`/job-orders`) authenticated via Supabase credentials or Acumatica OIDC (Authorization Code + PKCE). Requests flow through statuses (`Submitted` → `Approved` → `Assigned` → `In Progress` → `On Hold` → `Completed` → `Closed` / `Rejected`) with history in `job_order_history`.
8. **Reporting, Custom Designer & Audit Logs**: Built-in reports for all modules under `/admin/reports/*`, a graphical insights view (`/admin/reports/insights`), a dynamic Custom Report Designer (`/admin/reports/custom`) supporting 10 data sources and saved presets, Excel/PDF export (`xlsx`, `jspdf`, `jspdf-autotable`), and trigger-backed `audit_logs`.
9. **Configurable Admin Navigation**: Admins customize sidebar groups and ordering (`/admin/settings/sidebar`), persisted in `app_settings` (`key = 'admin_sidebar_groups'`).
10. **Web Push Notifications**: Users subscribe via `PushSubscriptionButton` (`subscribeToPush` server action), storing browser push keys in `push_subscriptions`. Server actions dispatch notifications via `web-push` (VAPID); the compiled service worker (`worker/index.ts`) renders notifications and handles click-to-focus.

---

## 2. Architecture & Component Breakdown

### High-Level Architecture
- **Next.js 16 App Router Frontend & BFF (`src/`)**: Serves SSR/RSC pages, Client Components, Route Handlers (`/api/*`, `/auth/signout`), and Server Actions (`actions.ts`). Uses `@ducanh2912/next-pwa` (webpack build mode) to generate the PWA service worker.
- **Request Proxy (`src/proxy.ts`)**: Next.js 16 request proxy (replacing legacy `middleware.ts` convention) invoking `updateSession()` in `src/lib/supabase/middleware.ts` to refresh Supabase cookies, enforce authentication, check password expiry/forced password change, and enforce `access_level` route boundaries.
- **Supabase Backend**:
  - **PostgreSQL** database with RLS, triggers (`log_audit_event()`), and generated columns (`consumption`, `actual_consumption`).
  - **Supabase Auth** (email/password + Admin API `createUser`/`generateLink` for Acumatica SSO bridging).
  - **Supabase Storage** (5 public buckets for photos).
- **Service Worker Extension (`worker/index.ts`)**: **Not** a backend job queue or cron daemon. It is a browser Web Worker / Service Worker script auto-bundled by `@ducanh2912/next-pwa` into `public/worker-*.js` and imported by `public/sw.js` to handle incoming Web Push notifications and notification click navigation.
- **External Integrations**:
  - **Acumatica ERP OIDC Identity Provider** (`https://hhg.p4pclouderp.com/PRD` by default) for SSO and iframe embedding (`Content-Security-Policy: frame-ancestors`).
  - **Web Push Services** (FCM/Mozilla/Apple push endpoints via `web-push` + VAPID keys).
  - **OpenStreetMap / Leaflet** tiles (via `leaflet` / `react-leaflet`) for map reports.

### Mermaid Data-Flow Diagram

```mermaid
flowchart LR
    subgraph Clients["Client Layer (Browser / PWA / ERP)"]
        FW["Field Worker PWA\n(/dashboard/*)"]
        ADM["Admin Console\n(/admin/*)"]
        PM["Property Manager Portal\n(/property-manager/*)"]
        ERP["Acumatica ERP\n(Iframe / OIDC IdP)"]
        SW["Service Worker\n(worker/index.ts -> public/sw.js)"]
    end

    subgraph Next["Next.js 16 App Server (Vercel / Node)"]
        PRX["src/proxy.ts\n(Session & Route Guard)"]
        API["Route Handlers\n/api/auth/acumatica/*\n/auth/signout"]
        SA["Server Actions\n(src/app/actions/* &\nmodule actions.ts)"]
        RSC["Server Components &\nSSR Pages"]
    end

    subgraph Supa["Supabase Backend"]
        AUTH["Supabase Auth\n(JWT Cookies + Admin API)"]
        DB["PostgreSQL\n(Tables, RLS, Audit Triggers)"]
        ST["Supabase Storage\n(5 Public Photo Buckets)"]
    end

    PUSH["Browser Push Services\n(VAPID / web-push)"]

    FW --> PRX
    ADM --> PRX
    PM --> PRX
    ERP -->|"frame-ancestors + /job-orders"| PRX
    PRX --> RSC
    PRX --> API
    RSC --> SA
    API <-->|"OIDC Auth Code + PKCE\n(/authorize, /token, /userinfo)"| ERP
    API -->|"Admin API generateLink\n+ verifyOtp"| AUTH
    PRX <--> AUTH
    SA <--> DB
    SA <--> ST
    SA <--> AUTH
    SA -->|"sendNotificationToUser()"| PUSH
    PUSH -->|"push event"| SW
    SW -->|"notificationclick"| FW
```

---

## 3. Technology Stack & Dependencies

### Core Runtime & Framework (`package.json`)
| Category | Package | Version | Purpose |
| :--- | :--- | :--- | :--- |
| Framework | `next` | `16.2.12` | App Router, Server Components, Server Actions, Proxy |
| UI Runtime | `react` / `react-dom` | `19.2.4` | Component rendering |
| Language | `typescript` | `^5` | Strict type checking (`strict: true`) |
| Styling | `tailwindcss` / `@tailwindcss/postcss` | `^4` | Utility-first CSS (Tailwind v4) |
| Animation | `tw-animate-css` | `^1.4.0` | CSS animation helpers |
| Component System | `shadcn` / `@base-ui/react` | `^4.15.0` / `^1.6.0` | Accessible UI primitives (`base-nova` style) |
| Styling Utils | `class-variance-authority`, `clsx`, `tailwind-merge` | `^0.7.1`, `^2.1.1`, `^3.6.0` | Class composition |
| Icons | `lucide-react` | `^1.27.0` | Icon set |

### Backend, Auth, PWA & Utilities (`package.json`)
| Category | Package | Version | Purpose |
| :--- | :--- | :--- | :--- |
| Supabase | `@supabase/supabase-js` | `^2.110.8` | Database, Auth, Storage client |
| Supabase SSR | `@supabase/ssr` | `^0.12.3` | Cookie-based SSR/proxy session management |
| PWA | `@ducanh2912/next-pwa` | `^10.2.9` | Workbox service worker + `worker/index.ts` bundling |
| Web Push | `web-push` (`@types/web-push`) | `^3.6.7` (`^3.6.4`) | Server-side VAPID push notifications |
| Offline Storage | `localforage` | `^1.10.0` | Client-side IndexedDB/WebSQL storage wrapper |
| Forms & Validation | `react-hook-form`, `@hookform/resolvers`, `zod` | `^7.83.0`, `^5.5.7`, `^4.4.3` | Schema-validated forms |
| QR Codes | `@zxing/browser`, `qrcode.react` | `^0.2.1`, `^4.2.0` | Camera QR scanning & QR rendering |
| Maps | `leaflet`, `react-leaflet` (`@types/leaflet`) | `^1.9.4`, `^5.0.0` (`^1.9.21`) | Interactive facility/report maps |
| Charts | `recharts` | `^3.10.1` | Analytics & trend visualizations |
| Exports | `jspdf`, `jspdf-autotable`, `xlsx` | `^4.2.1`, `^5.0.8`, `^0.18.5` | PDF and Excel report generation |
| Dates | `date-fns` | `^4.4.0` | Date formatting and manipulation |

### Dev & Tooling (`package.json`)
- `eslint` `^9`, `eslint-config-next` `16.2.12`
- `@types/node` `^20`, `@types/react` `^19`, `@types/react-dom` `^19`

### Worker Dependencies
`worker/` has **no separate `package.json`** or runtime dependencies. It uses standard Web Worker globals (`/// <reference lib="webworker" />`) and is compiled directly during `next build --webpack` by `@ducanh2912/next-pwa`.

---

## 4. Directory Structure & File Roles

```text
mantis/
├── AGENTS.md                        # Next.js 16 breaking-changes notice for AI agents
├── CLAUDE.md                        # References @AGENTS.md
├── README.md                        # Default create-next-app README
├── components.json                  # shadcn/ui config (base-nova, neutral, lucide)
├── eslint.config.mjs                # ESLint 9 flat config (core-web-vitals + typescript)
├── next.config.ts                   # PWA wrapper, 10mb Server Action limit, Acumatica CSP headers
├── package.json                     # Project metadata, scripts, and dependencies
├── package-lock.json                # npm lockfile
├── postcss.config.mjs               # Tailwind CSS v4 PostCSS plugin
├── tsconfig.json                    # TypeScript config (@/* -> ./src/*, ES2017)
├── migrate_permissions.js           # One-off Node script migrating *.manage -> *.create/.edit/.delete
├── scratch_check_tasks.js           # [DEBUG] Ad-hoc script querying unassigned tasks & mappings
├── test-delete.js                   # [DEBUG/CRITICAL] Ad-hoc script w/ hardcoded service_role key
├── scratch/                         # [DEBUG] Temporary scripts (not in .gitignore)
│   ├── fix_rls_profiles.sql         # Draft SELECT policy for profiles
│   ├── sync_profiles.ts             # Ad-hoc profile sync script
│   └── test_enroll.ts               # Ad-hoc user enrollment test script
├── docs/
│   └── SYSTEM_SPEC.md               # This system specification document
├── public/
│   ├── manifest.json                # PWA web app manifest
│   ├── icon-192x192.png             # PWA icon (192px)
│   ├── icon-512x512.png             # PWA icon (512px)
│   ├── logo.png, login-bg.jpg       # Brand assets
│   ├── sw.js                        # Generated Workbox service worker (next-pwa build output)
│   ├── workbox-*.js                 # Generated Workbox runtime chunk
│   ├── worker-*.js                  # Compiled output of worker/index.ts
│   └── *.svg                        # Default Next.js SVG assets
├── worker/
│   └── index.ts                     # Custom Service Worker source (push & notificationclick handlers)
├── supabase/
│   └── migrations/                  # 33 timestamped SQL migrations (initial schema through RBAC v2)
└── src/
    ├── proxy.ts                     # Next.js 16 request proxy (calls updateSession)
    ├── lib/
    │   ├── acumatica.ts             # OIDC/PKCE config, state/verifier/challenge generators, JWT decoder
    │   ├── admin-nav.ts             # Admin sidebar item registry & config normalization helpers
    │   ├── custom-reports.ts        # 10 custom report source definitions & column metadata
    │   ├── equipment.ts             # Equipment category helper (isGeneratorSetsCategory)
    │   ├── permissions.ts           # getUserPermissions, hasPermission, hasAnyPermission
    │   ├── property-manager-data.ts # Data aggregation helper for Property Manager portals
    │   ├── template-presets.ts      # Prebuilt inspection template definitions
    │   ├── utils.ts                 # cn() Tailwind class merge helper
    │   └── supabase/
    │       ├── client.ts            # Browser Supabase client (anon key)
    │       ├── server.ts            # Server SSR client + createAdminClient() (service_role)
    │       └── middleware.ts        # Session refresh, auth redirects, password policy, access_level
    ├── components/
    │   ├── ui/                      # 15 shadcn/ui base-nova primitives (dialog, sheet, table, etc.)
    │   └── *.tsx                    # ~80 feature modals, dashboards, charts, map, uploaders, nav
    └── app/
        ├── layout.tsx, globals.css, page.tsx, icon.png
        ├── login/page.tsx           # Email/password sign-in (framed inside Acumatica allowed)
        ├── about/page.tsx           # System documentation page
        ├── help/page.tsx            # Help & guides page
        ├── auth/
        │   ├── change-password/page.tsx
        │   └── signout/route.ts     # POST sign-out handler
        ├── api/auth/acumatica/
        │   ├── login/route.ts       # GET OIDC authorization redirect (PKCE + state cookie)
        │   └── callback/route.ts    # GET OIDC callback, token exchange, Supabase magiclink bridge
        ├── job-orders/page.tsx      # Standalone & iframe-embeddable Job Order Portal
        ├── property-manager/        # Desktop & mobile Property Manager portals
        │   ├── page.tsx
        │   └── mobile/page.tsx
        ├── actions/                 # Shared Server Actions (auth, categories, personnel, phase4, push, roles)
        ├── dashboard/               # Mobile-first field personnel portal
        │   ├── layout.tsx, page.tsx, history/, profile/
        │   ├── room-checklist/page.tsx
        │   ├── scan/ (page.tsx, actions.ts)
        │   ├── inspection/[sessionId]/ (page.tsx, ClientForm.tsx, actions.ts)
        │   └── tasks/[id]/ (page.tsx, ClientTaskDetails.tsx)
        └── admin/                   # Full administrative console
            ├── layout.tsx, page.tsx, map/, audit-logs/, personnel/, roles/, templates/, categories/
            ├── checkpoints/ (page.tsx, actions.ts)
            ├── equipment/ (page.tsx, [id]/page.tsx)
            ├── hvac/ (page.tsx, actions.ts)
            ├── job-orders/ (page.tsx, actions.ts)
            ├── projects/ (page.tsx, actions.ts)
            ├── properties/ (page.tsx, rooms-actions.ts)
            ├── repairs-maintenance/ (page.tsx, actions.ts)
            ├── room-checklist/ (page.tsx, actions.ts)
            ├── schedules/ (page.tsx, actions.ts)
            ├── settings/sidebar/ (page.tsx, actions.ts)
            ├── tasks/ (page.tsx, actions.ts)
            ├── utilities/ (page.tsx, actions.ts)
            └── reports/             # Layout, overview, custom/, insights/, + 11 module report pages
```

### Root Utility Script: `migrate_permissions.js`
A standalone CommonJS Node script (requires `dotenv` + `@supabase/supabase-js` with `SUPABASE_SERVICE_ROLE_KEY` from `.env.local`). It performs a one-time RBAC migration:
1. Upserts 9 granular permission keys: `equipment.{create,edit,delete}`, `properties.{create,edit,delete}`, `tasks.{create,edit,delete}`.
2. Copies existing `role_permissions` mappings from legacy `equipment.manage`, `properties.manage`, and `tasks.manage` to their three granular equivalents.
3. Deletes the 3 deprecated `*.manage` permission records.

---

## 5. Database Schema, Permissions & RLS Policies

Schema is defined across **33 SQL migrations** in `supabase/migrations/`.

### Core Entities & Tables

#### Identity, Access & System
| Table | Key Columns & Relationships | Notes |
| :--- | :--- | :--- |
| `roles` | `id (PK)`, `name (UQ)`, `description`, `created_at` | Audited by `audit_roles_trigger` |
| `permissions` | `id (PK)`, `permission_key (UQ)`, `description` | Seeded in 3 migrations + `migrate_permissions.js` |
| `role_permissions` | `role_id (FK -> roles)`, `permission_id (FK -> permissions)` | Composite PK |
| `profiles` | `id (PK, FK -> auth.users)`, `employee_number (UQ)`, `full_name`, `email (UQ)`, `role_id (FK -> roles)`, `department_id`, `default_property_id (FK -> properties)`, `is_active`, `force_password_change`, `password_expires_at`, `user_type`, `access_level`, `is_super_admin` | Audited by `audit_profiles_trigger` |
| `personnel_properties` | `user_id`/`profile_id`, `property_id` | Multi-property assignment junction |
| `push_subscriptions` | `id (PK)`, `user_id (FK)`, `endpoint`, `p256dh`, `auth` | Unique `(user_id, endpoint)` |
| `device_sessions` | `id (PK)`, `user_id (FK -> profiles)`, `session_identifier (UQ)`, `browser`, `operating_system`, `device_type`, `first_seen_at`, `last_seen_at`, `is_active` | **RLS not enabled in migrations** |
| `audit_logs` | `id (PK)`, `user_id (FK -> profiles)`, `action`, `entity_type`, `entity_id`, `previous_values_json`, `new_values_json`, `ip_address`, `user_agent`, `created_at` | Index: `idx_audit_logs_created_at` |
| `app_settings` | `key (PK)`, `value (JSONB)`, `updated_by (FK -> auth.users)`, `updated_at` | Stores `admin_sidebar_groups`, custom report presets |

#### Properties, Rooms, Equipment & Maintenance
| Table | Key Columns & Relationships | Indexes / Generated Cols |
| :--- | :--- | :--- |
| `properties` | `id (PK)`, `property_code (UQ)`, `property_name`, `address`, `latitude`, `longitude`, `is_active` | Audited by `audit_properties_trigger` |
| `maintenance_areas` | `id (PK)`, `property_id (FK -> properties)`, `area_name`, `description`, `is_active` | — |
| `property_rooms` | `id (PK)`, `property_id (FK -> properties)`, `room_number`, `room_name`, `floor`, `room_type`, `status` (`Active`/`Under Maintenance`/`Out of Order`/`Inactive`) | UQ `(property_id, room_number)`, `idx_property_rooms_property` |
| `equipment_categories` | `id (PK)`, `name`, `description` | — |
| `equipment` | `id (PK)`, `property_id (FK)`, `area_id (FK)`, `room_id (FK -> property_rooms)`, `equipment_code (UQ)`, `equipment_name`, `equipment_category`, `manufacturer`, `model`, `serial_number`, `load_capacity`, `status` | `idx_equipment_room_id` |
| `equipment_maintenance_logs` | `id (PK)`, `equipment_id (FK)`, `property_id (FK)`, `record_type`, `title`, `description`, `parts_used`, `cost`, `performed_by_user_id`, `performed_by_name`, `status`, `service_date`, `next_due_date`, `photo_url`, `created_by` | `idx_equip_maint_equipment_date`, `idx_equip_maint_property_date`, `idx_equip_maint_status` |

#### Inspections, Checkpoints, Schedules & Tasks
| Table | Key Columns & Relationships | Indexes |
| :--- | :--- | :--- |
| `checkpoints` | `id (PK)`, `property_id`, `area_id`, `equipment_id`, `checkpoint_code (UQ)`, `checkpoint_name`, `qr_token_hash`, `latitude`, `longitude`, `allowed_radius_meters`, `maximum_accuracy_meters`, `requires_photos`, `required_photo_count`, `requires_geofence` (added in migration), `is_active` | — |
| `inspection_templates` | `id (PK)`, `template_name`, `description`, `version`, `is_active`, `created_by`, module alignment cols | `idx_inspection_templates_module_type` |
| `inspection_template_fields` | `id (PK)`, `template_id (FK)`, `field_key`, `field_label`, `field_type`, `is_required`, `display_order`, `validation_rules_json`, `options_json`, `conditional_rules_json`, `alert_rules_json` | — |
| `checkpoint_templates` | `checkpoint_id (FK)`, `template_id (FK)`, `effective_from`, `effective_until` | Composite PK |
| `inspection_schedules` | `id (PK)`, `checkpoint_id (FK)`, `template_id (FK)`, `assigned_user_id`, `assigned_team_id`, `schedule_type`, `scheduled_date`, `start_time`, `due_time`, `grace_period_minutes`, `recurrence_rule`, `is_active` | — |
| `scan_sessions` | `id (PK)`, `user_id`, `checkpoint_id`, `schedule_id`, `scanned_at`, `expires_at`, initial GPS cols, `status` (`ACTIVE`/`USED`/`EXPIRED`), `used_at` | — |
| `inspection_reports` | `id (PK)`, `reference_number (UQ)`, `scan_session_id`, `schedule_id`, `user_id`, `property_id`, `checkpoint_id`, `template_id`, `template_version`, initial/final GPS cols, `verification_status`, `finding_severity`, `remarks`, `is_locked` | — |
| `inspection_values` | `id (PK)`, `report_id (FK)`, `field_id (FK)`, `field_key`, `text_value`, `numeric_value`, `boolean_value`, `date_value`, `json_value` | — |
| `inspection_photos` | `id (PK)`, `report_id (FK)`, `field_id (FK)`, `storage_path`, `file_hash`, `mime_type`, `file_size`, GPS cols, `is_duplicate` | — |
| `corrective_actions` | `id (PK)`, `report_id (FK)`, `property_id (FK)`, `created_by (FK)`, `finding_description`, `severity`, `assigned_user_id`, `due_date`, `action_required`, `status`, `completion_remarks`, `completion_photo_url`, `completion_photo_urls (JSONB)`, `completed_at`, `verified_by`, `verified_at` | Audited by `audit_corrective_actions_trigger` |
| `task_history` | `id (PK)`, `task_id (FK -> corrective_actions)`, `event_type`, `summary`, `details (JSONB)`, `actor_id`, `created_at` | `idx_task_history_task_created` |

#### Room Checklists, Utilities, HVAC, Projects & Job Orders
| Table | Key Columns & Relationships | Indexes / Generated Cols |
| :--- | :--- | :--- |
| `room_inspection_items` | `id (PK)`, `item_key (UQ)`, `label`, `description`, `sort_order`, `is_active` | `idx_room_inspection_items_order` |
| `room_daily_checklists` | `id (PK)`, `room_id (FK)`, `property_id (FK)`, `check_date`, `was_used`, `overall_status`, `checklist_items_json (JSONB)`, `remarks`, `photo_url`, `checked_by`, resolution cols | UQ `(room_id, check_date)`, `idx_room_checklists_property_date`, `idx_room_checklists_room_date` |
| `room_checklist_history` | `id (PK)`, `room_id`, `property_id`, `check_date`, event/notes cols | `idx_room_checklist_history_room_date`, `idx_room_checklist_history_property_date` |
| `utility_outlets` | `id (PK)`, `property_id (FK)`, `utility_type` (`electricity`/`water`), `outlet_name`, `meter_number`, `unit`, `reading_frequency` (`daily`/`weekly`), `starting_reading`, `is_three_phase`, `multiplier`, `is_active` | UQ `(property_id, utility_type, outlet_name)`, `idx_utility_outlets_property_type` |
| `utility_readings` | `id (PK)`, `outlet_id (FK)`, `property_id (FK)`, `previous_reading`, `current_reading`, `multiplier`, `consumption` (**generated**), `actual_consumption` (**generated**), `occupancy_rate` (0–100), `photo_url`, `notes`, `recorded_by`, `recorded_at` | `idx_utility_readings_outlet_recorded`, `idx_utility_readings_property_recorded` |
| `hvac_units` | `id (PK)`, `property_id (FK)`, `equipment_id (FK)`, `unit_code`, `unit_name`, `location_room`, `hvac_type`, `brand`, `model`, `serial_number`, `cooling_capacity`, `refrigerant_type`, `install_date`, `warranty_expiry`, `cleaning_interval_days` (90), `last_service_date`, `next_service_due`, `status` | UQ `(property_id, unit_code)`, `idx_hvac_units_property_status`, `idx_hvac_units_next_due` |
| `hvac_service_logs` | `id (PK)`, `unit_id (FK)`, `property_id (FK)`, `service_type`, `service_date`, `next_due_date`, `supply_temp_c`, `ambient_temp_c`, `refrigerant_added_kg`, `psi_reading`, `filter_condition`, `coil_condition`, `drain_line_status`, `performed_by_user_id`, `performed_by_name`, `cost`, `status`, `findings`, `photo_url` | `idx_hvac_logs_unit_date`, `idx_hvac_logs_property_date` |
| `project_categories` | `id (PK)`, `name (UQ)`, `description`, `is_active` | `idx_project_categories_active_name` |
| `projects` | `id (PK)`, `project_code (UQ)`, `project_name`, `description`, `property_id (FK)`, `category`, `priority`, `status`, `manager_id (FK)`, `start_date`, `target_end_date`, `actual_end_date`, `budget`, `actual_cost`, `progress` (0–100) | `idx_projects_property_status` |
| `project_milestones` | `id (PK)`, `project_id (FK)`, `title`, `description`, `status`, `assigned_to (FK)`, `due_date`, `completed_at`, `sort_order` | `idx_project_milestones_project_order` |
| `project_updates` | `id (PK)`, `project_id (FK)`, `event_type`, `summary`, `actor_id`, `created_at` | `idx_project_updates_project_created` |
| `job_order_categories` | `id (PK)`, `name (UQ)`, `description`, `is_active` | Seeded with 7 default categories |
| `job_orders` | `id (PK)`, `reference_number (UQ)`, `title`, `description`, `category_id (FK)`, `property_id (FK)`, `location_area`, `priority`, `status`, `requested_by (FK)`, `assigned_to (FK)`, `due_date`, `completed_at`, `resolution_notes` | `idx_job_orders_requested_by_created`, `idx_job_orders_status_created`, `idx_job_orders_property_id`, `idx_job_orders_category_id` |
| `job_order_history` | `id (PK)`, `job_order_id (FK)`, `event_type`, `summary`, `details (JSONB)`, `actor_id`, `created_at` | `idx_job_order_history_order_created` |

### Views, Functions & Triggers
- **Views**: None defined in `supabase/migrations/`.
- **Functions/RPCs**: `log_audit_event()` (`SECURITY DEFINER`, PL/pgSQL trigger function) captures `INSERT`/`UPDATE`/`DELETE` row snapshots into `audit_logs` using `auth.uid()` and skips no-op updates.
- **Triggers**: `audit_properties_trigger`, `audit_profiles_trigger`, `audit_corrective_actions_trigger`, `audit_roles_trigger`.

### Supabase Storage Buckets
All 5 buckets are created with `public = true` and authenticated `SELECT`/`INSERT`/`DELETE` policies on `storage.objects`:
- `utility-readings`
- `maintenance-photos`
- `hvac-photos`
- `room-checklists`
- `task-photos`

### Seeded Permissions Matrix
- **Core (`20260727000005` & `20260728000007`)**: `properties.{view,manage}`, `equipment.{view,manage}`, `templates.{view,manage}`, `checkpoints.{view,manage}`, `reports.{view,manage}`, `users.{view,manage}`, `tasks.{view,manage}`, `roles.{view,manage}` *(note: `migrate_permissions.js` replaces `equipment.manage`, `properties.manage`, `tasks.manage` with `.create`/`.edit`/`.delete`)*.
- **New Features (`20261229090000`)**: `utilities.{view,manage}`, `hvac.{view,manage}`, `repairs.{view,manage}`, `projects.{view,manage}`, `job_orders.{view,manage}`, `room_checklist.{view,manage}`, `property_manager.view`, `schedules.{view,manage}`, `categories.manage`, `settings.manage`, `reports.{insights,custom,export}`.

### RLS Summary
- **User-scoped tables**: `profiles` (own row SELECT), `scan_sessions` (own rows ALL), `inspection_reports`/`inspection_values`/`inspection_photos` (own reports SELECT/INSERT), `push_subscriptions` (own rows ALL), `job_orders` (requestor SELECT/INSERT own), `job_order_history` (requestor SELECT/INSERT own).
- **Permissive authenticated-role policies (`USING (true)`)**: `properties`, `maintenance_areas`, `equipment`, `checkpoints`, `inspection_templates`, `inspection_template_fields`, `inspection_schedules`, `roles`, `role_permissions`, `corrective_actions`, `task_history`, `personnel_properties`, `utility_outlets`, `utility_readings`, `equipment_maintenance_logs`, `hvac_units`, `hvac_service_logs`, `property_rooms`, `room_daily_checklists`, `room_checklist_history`, `room_inspection_items`, `projects`, `project_milestones`, `project_updates`, `project_categories`, `job_order_categories`, `app_settings`, `audit_logs` (SELECT).
- **Gaps**: See Section 11 (`device_sessions`, `roles`/`permissions` RLS missing or overly broad).

---

## 6. Worker Service Specification

- **Actual Purpose**: `worker/index.ts` is **NOT** a background job runner, cron worker, or queue consumer. It is a **custom Service Worker script** automatically picked up and compiled by `@ducanh2912/next-pwa` into `public/worker-*.js` and imported by the Workbox service worker (`public/sw.js`).
- **How It Is Triggered**: Registered in the browser when `process.env.NODE_ENV !== "development"` (disabled in dev in `next.config.ts`). It activates purely on browser Service Worker events:
  1. `push`: Parses JSON payload (`title`, `body`, `url`, defaults to `"MANTIS Update"` / `"/"`), calls `self.registration.showNotification(...)` with `/icon-192x192.png`.
  2. `notificationclick`: Closes notification, searches open window clients for a matching URL to `.focus()`, or opens a new window via `self.clients.openWindow(url)`.
- **Queues / Jobs**: None. Push delivery is invoked directly on-demand from Server Actions via `sendNotificationToUser(userId, title, body, url)` in `src/app/actions/push.ts`.
- **Interaction with Supabase / Next.js**: No direct Supabase access. Browser push subscriptions are saved to `push_subscriptions` by `subscribeToPush()` (Server Action), which also sends an immediate welcome notification. Expired push endpoints returning HTTP `404` or `410` are deleted from `push_subscriptions` on send failure.

---

## 7. API Routes, Server Actions & External Integrations

### Route Handlers (HTTP API)
| Path | Method | Auth | Behavior & Responses |
| :--- | :--- | :--- | :--- |
| `/api/auth/acumatica/login` | `GET` | Public | Builds Acumatica OIDC Authorization Code + PKCE (`S256`) URL. Stores `{state, verifier, next, embed, popup}` in HTTP-only cookie `acumatica_oidc_state` (10 min TTL; `SameSite=None; Secure` over HTTPS). Redirects to Acumatica or `/job-orders?error=acumatica_not_configured`. |
| `/api/auth/acumatica/callback` | `GET` | Public (state cookie validated) | Validates `state`, exchanges `code` + `code_verifier` at `/identity/connect/token`, fetches `/identity/connect/userinfo` (fallback: decode `id_token` JWT), creates/syncs Supabase Auth user & `profiles` row via `createAdminClient()`, generates `magiclink` token hash, calls `verifyOtp()` to set Supabase SSR auth cookies, clears state cookie, and either closes popup (`postMessage({ type: "mantis-sso-complete" })`) or redirects to sanitized `next`. |
| `/auth/signout` | `POST` | Authenticated | Signs out current Supabase session, revalidates root layout, redirects `302` to `/login`. |

### Server Actions Inventory
| File | Exported Actions |
| :--- | :--- |
| `src/app/actions/auth.ts` | `loginAction`, `updatePassword` |
| `src/app/actions/categories.ts` | `addCategory`, `updateCategory`, `deleteCategory`, `addJobOrderCategory`, `updateJobOrderCategory`, `deleteJobOrderCategory`, `addRoomInspectionItem`, `updateRoomInspectionItem`, `deleteRoomInspectionItem`, `addProjectCategory`, `updateProjectCategory`, `deleteProjectCategory` |
| `src/app/actions/personnel.ts` | `updatePersonnel`, `enrollPersonnel`, `bulkEnrollPersonnel`, `deletePersonnel`, `resetUserPassword` |
| `src/app/actions/phase4.ts` | `addProperty`, `updateProperty`, `deleteProperty`, `addEquipment`, `bulkAddEquipment`, `updateEquipment`, `archiveEquipment`, `deleteEquipment`, `createTemplate`, `deleteTemplate`, `updateTemplate` |
| `src/app/actions/push.ts` | `subscribeToPush`, `sendNotificationToUser` |
| `src/app/actions/roles.ts` | `createRole`, `updateRolePermissions`, `updateRole`, `deleteRole` |
| `src/app/admin/checkpoints/actions.ts` | `createCheckpoint`, `updateCheckpoint`, `deleteCheckpoint` |
| `src/app/admin/hvac/actions.ts` | `createHvacUnit`, `updateHvacUnit`, `bulkCreateHvacUnits`, `deleteHvacUnit`, `createHvacServiceLog`, `deleteHvacServiceLog` |
| `src/app/admin/job-orders/actions.ts` | `createJobOrder`, `updateJobOrder`, `updateJobOrderStatus`, `deleteJobOrder`, `addJobOrderHistoryNote` |
| `src/app/admin/projects/actions.ts` | `createProject`, `updateProject`, `updateProjectStatus`, `deleteProject`, `addProjectMilestone`, `updateProjectMilestoneStatus`, `deleteProjectMilestone`, `addProjectNote` |
| `src/app/admin/properties/rooms-actions.ts` | `createPropertyRoom`, `bulkCreatePropertyRooms`, `updatePropertyRoom`, `deletePropertyRoom` |
| `src/app/admin/repairs-maintenance/actions.ts` | `createMaintenanceLog`, `updateMaintenanceLog`, `deleteMaintenanceLog` |
| `src/app/admin/reports/actions.ts` | `getReportDetails`, `getPropertiesWithCheckpoints`, `getCheckpointHistory` |
| `src/app/admin/reports/custom/actions.ts` | `runCustomReport`, `saveCustomReportPreset`, `deleteCustomReportPreset` |
| `src/app/admin/room-checklist/actions.ts` | `saveRoomDailyChecklist`, `markRoomNotUsed`, `clearRoomPriorFinding`, `deleteRoomChecklist` |
| `src/app/admin/schedules/actions.ts` | `createSchedule`, `updateSchedule`, `deleteSchedule` |
| `src/app/admin/settings/sidebar/actions.ts` | `saveSidebarLayout`, `resetSidebarLayout` |
| `src/app/admin/tasks/actions.ts` | `createCorrectiveAction`, `updateCorrectiveAction`, `updateActionStatus`, `endorseAction`, `deleteTask`, `takeTaskAction`, `addTaskHistoryNote`, `completeTaskWithPhotos` |
| `src/app/admin/utilities/actions.ts` | `createUtilityOutlet`, `bulkCreateUtilityOutlets`, `updateUtilityOutlet`, `deleteUtilityOutlet`, `logUtilityReading`, `deleteUtilityReading` |
| `src/app/dashboard/scan/actions.ts` | `checkCheckpointRequirements`, `validateScanAndLocation` |
| `src/app/dashboard/inspection/[sessionId]/actions.ts` | `submitInspection` |

*Error handling convention*: Most Server Actions return `{ error: string }` on failure and `{ success: true, ... }` on success, calling `revalidatePath(...)` after mutations. Server Actions have a configured body limit of `10mb` in `next.config.ts` to support photo uploads.

### External Integrations
- **Acumatica ERP OIDC** (`src/lib/acumatica.ts`): Authorization Code flow with PKCE against `${ACUMATICA_BASE_URL}/identity/connect/{authorize,token,userinfo}`.
- **Web Push API** (`web-push`): VAPID-authenticated HTTP push requests to user browsers.
- **OpenStreetMap / Leaflet**: Client-side map tile rendering in `src/components/MapComponent.tsx`.

---

## 8. Authentication, Authorization & Security

### Supabase Auth & Session Management
- Uses `@supabase/ssr` with cookie persistence.
- In production / HTTPS requests (`src/lib/supabase/server.ts` and `src/lib/supabase/middleware.ts`), auth cookies set `SameSite=None; Secure` specifically to allow authenticated sessions inside the cross-origin **Acumatica ERP iframe**.
- `next.config.ts` sets `Content-Security-Policy: frame-ancestors 'self' https://hhg.p4pclouderp.com` (plus `ACUMATICA_BASE_URL` origin if different) on `/job-orders`, `/job-orders/:path*`, `/api/auth/acumatica/:path*`, and `/login`.

### Proxy Protection (`src/proxy.ts` → `src/lib/supabase/middleware.ts`)
- Matches all routes except `_next/static`, `_next/image`, `favicon.ico`, and image extensions.
- Publicly reachable without session: `/login`, `/api/auth/acumatica/*`, `/job-orders` (renders SSO gate if unauthenticated).
- Authenticated checks:
  1. Redirects to `/auth/change-password` if `profiles.force_password_change = true` or `password_expires_at < now()`.
  2. Blocks `access_level === 'dashboard'` users from `/admin/*` (redirects to `/dashboard`).
  3. Blocks `access_level === 'admin'` users from `/dashboard/*` (redirects to `/admin`).
  4. Redirects authenticated users away from `/login` to their respective home route.

### RBAC Model
- `getUserPermissions(supabase, userId)` in `src/lib/permissions.ts` queries `profiles -> roles -> role_permissions -> permissions`.
- Super Admins (`is_super_admin = true`) always pass `hasPermission()` and `hasAnyPermission()`.
- Permission checks are enforced selectively in newer actions (e.g., `addEquipment` checks `equipment.create`), while some older actions rely solely on authentication/RLS or proxy access level (see Section 11).

### Client-Side Secret Exposure Audit
- Scanned all files under `src/` for `SUPABASE_SERVICE_ROLE_KEY`, `service_role`, `createAdminClient`, `VAPID_PRIVATE_KEY`, and `ACUMATICA_CLIENT_SECRET`.
- **Result (`src/`):** **CLEAN.** All `createAdminClient()` calls and secret env accesses reside strictly inside Server Components, Server Actions, Route Handlers, or `src/lib/supabase/server.ts`. The only occurrences under `src/components/` are plain JSX documentation strings mentioning `ACUMATICA_CLIENT_SECRET` in `JobOrdersAdminClient.tsx` and `JobOrderSsoGate.tsx`.
- **Result (Repository Root):** **CRITICAL FINDING** — `test-delete.js` contains a hardcoded Supabase `service_role` JWT token (redacted here; see Section 11).

---

## 9. Environment Variables & Hosting Config

> **Security Note:** Only variable **names** and purposes are listed below. No real secret values are included.

### Variables Present in `.env.local`
| Variable Name | Scope | Purpose |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public / Client & Server | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public / Client & Server | Supabase anonymous (publishable) API key |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Public / Client & Server | Web Push VAPID public key for browser subscriptions |
| `VAPID_PRIVATE_KEY` | Server-only | Web Push VAPID private key for signing push messages |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only | Supabase admin key bypassing RLS (used in `createAdminClient()`) |

### Additional Variables Referenced in Code (`src/` & `next.config.ts`)
| Variable Name | Scope | Purpose |
| :--- | :--- | :--- |
| `ACUMATICA_BASE_URL` | Server-only | Acumatica ERP base URL (defaults to `https://hhg.p4pclouderp.com/PRD`) |
| `ACUMATICA_CLIENT_ID` | Server-only | Acumatica OIDC client ID (required to enable SSO) |
| `ACUMATICA_CLIENT_SECRET` | Server-only | Acumatica OIDC client secret |
| `ACUMATICA_SCOPES` | Server-only | OIDC scopes (defaults to `openid profile email`) |
| `NEXT_PUBLIC_APP_URL` | Public / Server | Canonical app origin for OIDC `redirect_uri` (falls back to `request.nextUrl.origin`) |
| `NODE_ENV` | Runtime | Disables PWA service worker registration in `development` |

### Vercel Deployment Notes
- No `vercel.json` is present; standard Next.js Vercel preset applies.
- Build command **must** use webpack (`npm run build` runs `next build --webpack`) because `@ducanh2912/next-pwa` relies on webpack bundling.
- Configure all server-only secrets (`SUPABASE_SERVICE_ROLE_KEY`, `VAPID_PRIVATE_KEY`, `ACUMATICA_CLIENT_SECRET`) as encrypted Vercel Environment Variables.
- Set `NEXT_PUBLIC_APP_URL` to the production HTTPS domain so Acumatica OIDC callbacks resolve reliably.
- Ensure Vercel deployment domain matches the redirect URI registered in Acumatica ERP and is allowed in iframe embedding policies.

---

## 10. Local Setup, Build & Deployment Procedures

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Create `.env.local` with the variable names listed in Section 9.

### 3. Supabase Database Setup (CLI)
```bash
# Link to remote project or start local Supabase
supabase link --project-ref <your-project-ref>
# Push all 33 migrations in supabase/migrations/
supabase db push
```
*(Optional legacy migration — only if upgrading an older database that still has `*.manage` keys for equipment/properties/tasks):*
```bash
node migrate_permissions.js
```

### 4. `package.json` Scripts
| Command | Exact Script | Purpose |
| :--- | :--- | :--- |
| `npm run dev` | `next dev --webpack -H 0.0.0.0` | Start dev server bound to all interfaces (webpack mode, PWA disabled) |
| `npm run build` | `next build --webpack` | Production build + compiles `worker/index.ts` and `public/sw.js` |
| `npm run start` | `next start` | Run production server |
| `npm run lint` | `eslint` | Run ESLint 9 checks |

### 5. Running / Testing `worker/` Locally
Because `worker/index.ts` is disabled in development (`disable: process.env.NODE_ENV === "development"` in `next.config.ts`), test the service worker and Web Push locally by running a production build:
```bash
npm run build
npm run start
```
Then open `http://localhost:3000` (localhost is treated as a secure context by browsers for Service Workers and Web Push).

---

## 11. Cleanup Notes, Gaps & Risks

### Critical Security Risks
1. **Hardcoded `service_role` Key in `test-delete.js`**: The root file `test-delete.js` commits a hardcoded Supabase URL and `service_role` JWT token directly in source code.
   - **Action Required**: Immediately **rotate** the Supabase `service_role` key in the Supabase dashboard, delete `test-delete.js`, and purge it from git history if committed.
2. **Inconsistent Server Action Authorization**: Several Server Actions in `src/app/actions/roles.ts`, `src/app/actions/phase4.ts` (`addProperty`, `updateProperty`, `deleteProperty`), `src/app/actions/auth.ts` (`updatePassword`), and `src/app/admin/settings/sidebar/actions.ts` either skip `auth.getUser()` or skip `hasPermission()` checks. Because `createAdminClient()` bypasses RLS, any authenticated user invoking those endpoints directly could escalate privileges or modify records.
3. **Overly Permissive RLS Policies**: Many tables (including `roles`, `role_permissions`, `app_settings`, `properties`, `equipment`, `corrective_actions`, `projects`, `hvac_units`, `utility_readings`) grant full `INSERT`/`UPDATE`/`DELETE` to any `authenticated` user (`USING (true)`), relying solely on UI/application guards rather than database-level RBAC.
4. **Missing RLS on `device_sessions`**: `CREATE TABLE device_sessions` in `20260727000000_initial_schema.sql` is never followed by `ALTER TABLE device_sessions ENABLE ROW LEVEL SECURITY`.
5. **Non-`https` / Placeholder Email in Web Push**: `src/app/actions/push.ts` uses `"mailto:admin@mantis.local"` as the VAPID subject; replace with a real monitored contact email in production.
6. **Hardcoded `hhg.p4pclouderp.com` Default**: `next.config.ts` and `src/lib/acumatica.ts` hardcode the default Acumatica origin `https://hhg.p4pclouderp.com`.

### Temporary / Debug Files to Remove or Ignore
| Path | Status / Recommendation |
| :--- | :--- |
| `test-delete.js` | **Delete immediately** (contains hardcoded `service_role` key). |
| `scratch_check_tasks.js` | Debug script reading unassigned tasks with `SUPABASE_SERVICE_ROLE_KEY`; **remove** or move out of repo. |
| `scratch/` (`fix_rls_profiles.sql`, `sync_profiles.ts`, `test_enroll.ts`) | Temporary scripts not covered by `.gitignore`; **review and delete** or add `/scratch/` to `.gitignore`. |
| `migrate_permissions.js` | One-off migration script; archive under `scripts/` or remove once all environments have migrated. |
| `public/sw.js`, `public/workbox-*.js`, `public/worker-*.js` | Generated build artifacts from `@ducanh2912/next-pwa`; consider adding to `.gitignore` if generated in CI/CD. |

### Known MVP Shortcuts & TODOs in Code
- `src/app/actions/auth.ts:47`: Clears `password_expires_at` to `null` on password change instead of rolling forward by policy duration.
- `src/app/admin/schedules/actions.ts:15`: Fetches any active template as an MVP placeholder.
- `src/app/dashboard/layout.tsx:23`: Does not check/display user role metadata in the mobile layout header.
- `src/app/dashboard/inspection/[sessionId]/actions.ts:129`: Saves `field` key as `storage_path` and `field_id: null` in `inspection_photos` instead of uploading binary image files to Supabase Storage and linking the template field ID.
- `src/app/admin/roles/` / `src/app/actions/roles.ts:29-30`: Duplicate `revalidatePath("/admin/roles")` call.
- `src/app/admin/page.tsx` / `src/app/admin/layout.tsx`: Contains unused `createServerClient`/`cookies` imports.
- `README.md`: Still contains the unmodified `create-next-app` boilerplate.
