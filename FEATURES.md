# FEATURES.md — System Specification & Domain Truth

> **Specification-Driven Development (SDD) Contract**  
> This document is the single source of truth for all domain models, business workflows, user interface views, and business rules within the UVON Noord-Brabant application.  
> **Development Rule:** No code may be written or modified without an approved specification change in this document first.

---

## 1. Domain Models

All persistent entities are stored in PostgreSQL and managed through Prisma.

### 1.1 Enumerations

#### `Role`

- `MEMBER`: Regular registered member with access to the member directory and member portal (`/leden/profiel`).
- `ADMIN`: Board member with full access to the member portal plus the Admin Dashboard (`/admin`) and administrative API routes (`/api/admin/*`).

#### `RegistrationStatus`

- `PENDING`: Registration initiated for a paid event; payment has not yet been confirmed by Mollie.
- `PAID`: Completed registration (either free event, successful payment via Mollie, or — outside production only — the mock sandbox).
- `FAILED`: Payment failed, was canceled by user, or expired in Mollie.

#### `DocumentCategory`

- `MINUTES`: Meeting minutes (e.g., Algemene Ledenvergadering - ALV).
- `FINANCIAL`: Annual financial reports, balance sheets, and budget overviews.
- `OTHER`: General statutes, governance documents, or miscellaneous materials.

---

### 1.2 Entities & Relationships

```mermaid
erDiagram
    User ||--o{ Registration : "makes"
    User ||--o{ PasswordToken : "has"
    Event ||--o{ Registration : "has"
    Document {
        uuid id PK
        string title
        string fileUrl
        DocumentCategory category
        datetime uploadedAt
    }
    User {
        uuid id PK
        string email UK
        string passwordHash
        string name
        string companyName
        string businessSector
        string description
        string photoUrl
        string website
        string linkedin
        Role role
        datetime createdAt
        datetime updatedAt
    }
    Event {
        uuid id PK
        string title
        string description
        datetime date
        string startTime
        string endTime
        string location
        float price
        int maxParticipants
        string imageUrl
        boolean published
        datetime createdAt
        datetime updatedAt
    }
    Registration {
        uuid id PK
        uuid userId FK
        uuid eventId FK
        RegistrationStatus status
        string molliePaymentId UK
        datetime createdAt
        datetime updatedAt
    }
```

#### `User`

Represents members, board administrators, applicants, and guests.

- `id` (UUID, Primary Key): Unique identifier.
- `email` (String, Unique): Primary authentication identifier and contact address.
- `passwordHash` (String): Bcrypt hash of the user's password OR a sentinel status value:
  - `"DEACTIVATED_PENDING_APPROVAL"`: Applicant account waiting for board verification.
  - `"GUEST_USER_NO_PASSWORD"`: Ephemeral account created to satisfy registration relational integrity.
  - `"APPROVED_AWAITING_PASSWORD"`: Approved member who has not set a password yet (rule 4.3.4). Counts as a member (directory, member registration), but cannot log in.
- `name` (String): Full name of the member or guest.
- `companyName` (String, Optional): Business name.
- `businessSector` (String, Optional): Industry / sector (set to `"Gast"` for guest registrations).
- `description` (Text, Optional): Biography or company profile.
- `photoUrl` (String, Optional): Profile photo. Normally a Vercel Blob URL from an upload on `/leden/profiel` (rule 4.3.7); older records may hold another `http(s)` URL.
- `website` (String, Optional): External URL to the member's website.
- `linkedin` (String, Optional): Profile URL on LinkedIn.
- `boardFunction` (String, Optional, max. 80): Board or committee function shown in the directory, e.g. `"Voorzitter"` or `"Programmacommissie"` (rule 4.3.8). Independent of `role`.
- `role` (`Role`, Default: `MEMBER`): Role level (`MEMBER` or `ADMIN`).
- `createdAt` (DateTime, Default: `now()`): Creation timestamp.
- `updatedAt` (DateTime, Auto-updated): Last modification timestamp.
- _Relations:_ `registrations` -> Array of `Registration` records; `passwordTokens` -> Array of `PasswordToken` records.

#### `Event`

Represents monthly networking meetings, summer outings, speaker sessions, and annual dinners.

- `id` (UUID, Primary Key): Unique identifier.
- `title` (String): Event headline.
- `description` (Text): Full program description and details.
- `date` (DateTime): Calendar date of the event.
- `startTime` (String): e.g., `"18:00"`.
- `endTime` (String): e.g., `"21:30"`.
- `location` (String): Venue name and city.
- `price` (Float, Default: `0.0`): Ticket price in EUR. `0.0` indicates free admission.
- `maxParticipants` (Integer, Optional): Attendance capacity limit (null or 0 = unlimited). Enforced on registration, see rule 4.2.8.
- `imageUrl` (String, Optional): Media image URL.
- `published` (Boolean, Default: `false`): Visibility toggle. Drafts are only visible to admins.
- `createdAt` / `updatedAt` (DateTime).
- _Relations:_ `registrations` -> Array of `Registration` records.

#### `Registration`

Links a `User` to an `Event`.

- `id` (UUID, Primary Key): Unique identifier.
- `userId` (UUID, Foreign Key -> `User.id`, Cascade Delete).
- `eventId` (UUID, Foreign Key -> `Event.id`, Cascade Delete).
- `status` (`RegistrationStatus`, Default: `PENDING`).
- `molliePaymentId` (String, Unique, Optional): External Mollie payment identifier (`tr_*` or `mock_tr_*`).
- `createdAt` / `updatedAt` (DateTime).
- _Constraints:_ Compound unique index `@@unique([userId, eventId])`. A user cannot hold duplicate registrations for the same event.

