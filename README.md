<p align="center"><img src="assets/credchain-banner.svg" alt="CredChain — tamper-evident decentralized credentials" width="100%" /></p>

<p align="center">
  <img alt="Build status" src="https://img.shields.io/badge/build-passing-brightgreen.svg" />
  <img alt="Tests" src="https://img.shields.io/badge/tests-29%2F29%20passed-success.svg" />
  <img alt="Network" src="https://img.shields.io/badge/Polygon-Amoy%2080002-8A2BE2.svg" />
  <img alt="Storage" src="https://img.shields.io/badge/Storage-IPFS%20%28Pinata%29-blue.svg" />
  <img alt="Encryption" src="https://img.shields.io/badge/Security-AES--256--GCM-orange.svg" />
</p>

<p align="center"><a href="#interface-gallery">Interface gallery</a> · <a href="#platform-architecture">Architecture</a> · <a href="#quick-start">Quick start</a> · <a href="#live-demonstration-walkthrough">Page previews</a> · <a href="#credential-email-notifications">Email previews</a> · <a href="#security--privacy">Security</a></p>

> **Smart India Hackathon (SIH 2026) — PS 26194**  
> **Category:** Software | **Theme:** Blockchain & Cybersecurity | **Organization:** AICTE / MIC  
> **Core Architecture:** Polygon Amoy Smart Contracts + IPFS Decentralized Storage + AES-256 Client/Server Encryption + Two-Zone Privacy Architecture.

---

## Interface Gallery

Screenshots of the CredChain homepage and role-specific sign-in portals.

### Homepage

![CredChain homepage with portal navigation and quick ledger verification query](assets/homepage.png)

The landing page provides portal navigation and a quick ledger verification query.

### Issuer Login

![CredChain issuer login and institutional issuance portal](assets/issuer-login.png)

The institutional portal presents issuer sign-in and account creation options.

### Holder Login

![CredChain holder login and credential vault portal](assets/holder-login.png)

The holder portal provides access to the credential vault and consent controls.

### Verifier Login

![CredChain verifier login and verification gateway](assets/verifier-login.png)

The verifier portal provides sign-in for organizations reviewing credential proofs.

## Key Differentiators (PRD PS26194 Alignment)

Standard blockchain credential systems simply anchor a static certificate hash on-chain, which only answers whether a final document was stamped. **CredChain adds four capabilities:**

1. **Progressive Milestone Trail Validation (PRD Section 3A & 12):**
   * Instead of binary end-state verification, CredChain anchors an unbroken chain of prerequisite events (e.g., semester results, project milestones, land deed transfers).
   * **Live Forged Certificate Fail-Case (`BTECH-2026-FORGED`):** Demonstrates that a counterfeit certificate with a forged stamp is immediately flagged as `FORGED_MILESTONE_TRAIL` because it lacks verified prerequisite coursework.
2. **Decentralized Storage & AES-256 Encryption (PRD Section 3B):**
   * Eliminates the single point of failure of centralized institutional databases.
   * Personal documents (PDFs, transcripts, land records) are encrypted at rest with **AES-256-GCM** before being pinned to **IPFS** via Pinata.
   * Only 32-byte cryptographic SHA-256 hashes and content CIDs are anchored on-chain.
3. **Holder Acceptance & Consent-Gated Access (PRD Section 5 & 8):**
   * **Holder Acceptance Flow:** Newly issued credentials route directly to the holder's wallet in a `PENDING` state. The holder reviews and formally **Accepts** or **Rejects** the credential.
   * **Time-Boxed Access Handshake:** Holders grant time-boxed decryption access (1 hr, 24 hr, 7 days) to verifiers, permanently audited on-chain.
4. **Structured Verification Presentation:**
   * Instant verification explicitly presents: **Credential Type**, **Credential Name**, **Issuer Name**, and **Holder Name** alongside cryptographic SHA-256 proofs and ledger transactions.

---

## Platform Architecture

![CredChain architecture showing the web client, API, identity, proof registry, storage and privacy boundary](assets/architecture.svg)

The web client supports issuer, holder and verifier workflows. The API handles file processing and connects to the proof registry and encrypted storage. Supabase provides identity and database services. The Supabase-only deployment option is described below.