#### `RateLimit`

Technical table for rate limiting (rule 4.1.8). Not linked to other models.

- `key` (String, Primary Key): `"{action}:{identifier}"`, e.g. `login-email:naam@voorbeeld.nl` or `contact:203.0.113.5`.
- `count` (Int): Requests in the current window.
- `windowStart` (DateTime): Start of the current window.

#### `PasswordToken`

One-time link to set a password (rule 4.3.5): the welcome mail after approval, or "wachtwoord vergeten".

- `id` (UUID, Primary Key).
- `userId` (UUID, Foreign Key -> `User.id`, Cascade Delete).
- `tokenHash` (String, Unique): SHA-256 of the random token. The raw token only exists in the e-mailed link.
- `purpose` (`PasswordTokenPurpose`: `WELCOME` or `RESET`).
- `expiresAt` (DateTime): `WELCOME` 7 days, `RESET` 1 hour after creation.
- `usedAt` (DateTime, Optional): Set when the link is used; a used link no longer works.
- `createdAt` (DateTime).

#### `Document`

Association documents accessible to logged-in members.

- `id` (UUID, Primary Key): Unique identifier.
- `title` (String): Human-readable document title.
- `fileUrl` (String): Path or URL to the downloadable PDF/asset.
- `category` (`DocumentCategory`, Default: `MINUTES`).
- `uploadedAt` (DateTime, Default: `now()`).

---

## 2. Core Workflows

### 2.1 Event Registration Flow (`POST /api/events/register`)

```mermaid
sequenceDiagram
    autonumber
    actor User as Member / Guest
    participant API as /api/events/register
    participant DB as PostgreSQL
    participant Mollie as Mollie API / Mock
    participant Mail as Nodemailer / Mock

    User->>API: POST { eventId, isMember, name, email, phone, companyName }
    API->>DB: Query Event by ID
    alt Event not found or Date < Today
        API-->>User: 400/404 Error
    end

    alt isMember === true
        Note over User,API: Requires a logged-in session; the e-mail in the body is ignored
        alt No session, or session user not an active member
            API-->>User: 401 "Log in om je als lid aan te melden."
        end
        API->>DB: Use User from session (session.user.id)
    else isMember === false (Guest)
        API->>DB: Query User by email
        alt Email belongs to an active member account
            API-->>User: 409 "Dit e-mailadres hoort bij een lidmaatschap. Log in om je als lid aan te melden."
        end
        API->>DB: Reuse existing guest/applicant record, or create User with passwordHash="GUEST_USER_NO_PASSWORD"
    end

    API->>DB: Check existing registration [userId, eventId]
    alt Existing registration is PAID
        API-->>User: 400 Already registered and paid
    end

    Note over API,DB: Transaction, Event row locked (SELECT ... FOR UPDATE)
    alt maxParticipants set and occupied seats (excluding this user) >= maxParticipants
        API-->>User: 409 "Deze bijeenkomst is helaas volgeboekt."
    end
    API->>DB: Delete old pending/failed record of this user (if any)
    API->>DB: Create Registration (status: price === 0 ? "PAID" : "PENDING")

    alt Event Price === 0 (Free Event)
        API->>Mail: Send confirmation email
        API-->>User: 200 { success: true, message: "Aanmelding succesvol voltooid." }
    else Event Price > 0 (Paid Event)
        alt MOLLIE_API_KEY starts with "test_" or "live_"
            API->>Mollie: Create Payment (amount, webhookUrl, redirectUrl, metadata.registrationId)
            alt Mollie payment created
                API->>DB: Update Registration with molliePaymentId
                API-->>User: 200 { success: true, paymentUrl: checkoutUrl }
            else Mollie error
                API->>DB: Update Registration status = FAILED
                API-->>User: 503 { error: "Online betalen is op dit moment niet mogelijk. ..." }
            end
        else No valid key AND NODE_ENV !== "production" (local development)
            API->>DB: Update Registration with molliePaymentId = "mock_tr_*"
            API-->>User: 200 { success: true, paymentUrl: "/api/events/register/mock-checkout?id=..." }
        else No valid key AND NODE_ENV === "production"
            API->>DB: Update Registration status = FAILED
            API-->>User: 503 { error: "Online betalen is op dit moment niet mogelijk. ..." }
        end
    end
```

### 2.2 Payment Webhook Processing (`POST /api/events/webhook`)

1. Mollie sends `id` (paymentId) via `application/x-www-form-urlencoded`.
2. Handler initializes Mollie client and fetches payment details using `mollieClient.payments.get(paymentId)`.
3. Extracts `registrationId` from `payment.metadata.registrationId`.
4. Queries `Registration` with related `User` and `Event`.
5. Evaluates payment status:
   - `paid`: Sets `Registration.status = "PAID"`, triggers HTML/plain confirmation email to user via Nodemailer.
   - `failed` | `canceled` | `expired`: Sets `Registration.status = "FAILED"`.
6. Always returns `200 OK` to Mollie to acknowledge delivery.

### 2.3 Simulated Mock Checkout (`GET & POST /api/events/register/mock-checkout`)