### Two-Zone Privacy Architecture
* **Zone 1 (Public On-Chain Metadata):** Credential ID, SHA-256 Document Hash, Linked Parent Milestone ID, Issuer Address, Holder Address, Timestamp, Status (`ACTIVE`, `PENDING`, `REJECTED`, `REVOKED`).
* **Zone 2 (Private Off-Chain Payload):** Personal student details, grades, land boundaries, encrypted PDF blobs stored on IPFS.

---

## Project Structure

```
CredChain/
├── backend/              # Node.js, Express, TypeScript REST API
│   ├── src/controllers/  # Credential, Verification, File, and Access controllers
│   ├── src/services/     # BlockchainService, CryptoService, PinataService, SupabaseService
│   └── src/__tests__/    # Jest unit and integration test suite
├── blockchain/           # Smart contract workspace
│   ├── contracts/        # CredChain.sol (Progressive milestone registry)
│   ├── scripts/          # Amoy testnet deployment scripts
│   └── test/             # Hardhat smart contract test suite (16 tests)
├── frontend/             # React 18, Vite, TypeScript, Tailwind CSS
│   ├── src/pages/        # Dashboard, Issue, Wallet, Verify, Revoke, Explorer
│   ├── src/context/      # AuthContext (Role Switcher) & Web3Context
│   └── src/services/     # Typed API & Supabase integration services
├── supabase/             # PostgreSQL database migrations & demo seed data
├── docs/                 # Setup guide, deployment guide, Google OAuth guide
└── .env.example          # Environment variable template
```

---

## Quick Start

### 1. Prerequisites
* **Node.js**: v18.0.0 or higher
* **npm**: v9.0.0 or higher
* **MetaMask** (optional, for on-chain Web3 wallet interaction)

### 2. Install Dependencies
```bash
# Compile smart contracts
npm run compile:blockchain

# Install backend dependencies
cd backend && npm install

# Install frontend dependencies
cd ../frontend && npm install
cd ..
```

### 3. Environment Configuration
Copy `.env.example` to `.env` in the root (or `backend/.env` and `frontend/.env`):
```bash
cp .env.example .env
```
*(CredChain features a built-in in-memory simulation engine for zero-config offline demonstrations without needing live testnet gas or cloud API keys!)*

### 4. Run Test Suites
```bash
# Smart Contract Tests (16/16 passing)
cd blockchain && npm test

# Backend & Milestone Trail Tests (13/13 passing)
cd ../backend && npm test
cd ..
```

### 5. Start Development Servers
In separate terminal windows:
```bash
# Terminal 1: Backend API (port 5000)
npm run dev:backend

# Terminal 2: Frontend (port 5173)
npm run dev:frontend
```
Open **`http://localhost:5173`** in your browser.

### Supabase-only deployment

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in the Vercel frontend
project. The frontend uses Supabase by default and does not require an Express
server. Keep `VITE_USE_LEGACY_API` unset. Redeploy after changing these variables.

Apply the SQL files in `supabase/migrations` in filename order to a new project.
For an existing project with the institutions schema already applied, run
`20261226_supabase_institution_rpc.sql` in the Supabase SQL Editor before using
institution onboarding or approval. The migration restricts administrative
writes to the confirmed Supabase Auth account for the configured admin email.

### Credential email notifications

The `notify-credential-issued` Edge Function sends an SMTP notification after
the credential is saved. It requires the `20261227_credential_email_notifications.sql`
migration and the function deployment. Apply the migration in the Supabase SQL
Editor, then deploy the function to the same Supabase project.