- **Development only:** When `NODE_ENV === "production"` (this includes Vercel production and preview deployments), both GET and POST respond `404 Not Found` and never touch the database. Preview/test environments that need to exercise payments use a Mollie `test_` key instead.
- **Guard (non-production):** POST only accepts a registration that is `PENDING` and whose `molliePaymentId` starts with `mock_tr_`. Any other registration is rejected with `400`, so the sandbox can never flip a real Mollie registration to `PAID`.
- **GET:** Renders an internal payment simulation page displaying event title, user name, email, price, and two action buttons: "Simuleer Betaling Gelukt (PAID)" and "Simuleer Betaling Mislukt (FAILED)".
- **POST:** Receives `registrationId` and chosen status:
  - If `paid`: Updates registration to `PAID`, sends confirmation email, redirects to `/evenementen/[id]?payment=success`.
  - If `failed`: Updates registration to `FAILED`, redirects to `/evenementen/[id]?payment=failed`.

### 2.4 Membership Application Flow (`POST /api/members/apply`)

1. Candidate submits form on `/leden/lid-worden` with `name`, `email`, `phone`, `companyName`, `businessSector`, `website`, `linkedin`, `description`.
2. System verifies mandatory fields and checks email uniqueness.
3. User record created in database with:
   - `passwordHash = "DEACTIVATED_PENDING_APPROVAL"`
   - `role = "MEMBER"`
4. Notification email sent to association admin address (`CONTACT_EMAIL_TO`). If that mail fails, the application is still accepted (rule 4.4.3).
5. Account remains deactivated. Candidate cannot log in.
6. Board reviews application in `/admin` (Leden tab). Open applications are listed first, with a count in the tab header.
7. **Approve** (`POST /api/admin/members/review`, `action: "approve"`): `passwordHash` becomes `"APPROVED_AWAITING_PASSWORD"`, a `WELCOME` token is created and the member receives a welcome mail with a link to `/leden/wachtwoord-instellen?token=…` (valid 7 days). If the mail cannot be sent, the dashboard shows the link so the board can pass it on by hand.
8. Member opens the link, chooses a password (min. 12 characters, entered twice) and is sent to `/leden/login` with the e-mail prefilled.
9. **Reject** (`action: "reject"`, with confirmation): the applicant receives a polite rejection mail and the account is deleted.
10. **Resend** (`action: "resend"`): for members still awaiting a password, a new welcome link is sent; older links stop working.
11. The board can still set a password directly via `PUT /api/admin/members` (e.g. on the phone with the member); open links are then invalidated.

### 2.5 Contact Form Submission (`POST /api/contact`)

1. Visitor submits `name`, `email`, `subject`, `message`.
2. Handler validates required fields.
3. If SMTP environment variables (`SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD`) are present:
   - Sends email to `CONTACT_EMAIL_TO` with `replyTo: email`. All visitor input is HTML-escaped in the email body (rule 4.4.2).
4. If SMTP environment variables are missing:
   - Logs `[MOCK EMAIL SENT]` to console without error.
5. Returns `{ success: true, message: "Bericht succesvol verzonden." }`.

### 2.6 Member Profile Management (`POST /api/members/update`)

1. Requires active NextAuth session (`getServerSession(authOptions)`).
2. Allows updating `name`, `companyName`, `businessSector`, `description`, `photoUrl`, `website`, `linkedin`. `photoUrl` must be an `http(s)` URL or site path (rule 4.3.6).
3. **Password Change:**
   - Both `currentPassword` and `newPassword` (>= 12 chars, rule 4.3.2) must be provided.
   - Verifies `currentPassword` against current `passwordHash` using `bcrypt.compare`.
   - Hashes `newPassword` with salt rounds 10 and stores updated hash.
4. **Profile photo (`POST`/`DELETE /api/members/photo`):** see rule 4.3.7.

### 2.7 Board Administration (`/admin` & `/api/admin/*`)

All `/admin` pages and `/api/admin/*` endpoints go through `requireAdmin()` (`src/lib/admin-auth.ts`), see rule 4.1.3: the session must have `role === "ADMIN"` **and** the user's current database row must still be an active `ADMIN`.

- **Events CRUD (`/api/admin/events`):**
  - `GET`: Lists all events ordered by date descending.
  - `POST`: Creates new event (supports drafts via `published = false`).
  - `PUT`: Updates existing event.
  - `DELETE`: Deletes event by ID (cascades to registrations).
- **Members CRUD (`/api/admin/members`):**
  - `GET`: Lists all users: open applications first, then members awaiting a password, active members and guests, alphabetical within each group. The response never contains `passwordHash`; instead each user carries a derived `status` (`PENDING`, `INVITED`, `ACTIVE`, `GUEST`) and `isPending` flag. The same applies to the user data that `/admin` passes to the browser.
  - `POST`: Manually creates a member. With a password the account is active at once; without one it gets status `INVITED` and a welcome mail (rule 4.3.4).
  - `PUT`: Updates member details, changes role, or approves pending applications by setting their initial password.
  - `DELETE`: Removes member (cascades registrations).
- **Application review (`POST /api/admin/members/review`):** `{ id, action }` with `approve`, `reject` or `resend`, see §2.4.
- **Documents CRUD (`/api/admin/documents`):**
  - `GET`: Lists all association documents.
  - `POST`: Registers a new document title, file URL, and category.
  - `DELETE`: Removes document record.

---

## 3. Views & User Interface

| Route                                | View / Page Component                  | Allowed Roles     | Data Dependencies                                                 | Description                                                                                                    |
| :----------------------------------- | :------------------------------------- | :---------------- | :---------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------- |
| `/`                                  | `src/app/page.tsx`                     | All (Public)      | Next 3 upcoming published events (`Event.date >= today`); slider photos (`src/content/slider.ts`) | Homepage with photo-slider hero (`HeroSlider`, §7.2), association pillars, next events, member CTA.            |
| `/evenementen`                       | `src/app/evenementen/page.tsx`         | All (Public)      | All upcoming published events                                     | Public agenda showing upcoming dinners, workshops, and gatherings with cards.                                  |
| `/evenementen/[id]`                  | `src/app/evenementen/[id]/page.tsx`    | All (Public)      | Single `Event` by UUID                                            | Detailed event program, location, time, capacity, and `EventRegistrationForm`.                                 |
| `/evenementen/archief`               | `src/app/evenementen/archief/page.tsx` | All (Public)      | Past published events (`Event.date < today`)                      | Archive of historical UVON events.                                                                             |
| `/leden`                             | `src/app/leden/page.tsx`               | All (Public)      | Active members only (no applicants, no guests), without e-mail addresses (rule 4.3.1) | Filterable directory (`MembersList`) searchable by name, company, sector and board function; filter "Bestuur & commissies" (rule 4.3.8).                                      |
| `/leden/lid-worden`                  | `src/app/leden/lid-worden/page.tsx`    | All (Public)      | None                                                              | Comprehensive application form submitting to `/api/members/apply`.                                             |
| `/leden/login`                       | `src/app/leden/login/page.tsx`         | All (Public)      | NextAuth `signIn`                                                 | Email/password login form with Dutch error messaging.                                                          |
| `/leden/wachtwoord-vergeten`         | `.../wachtwoord-vergeten/page.tsx`     | All (Public)      | `POST /api/members/password-reset`                                | Request a link to set a new password (rule 4.3.5).                                                             |
| `/leden/wachtwoord-instellen`        | `.../wachtwoord-instellen/page.tsx`    | Holder of a valid link | `PasswordToken` (by `?token=`)                               | Set a password from the welcome or reset link; invalid/expired links show a "request new link" button.        |
| `/leden/profiel`                     | `src/app/leden/profiel/page.tsx`       | `MEMBER`, `ADMIN` | Current `User` (explicit field selection, no `passwordHash`), all `Document`s, user's `Registration`s | Member portal with `ProfileEditForm` (incl. photo upload, rule 4.3.7), internal document downloads, and registration history. |
| `/admin`                             | `src/app/admin/page.tsx`               | `ADMIN` only      | All `User`s, `Event`s, `Registration`s, `Document`s               | Board management portal (`AdminDashboard`) with tabs for stats, events, registrations, members, and documents. |
| `/organisatie/bestuur-en-commissies` | `.../bestuur-en-commissies/page.tsx`   | All (Public)      | Static (portraits in `public/images/bestuur`)                     | Real board members (name, role, portrait) and Programma/PR committee members, as on the old site.              |
| `/organisatie/privacyverklaring`     | `.../privacyverklaring/page.tsx`       | All (Public)      | Static                                                            | AVG / GDPR privacy policy.                                                                                     |
| `/contact`                           | `src/app/contact/page.tsx`             | All (Public)      | None                                                              | Contact information and form submitting to `/api/contact`.                                                     |

---

## 4. Business Rules & Constraints

### 4.1 Authentication & Authorization