Set the Edge Function secrets `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`,
`SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, and `CLIENT_URL`. The SMTP values can be
the same as those in `backend/.env`; keep them out of frontend variables and Git.
`CLIENT_URL` should be the public frontend origin. For example, with the
Supabase CLI linked to the project, run

```sh
supabase functions deploy notify-credential-issued
```

Redeploy the frontend after deploying the function. The issuance confirmation
shows whether the notification was accepted by SMTP and offers a retry on failure.
Previously issued credentials can be retried by their issuer through the function
while they are pending. SMTP acceptance does not guarantee inbox delivery.

### Email design previews

These previews use sample data. The HTML templates are available in [Credential issued](docs/email-templates/credential-issued.html) and [Verification request](docs/email-templates/verification-request.html). See the [email integration guide](docs/email-templates/README.md) for placeholders and action-link guidance.

| Credential issued | Verification request |
| --- | --- |
| ![Green credential issuance email with sign-in and accept action](assets/credential-issued.png) | ![Purple verification request email with grant and revoke actions](assets/verification-request.png) |

The revoke action applies when the verifier already has access. For a new request, hide it or offer a separate decline action. Confirm changes in the authenticated app after opening a review link.

---

## Live Demonstration Walkthrough

Use the top **Role Switcher** in the navbar to test all 4 personas. The page images below are illustrative mockups based on the walkthrough. They can be replaced with application screenshots when available:

### 1. Institutional Milestone & Final Issuance (`/issue`)

![Illustrative mockup of the Issue credential page](assets/issue.svg)

* Select **🏛️ Issuer (ABC Institute of Technology)**.
* Navigate to **Issue Credential** (`/issue`).
* Toggle between **Milestone Event** or **Final Degree Certificate**.
* Upload a document or use demo defaults. Click **Anchor & Issue on Polygon Amoy**.
* The credential is encrypted, hashed, anchored on-chain, and routed to the holder in `PENDING` state.

### 2. Holder Review & Acceptance (`/wallet`)

![Illustrative mockup of the Holder wallet page](assets/wallet.svg)

* Switch role to **👤 Holder (Rahul Kumar)**.
* In the wallet banner, notice the pending credential offer.
* Click **Accept** (or **Reject**). The credential transitions to `ACTIVE`, and on-chain history logs the acceptance.

### 3. Verification & Milestone Inspection (`/verify`)

![Illustrative mockup of the Verification page with milestone trail](assets/verify.svg)

* Switch role to **🔍 Verifier (XYZ Global Bank)**.
* Verify `BTECH-2026-001` or upload a document:
  * **Result:** Displays **✓ Valid Credential** with **Credential Type**, **Credential Name**, **Issuer**, and **Holder Name**.
  * Displays the unbroken **3-Tier Milestone Trail** (Semester 1–4 Grade Sheet ➔ Capstone ➔ Final Degree).

### 4. Forged Certificate Fail-Case (`BTECH-2026-FORGED`)
* In `/verify`, enter `BTECH-2026-FORGED`.
* **Result:** Flagged as **✕ Forged Credential (Broken Milestone Trail)**. Proves that even if a paper certificate is visually authentic, it cannot forge an unbroken on-chain learning trail.

### 5. Revocation Flow (`/revoke`)

![Illustrative mockup of the Credential revocation page](assets/revoke.svg)

* As Issuer, revoke any active credential with an official reason.
* Verifying the credential immediately flags it as **✕ Revoked**.

### Explorer

The frontend also includes an explorer for inspecting proof records. The illustration shows the intended view at a high level.

![Illustrative ledger explorer page](assets/explorer.svg)

---

## Smart Contract Specification (`CredChain.sol`)

* **Network**: Polygon Amoy Testnet (Chain ID: 80002)
* **Key Methods**:
  * `issueCredential(...)` / `issueProgressiveCredential(...)`
  * `verifyCredential(...)` & `verifyMilestoneTrail(...)`
  * `revokeCredential(string credentialId, string reason)`
  * `grantTimeboxedAccess(string credentialId, address verifier, uint256 durationSeconds)`
  * `revokeAccess(string credentialId, address verifier)`

---

## Security & Privacy

* **Strictly Zero PII On-Chain**: No student names, personal identifiers, or unencrypted documents are stored on the public ledger.
* **Environment Protection**: All service secrets, private keys, and API tokens are server-side only and excluded from version control via multi-tier `.gitignore` policies.
* **Consent Gating**: All document decryption requires cryptographic holder consent with automatic time-based expiry.

---

## Contributors & SIH 2026 Team

* **Project:** CredChain
* **Problem Statement:** PS 26194 (Student Innovation — Distributed Ledger Technology)
* **Theme:** Blockchain & Cybersecurity
* **Contributors:** Mohammed Shadab Hussain, Manideep Teja, Syed Riyan Uddin, B.Abhilash, K.Keerthana, D.Rupa Laxmi.