1. **Pending Approval Lockdown:** Users with `passwordHash === "DEACTIVATED_PENDING_APPROVAL"` are strictly forbidden from logging in. NextAuth returns: _"Uw lidmaatschapsaccount is nog in afwachting van goedkeuring door het bestuur."_
2. **Guest Login Lockdown:** Users created as guests have `passwordHash === "GUEST_USER_NO_PASSWORD"` and cannot authenticate via NextAuth credentials.
3. **Admin Route Protection:** Any request to `/admin` or `/api/admin/*` must have an active session with `role === "ADMIN"`. Because a JWT can be up to 30 days old, the role is also re-checked in the database on every request: a user who no longer exists, is no longer `ADMIN`, or has a pending/guest sentinel hash is refused at once. Unauthorized requests to `/admin` redirect to `/leden/login`; API requests return HTTP 401 with `{ error: "Niet geautoriseerd." }`.
4. **Member Profile Protection:** Unauthenticated requests to `/leden/profiel` or `/api/members/update` return HTTP 401 / redirect to `/leden/login`.
5. **Session Duration:** NextAuth JWT sessions are valid for 30 days (`maxAge: 30 * 24 * 60 * 60`).
6. **Session Secret:** `NEXTAUTH_SECRET` must be set in production. There is no hard-coded fallback secret (the repository is public, so a default would let anyone forge sessions). In development NextAuth generates a temporary secret.
7. **No Password Hashes to the Browser:** `passwordHash` is never sent to the client, in pages or API responses. Account status is exposed only as derived flags such as `isPending`.
8. **Rate Limiting (security issue #19):** Counters are stored in the `RateLimit` table (fixed window per key) so they work across serverless instances. Limits:
   - Login: max 20 attempts per client IP and max 5 attempts per e-mail address per 15 minutes. Over the limit, login fails with _"Te veel inlogpogingen. Probeer het over 15 minuten opnieuw."_ (also for a correct password).
   - `POST /api/contact`: 5 per IP per hour. `POST /api/members/apply`: 3 per IP per hour. `POST /api/events/register`: 10 per IP per hour. Over the limit the API responds HTTP 429 with _"Te veel pogingen. Probeer het later opnieuw."_
   - Client IP = first entry of `x-forwarded-for` (set by Vercel), else `x-real-ip`.
   - Fail-open: if the rate-limit query fails (e.g. migration not applied), the request is allowed and the error is logged.
   - Stale counters (older than 1 day) are cleaned up opportunistically.

### 4.2 Events & Registrations

1. **Past Event Ineligibility:** Users cannot register for an event whose `date < today`. The API rejects with HTTP 400 _"Deze bijeenkomst heeft al plaatsgevonden."_ and the UI hides the registration form.
2. **Single Registration Constraint:** A user may only have one active registration per event. Duplicate registrations for already `PAID` attendees are rejected with HTTP 400.
3. **Pending Registration Replacement:** If a user initiates a registration when an existing registration is in `PENDING` or `FAILED` state, the old registration is replaced.
4. **Free Event Bypass:** Events with `price === 0.0` bypass Mollie completely, mark the registration as `PAID` immediately, and send a confirmation email.
5. **Mollie Key Recognition:** Both `test_` and `live_` keys create a real Mollie payment.
6. **No Payment Without Mollie in Production:** In production (`NODE_ENV === "production"`), a paid event can only become `PAID` through the Mollie webhook. If `MOLLIE_API_KEY` is missing/invalid, or the Mollie API call fails, the registration is set to `FAILED`, the error is logged, and the API responds `503` with _"Online betalen is op dit moment niet mogelijk. Probeer het later opnieuw of neem contact op met het bestuur."_ There is no silent fallback to the mock sandbox.
7. **Development Mock Fallback:** Outside production, a missing/invalid `MOLLIE_API_KEY` falls back to the simulated sandbox at `/api/events/register/mock-checkout` (zero-config local development). A Mollie API error with a valid key does **not** fall back; it returns the same `503` so errors are visible during testing too.
8. **Capacity Limit (`maxParticipants`):** When an event has `maxParticipants > 0`, `POST /api/events/register` rejects new registrations, for members and guests alike, once the event is full:
   - **Occupied seats** = registrations for the event with status `PAID`, plus registrations with status `PENDING` created less than 30 minutes ago (a seat is held while a payment is in progress). `FAILED` registrations and `PENDING` registrations older than 30 minutes do not count.
   - The registering user's own existing `PENDING`/`FAILED` registration is excluded from the count, because it is replaced (rule 4.2.3).
   - If occupied seats `>= maxParticipants`, the API responds HTTP 409 with _"Deze bijeenkomst is helaas volgeboekt."_ and creates no registration and no guest account.
   - The capacity check and the registration insert run in one database transaction that locks the `Event` row, so two simultaneous sign-ups cannot both take the last seat.
   - A payment that is confirmed (webhook or mock checkout) for an existing `PENDING` registration is always honoured, even if the event has filled up meanwhile.
   - `null` or `0` means unlimited capacity.
   - **UI:** `/evenementen/[id]` shows the remaining seats when a limit is set (e.g. _"Nog 5 van 40 plaatsen beschikbaar"_). When the event is full it replaces `EventRegistrationForm` with a _"Volgeboekt"_ notice. The agenda card on `/evenementen` shows a _"Volgeboekt"_ badge for full events.
9. **Member Registration Requires Login:** Registering "als lid" is only possible for a logged-in member. (Security issue #15: previously anyone who knew a member's e-mail address could register that member.)
   - `POST /api/events/register` with `isMember: true` uses the user from the session (`session.user.id`) and ignores any `email` in the request body. Without a session, or when the session user no longer exists or is not an active member (pending applicant or guest), the API responds HTTP 401 with _"Log in om je als lid aan te melden."_
   - An **active member** is a `User` whose `passwordHash` is neither `"DEACTIVATED_PENDING_APPROVAL"` nor `"GUEST_USER_NO_PASSWORD"`.
   - A guest registration (`isMember: false`) with the e-mail address of an active member is rejected with HTTP 409 _"Dit e-mailadres hoort bij een lidmaatschap. Log in om je als lid aan te melden."_ and creates no registration. Earlier guest records and pending applicants with that e-mail are reused as before.
   - The API no longer reveals whether an e-mail address belongs to a member account (the old 404 _"Lidmaatschapsaccount met dit e-mailadres niet gevonden."_ is removed).
   - **UI:** the "Aanmelden als Lid" tab of `EventRegistrationForm` shows, when logged in, _"Je bent ingelogd als {naam}"_ and a single registration button (no e-mail field). When not logged in it shows a short explanation and a button _"Inloggen om je aan te melden"_ linking to `/leden/login?callbackUrl=/evenementen/{id}`.
   - `/leden/login` honours a `callbackUrl` query parameter after a successful login, but only for relative paths on this site (starting with `/` and not `//`); otherwise it goes to `/leden/profiel` as before.
10. **Unpublished Events:** Events with `published: false` are drafts. `/evenementen/[id]` returns 404 for them unless the visitor is an admin (board preview), and `POST /api/events/register` rejects them with HTTP 404 _"Bijeenkomst niet gevonden."_ (security issue #22).

### 4.3 Members & Directory

1. **Directory Exclusion & Data Minimisation:** The public `/leden` directory excludes applicants (`"DEACTIVATED_PENDING_APPROVAL"`) and guest registrants (`"GUEST_USER_NO_PASSWORD"`). It only selects the fields it shows (`name`, `companyName`, `businessSector`, `description`, `photoUrl`, `website`, `linkedin`, `boardFunction`); e-mail addresses are never sent to the page.
2. **Password Length:** Any password set by an admin (create or approve/edit) or changed by a user must be at least 12 characters long (`MIN_PASSWORD_LENGTH`). The API rejects shorter passwords with HTTP 400 _"Het wachtwoord moet minimaal 12 tekens bevatten."_ Existing passwords keep working; the rule applies when a password is set. (Security issue #17.)
3. **Admin Edit Keeps Member Links:** `PUT /api/admin/members` only changes `website`/`linkedin` when they are present in the request; the dashboard form does not send them, so editing a member no longer clears them.
4. **Account Status & Approval (issue #31):** The status is derived from `passwordHash`: `PENDING` (`"DEACTIVATED_PENDING_APPROVAL"`), `INVITED` (`"APPROVED_AWAITING_PASSWORD"`), `GUEST` (`"GUEST_USER_NO_PASSWORD"`) or `ACTIVE` (a bcrypt hash). The admin dashboard shows it as a badge and offers **Goedkeuren** / **Afwijzen** for `PENDING` and **Mail opnieuw** for `INVITED`. Login for `INVITED` returns _"Je hebt nog geen wachtwoord ingesteld. Gebruik de link in de welkomstmail, of kies 'Wachtwoord vergeten'."_ `INVITED` members appear in the directory. `requireAdmin()` only accepts `ACTIVE` admins.
5. **Password Links (issue #31):** Welcome and reset links carry a random 256-bit token; only its SHA-256 hash is stored (`PasswordToken`). A link works once, `WELCOME` for 7 days and `RESET` for 1 hour, and creating a new link invalidates the user's older unused links. `POST /api/members/password-reset` (`{ email }`) always answers with the same message, so it does not reveal whether an address is a member; it sends a reset link to `ACTIVE` users and a fresh welcome link to `INVITED` users, nothing to applicants or guests. Rate limits (rule 4.1.8): reset requests 10/hour per IP and 3/hour per e-mail address, password set 10 per 15 minutes per IP.
6. **Database Image URLs (issue #32):** Images whose URL comes from the database (`User.photoUrl`, `Event.imageUrl`) are rendered through `DbImage` (`src/components/DbImage.tsx`). Only `http(s)` URLs and site paths are shown (`safeImageSrc()`); hosts listed in `next.config.ts` `remotePatterns` (`images.unsplash.com`, `*.public.blob.vercel-storage.com`) are optimised by Next.js, any other host is shown `unoptimized` instead of throwing. One pasted link can therefore no longer break `/leden`, the homepage or the event pages.
7. **Profile Photo Upload (issue #33):** On `/leden/profiel` a member uploads a photo ("Foto uploaden"), which is stored at once (no separate save needed). The browser resizes it to max. 800 px (longest side) and converts it to JPEG. `POST /api/members/photo` (multipart field `file`, logged-in member only, 20 uploads/hour) accepts max. 4 MB and checks the file's first bytes for JPEG, PNG or WebP; it stores the file in **Vercel Blob** (public store, env var `BLOB_READ_WRITE_TOKEN`) under `profielfotos/`, sets `photoUrl` and deletes the previous uploaded photo. `DELETE /api/members/photo` removes the photo. Without `BLOB_READ_WRITE_TOKEN` the upload returns HTTP 503 _"Foto-upload is nog niet ingesteld op de server."_ The pasted-URL field is removed from the profile form; existing URLs keep working (rule 4.3.6). Board uploads for other members are not part of this change.
8. **Board & Committee in the Directory (issue #34):** Board and committee members are regular member accounts (added via "Lid toevoegen" in `/admin`, usually without password so they get a welcome mail). The board sets their function in the member form ("Bestuurs- of commissiefunctie"), stored in `User.boardFunction`. This is separate from `role`: `ADMIN` means management rights, not board membership. `/leden` shows the function as a purple label on the member card, includes it in the search, and offers a filter option **"Bestuur & commissies"** (only when at least one member has a function). The admin member list shows the function under the name. `/organisatie/bestuur-en-commissies` stays static for now; generating it from these accounts is a possible follow-up once all board members have an account and photo.

### 4.4 Email & Communication

1. **Resilient Mail Delivery:** Nodemailer dispatches via configured SMTP (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`). The sender address is `SMTP_FROM` when set, otherwise `SMTP_USER` (services such as Resend use a login that is not an e-mail address). Recommended setup: Resend SMTP (`smtp.resend.com`, port 465, user `resend`, password = API key) with a verified **subdomain** such as `send.uvonnoordbrabant.nl`, so the DNS records for sending do not touch the MX/SPF of the main domain. If any configuration key is missing, functions log `[MOCK EMAIL SENT]` without failing the parent request or crashing.
2. **Escaped Email Content:** User-supplied text (names, messages, event titles, locations) is HTML-escaped with `escapeHtml()` (`src/lib/escape-html.ts`) before it goes into an HTML email. Links from user input (website, LinkedIn) are only rendered when they are `http(s)` URLs (`safeHttpUrl()`). Applies to the contact, membership-application, welcome, password-reset, rejection and payment-confirmation emails.
3. **Mail Failure Does Not Break Saved Actions:** When an action is already saved, a failing mail (e.g. wrong SMTP credentials, `535 Incorrect authentication data`) is logged and does not turn into an error for the visitor. This applies to the membership application (admin notification), approval/rejection/reset mails and payment confirmations. The contact form is the exception: there the mail *is* the action, so it reports the error.

### 4.5 Platform Security & Operations

1. **Security Headers:** Every response carries `X-Frame-Options: DENY`, `Content-Security-Policy: frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Strict-Transport-Security` (2 years) and a restrictive `Permissions-Policy`. The `X-Powered-By` header is disabled (`next.config.ts`).
2. **Seed Safety:** `prisma/seed.ts` wipes all data, so it refuses to run against a non-local database or with `NODE_ENV === "production"` unless `ALLOW_SEED=true` is set. Seed accounts (including the admin) use `SEED_PASSWORD`; the built-in default password is for local development only.
3. **Continuous Integration:** A GitHub Actions workflow (`.github/workflows/ci.yml`) runs `npm run lint` and `npm run typecheck` on every pull request and on pushes to `main`. Both must pass before merging.
4. **Schema Sync on Production Deploy:** Vercel runs `npm run vercel-build` (`scripts/vercel-build.mjs`). For production deploys (`VERCEL_ENV=production`) it runs `prisma db push` before `next build`, so a merged schema change is in the database before the new code goes live; if the push fails, the deploy fails and the previous version stays live. Preview deploys skip the push because they share the production database. `db push` never accepts data loss automatically; destructive changes are applied by hand.

---

## 5. Specification Modification Protocol

When a new feature or modification is requested:

1. **Analyze**: Review impact on Domain Models, Workflows, Views, and Business Rules.
2. **Propose**: Update or draft new sections in this `FEATURES.md` document.
3. **Review**: Present the proposed specification changes to the user for explicit approval.
4. **Implement**: Only write application code (Prisma schema, migrations, API routes, React components) once the specification change is approved.
5. **Verify**: Ensure automated tests and builds pass and conform to the updated specification.

## 6. Design System & UI Specifications

All user interfaces must strictly adhere to the UVON Noord-Brabant design system, implemented via Tailwind CSS v4. Custom CSS should be avoided in favor of Tailwind utility classes and the predefined CSS theme variables.

### 6.1 Brand Palette (Tailwind `@theme`)

The following custom colors are mapped to Tailwind utilities (e.g., `bg-uvon-purple`, `text-uvon-accent`):

- `uvon-purple` (`#270d36`): Primary brand color. Used for primary buttons, prominent headers, and high-emphasis backgrounds.
- `uvon-accent` (`#9d4edd`): Vibrant interaction color. Used for hover states, active links, and gradients.
- `uvon-lavender` (`#ead5ff`): Soft accent color. Used for secondary backgrounds, borders, or subtle highlights.
- `uvon-light` (`#f7f3fb`): Primary tint.
- `uvon-dark` (`#12051a`): Deep dark background. Used for footers or dark-mode specific contexts.
- `background` (`#faf9fb`): Global application background color.
- `foreground` (`#1f1126`): Global body text color.

### 6.2 Typography

Typography relies on Google Fonts loaded via Next.js `next/font/google` and mapped to Tailwind.

- **Body Font (`font-sans`)**: `Inter`. Used for all standard paragraphs, forms, and data tables.
- **Display Font (`font-display`)**: `Outfit`. Used strictly for headings (H1-H4), hero text, and stylized titles.

### 6.3 UI Patterns & Custom Utilities

Specific visual patterns are defined in `globals.css` and must be used via their explicit class names to maintain consistency:

- `.glass`: Applies a light glassmorphism effect (white background with 70% opacity, 12px blur, and a light border). Use for floating cards, sticky navbars, or overlays on light backgrounds.
- `.glass-dark`: Applies a dark glassmorphism effect (dark background with 80% opacity, 12px blur, and a subtle border). Use for overlays on dark sections or image-heavy backgrounds.
- `.text-gradient`: Applies a 135-degree linear background gradient from `uvon-purple` to `uvon-accent` mapped to text. Use for emphasizing key hero words or section titles.

### 6.4 Button & Action Hierarchy

All clickable action elements must conform to the following unified styles:

- **Primary Button:** `bg-uvon-purple hover:bg-uvon-dark text-white font-semibold rounded-xl shadow-sm transition-all duration-200`. Use for main form submissions, event registrations, and primary CTAs.
- **Secondary / Soft Button:** `bg-uvon-light hover:bg-uvon-lavender/50 text-uvon-purple border border-uvon-purple/10 font-semibold rounded-xl transition-all duration-200`. Use for secondary actions, "cancel", or secondary navigations.
- **Accent / High-Emphasis CTA:** `bg-uvon-accent hover:bg-uvon-accent/90 text-white font-bold rounded-xl shadow-md transition-all duration-200`. Use for key conversion points like "Word Lid" or payment triggers.
- **Destructive Button:** `bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 font-semibold rounded-xl transition-all duration-200`. Use for administrative deletions or cancellations.

### 6.5 Container Geometry & Form Controls

To maintain the application's clean, approachable modern look:

- **Primary Cards & Modals:** Standardized on `rounded-3xl` with subtle borders (`border border-gray-100` or `border border-uvon-purple/5`) and soft elevation (`shadow-sm` or `shadow-md`).
- **Internal Sub-cards & List Items:** Standardized on `rounded-2xl` with background tinting (`bg-gray-50` or `bg-uvon-light/40`) and `border border-gray-100`.
- **Form Inputs & Select Fields:** Standardized on `rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm focus:border-uvon-accent focus:ring-2 focus:ring-uvon-accent/20 outline-none transition-all`.
- **Status Badges & Chips:** Standardized on pill-shaped `rounded-full px-3 py-1 text-xs font-semibold`.


---

## 7. Change Proposal: Photos & Homepage Slider

> **Status:** Phase 1 (§7.2) **approved and implemented** (2026-12-09). Phase 2 (§7.3) and the open decisions in §7.6 are still **proposed**, awaiting approval.

### 7.1 Background

At the demo the UVON board missed the photos of the current WordPress site (`uvonnoordbrabant.nl`) and specifically liked its homepage slider. A comparison of the two sites (2026-12-09):

| Area | Current WordPress site | New site | Gap |
| :--- | :--- | :--- | :--- |
| Homepage | Full-width photo slider (Nivo Slider, 16 slides of events, 1170×450 crops, arrows + dots, autoplay) directly under the header | Purple gradient hero with text, no photos | **No slider, no photos** |
| Event archive | ~38 past events, most with a photo gallery (~150 unique photos, many WhatsApp images) | Archive lists past events from the DB with one optional `imageUrl` | **No galleries, old events not migrated** |
| Board & committees | Real board members with portrait photos (8–9 people) | Placeholder names with Unsplash stock photos | **Fictional content** |
| Member directory | ~32 members with their own photo | Seed data | Data migration (separate topic) |
| Contact page | No photo | Unsplash stock photo | Stock photo, not UVON |
| Logo | Colourful UVON logo (image) | Text "UVON" in the navbar | **Real logo missing** |

Why the current photos look poor: the slider shows 1170×450 crops with heavy JPEG compression, and most source photos are phone/WhatsApp snapshots taken in dim restaurant light. The full-size uploads on the old site are 1280–2560 px wide, so re-using those (instead of the crops) already improves sharpness, but real improvement needs original files.

### 7.2 Phase 1 — Homepage slider with static photos (quick win)

1. **Component `HeroSlider`** (client component, no extra library): full-width slider that **replaces the gradient background of the homepage hero**. The existing hero text and both CTA buttons stay on top, on a dark `uvon-dark → transparent` gradient overlay (left side) so text stays readable on any photo.
2. **Behaviour:** crossfade every 6 s; pauses on hover/focus and when the tab is hidden; previous/next arrows and dot indicators; swipe on touch devices; keyboard operable; with `prefers-reduced-motion` it shows one static photo without autoplay.
3. **Size:** height `70vh` on desktop (max 720 px), `55vh` on mobile. Images use `object-cover` with a per-slide focal point (`objectPosition`), because faces in group photos are often off-centre.
4. **Images:** served through `next/image` (automatic WebP/AVIF and responsive sizes, `sizes="100vw"`, first slide `priority`, others lazy).
5. **Content source (Phase 1):** 8–10 hand-picked photos stored in `public/slider/` and listed in `src/content/slider.ts` as `{ src, alt, focal }`. Initial set: the full-size originals of the current slider photos (not the 1170×450 crops), replaced by better originals from the client as they arrive.
6. **Changes elsewhere:** real UVON logo (`public/images/logo-uvon.png`, white made transparent) in `Navbar` and, on a white chip, in the dark `Footer`; board page uses the real board members and portraits from the old site (to be confirmed by the board); Unsplash photo on the contact page replaced by an UVON event photo.
7. **Assets:** slider photos are the old site's full-size uploads, re-encoded to max 2400 px wide (JPEG q82). The best available logo is only a 1000×400 JPEG and several portraits are 150–250 px; replace them with originals from the client (§7.4).
8. **Performance:** only the current slide and its two neighbours are mounted, so the browser does not download all photos up front.

### 7.3 Phase 2 — Photos managed by the board (admin)

New models:

- **`SliderImage`**: `id` (UUID), `imageUrl` (String), `alt` (String), `focalPoint` (String, default `"50% 50%"`), `sortOrder` (Int), `active` (Boolean, default `true`), `createdAt`.
- **`EventPhoto`**: `id` (UUID), `eventId` (FK → `Event.id`, cascade delete), `imageUrl` (String), `alt` (String, optional), `sortOrder` (Int), `createdAt`.

Storage: images are uploaded to **Vercel Blob** (env var `BLOB_READ_WRITE_TOKEN`; Blob host added to `next.config.ts` `remotePatterns`). The same upload mechanism can later replace pasted URLs for `Document.fileUrl`, `Event.imageUrl` and `User.photoUrl`.

Admin (`/admin`, new tab **"Foto's"**):
- Upload, reorder, activate/deactivate and delete slider photos; set alt text and focal point. The homepage reads active `SliderImage` rows ordered by `sortOrder`, falling back to the Phase 1 static set when there are none.
- Per event: upload multiple photos (drag & drop). Uploads larger than 2560 px are downscaled before storage; max 10 MB per file; JPEG/PNG/WebP/HEIC accepted.

Public views:
- `/evenementen/[id]`: for past events, a photo grid with a lightbox (full-screen view, arrows, swipe, Esc to close).
- `/evenementen/archief`: the first `EventPhoto` is the card cover when `imageUrl` is empty.

One-time migration: a script imports past events and their gallery photos from the WordPress site (full-size uploads) into `Event` + `EventPhoto`. Scope to be decided (all ~38 events or only the last two years).

### 7.4 Getting better-quality photos

1. **Ask the client for originals**: the board/committee members who took the photos share the original files via Google Drive, OneDrive or WeTransfer, **not via WhatsApp** (WhatsApp compresses heavily). On iPhone: share as "file"/"original" where possible.
2. **Photo guidelines for future events** (to share with the programme committee): landscape orientation, at least 2000 px wide, flash off but good light, faces not at the very edge, a few wide "atmosphere" shots per event besides group photos.
3. **Logo**: request the original logo file (SVG/AI/EPS or large PNG) from the board or the designer.
4. **Optional**: a (member-)photographer at one or two upcoming events for a set of high-quality slider photos.
5. **Fallback**: for favourite photos without an original, careful AI upscaling/denoising may be used, checked by eye before publishing.

### 7.5 Privacy (AVG)

- Recognisable people on the homepage slider and in public galleries require consent. The privacy statement (`/organisatie/privacyverklaring`) gets a paragraph on event photography: photos may be published on the website; anyone can ask for a photo to be removed via the contact address.
- Event galleries are public by default; a board decision may restrict them to logged-in members instead.

### 7.6 Open decisions

1. ~~Start with Phase 1 only, or Phase 1 + 2 together?~~ Decided 2026-12-09: Phase 1 first.
2. Slider as the hero background with text on top (implemented this way), or as a separate band above the text like the old site?
3. Migrate the old archive galleries: all events, only the last two years, or none?
4. Event galleries public or members-only?
