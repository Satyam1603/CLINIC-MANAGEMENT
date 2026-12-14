# THORAT'S MULTISPECIALITY CLINIC — Automated OPD, Ward & Multi-Hospital Platform

A two-part clinical automation system designed for hospitals and clinics:

1. **Multi-Clinic Portal (`/` & `/<clinic-slug>`)** — A zero-server-required browser-first OPD booking, live queue telemetry, WhatsApp/SMS dispatch, PDF generation, inpatient ward (`Admit` / `ICU` / `Critical`) management, and 12:00 AM Excel settlement application.
2. **Owner Hospital Network Monitor (`owner-monitor-tool/`)** — A separate, private Node.js + React monitoring application where the network owner logs in with private credentials and connects any registered hospital using its **Unique Hospital Token** to inspect all doctors and patients in real time.

---

## Architecture Overview

```text
┌──────────────────────────────────────────────────────────────────────────┐
│                        Clinic Portal (React + Vite)                      │
│  /                 -> Hospital Portal Gateway (Login & Register Clinic)  │
│  /thoratclinic     -> Isolated THORAT'S MULTISPECIALITY CLINIC Portal    │
│  /<custom-slug>    -> Isolated Portal for Any Newly Registered Clinic    │
│                                                                          │
│  • Local persistence per clinic (localStorage + BroadcastChannel sync)   │
│  • Generates Unique Hospital Token + Shareable /<slug> link on signup    │
│  • Client-side PDFs (Booking Pass, Invoice, Rx + Photo, Follow-up)       │
│  • Midnight (12:00 AM) .xlsx Excel workbook export + WhatsApp summary    │
└───────────────────────────────────┬──────────────────────────────────────┘
                                    │ POST /api/clinics/register & /api/sync
                                    ▼
┌──────────────────────────────────────────────────────────────────────────┐
│                 Owner Hospital Monitor (owner-monitor-tool/)             │
│  Node.js HTTP Server (port 4100) + React Dashboard                       │
│  • Private owner-only login (owner-config.json)                          │
│  • Add hospitals by Unique Hospital Token                                │
│  • View doctors, OPD queue, Admit/ICU/Critical stays, Dx, notes & bills  │
└──────────────────────────────────────────────────────────────────────────┘
```

---

## Core Features

### 1. Multi-Clinic Gateway & Isolated Clinic Links
- **Hospital Portal Gateway (`/`)**: Sign in to an existing clinic or register a new hospital (`HospitalPortalGateway`).
- **Dedicated Shareable URLs (`/<slug>`)**: Each clinic gets its own isolated URL (for example, `/thoratclinic` or `/citycare`) and its own separate `localStorage` namespace (`thorat_clinic_tenant_<slug>_v1`), doctors, patients, and credentials.
- **Unique Hospital Token**: Generated automatically upon hospital registration (e.g., `THORAT-8421-HOSP`) so the owner can link that hospital in the Owner Monitor Tool.

### 2. Patient Portal
- **Live Doctor Availability & Queue Board**: Shows doctor availability status (`Available Now`, `In Consultation`, `Short Break`, `Emergency Hold`, `Off Duty`), current token number, waiting count, and dynamically calculated wait times.
- **Lobby Queue Privacy**: Public queue displays **Token**, **Patient Name**, and **Consulting Doctor** only—diagnosis, prescriptions, and bills stay hidden behind registered phone verification (**Verify & Unlock**).
- **Duplicate Registration Guard & Global Unique Tokens**: Daily token numbers are globally unique across all doctors, and a contact number with an active appointment cannot register for another doctor simultaneously.
- **Instant Booking Confirmation**: Captures an optional **Patient Note for Doctor**, auto-downloads the **Appointment Pass PDF**, and provides one-click **WhatsApp (`wa.me` or Cloud Webhook)** and **SMS (`sms:`)** notifications.
- **Post-Visit PDFs & Follow-up Scheduling**: Patients can download **Booking PDF**, **Invoice PDF**, **Prescription PDF** (with embedded Rx photo if uploaded), and **Follow-up PDF**, and can set or reschedule their follow-up date and time.

### 3. Doctor Admin Console
- **Doctor Roster & Walk-in Registration**: Sign in with Clinic Admin PIN or Hospital Password; add new doctors (`+ Add Doctor`) or register offline walk-in patients (`+ Offline Patient`).
- **Non-Blocking Queue Holds**: Mark absent/late patients as **Mark Late** or **Review Later** so they move to a hold tray without blocking waiting patients, and resume them anytime.
- **Consultation Workbench**: Record vitals, diagnosis, clinical notes, structured prescriptions, optional **Prescription Photo Upload** (compressed and embedded in PDF & Excel), itemized billing, and follow-up date/time.
- **Direct Post-Visit Dispatch**: Clicking **Complete & Send Rx to `<phone>`** finalizes the visit and sends prescription, diagnosis, invoice, and follow-up details directly to the patient's booking number.
- **Multi-Day Inpatient Wards**: Move patients into **`Admit`**, **`ICU`**, or **`Critical`** with **Date**, **Time**, **Day**, ward/bed, and monitoring notes, tracked in the dedicated **Admit / ICU / Critical Wards** tab.
- **12:00 AM Rollover & Excel Export**: Automatically triggers after midnight (or manually via **Export Excel (.xlsx)** / **Send EOD Excel + WhatsApp Now**) to generate a 3-sheet `.xlsx` workbook (`Patient Ledger`, `Daily Summary`, `Prescription Photos`) and compose the Doctor's WhatsApp report.

### 4. Separate Owner Monitor Tool (`owner-monitor-tool/`)
- Protected by private Owner credentials in `owner-monitor-tool/owner-config.json`.
- Connect multiple registered hospitals by entering their **Unique Hospital Token** to inspect every doctor, patient, stay category, diagnosis, note, and billed revenue in one dashboard.

---

## Project Structure

```text
Clinic_Management/
├── index.html                        # Clinic Portal HTML entry
├── package.json                      # Clinic Portal dependencies & scripts
├── vite.config.ts                    # Vite config (ignores owner-monitor-tool/data)
├── Dockerfile                        # Multi-stage Nginx container for Clinic Portal
├── nginx.conf                        # SPA fallback routing for /<clinic-slug>
├── docker-compose.yml                # Runs Clinic Portal + Owner Monitor together
├── k8s/
│   ├── clinic-portal.yaml            # Namespace, Deployment & Service (Clinic Portal)
│   ├── owner-monitor.yaml            # PVC, Secret, Deployment & Service (Owner Tool)
│   └── ingress.yaml                  # NGINX Ingress routing rules
├── src/
│   ├── App.tsx                       # Slug router, clinic workspace & footer
│   ├── data/seedData.ts              # Default THORAT'S MULTISPECIALITY CLINIC seed
│   ├── types/clinic.ts               # TypeScript domain models
│   ├── utils/
│   │   ├── clinicStore.ts            # Multi-tenant storage, queue math & sync
│   │   ├── pdfGenerator.ts           # Booking, Invoice, Prescription & Follow-up PDFs
│   │   └── whatsappAndExcel.ts       # WhatsApp/SMS formatters & 3-sheet .xlsx export
│   └── components/
│       ├── HospitalPortalGateway.tsx # Root `/` Hospital Login & Registration
│       ├── PatientPortal.tsx         # Booking, Lobby Queue, Phone Lock & PDFs
│       ├── DoctorLogin.tsx           # Doctor Admin authentication
│       ├── DoctorConsole.tsx         # Queue, Workbench, Wards, Ledger & 12 AM Settings
│       ├── DoctorModals.tsx          # Add Doctor, Walk-in Patient & Admit/ICU modals
│       └── StatusBadges.tsx          # Doctor, Appointment & Inpatient badges
└── owner-monitor-tool/
    ├── package.json                  # Owner Tool dependencies & scripts
    ├── server.mjs                    # Node.js API + static server (port 4100)
    ├── owner-config.json             # Private Owner login credentials
    ├── Dockerfile                    # Container image for Owner Monitor Tool
    └── src/App.tsx                   # Owner Login & Multi-Hospital Dashboard
```

---

## Default Seeded Credentials & URLs

- **Default Clinic Link**: `/thoratclinic`
  - **Clinic Name**: `THORAT'S MULTISPECIALITY CLINIC`
  - **Unique Hospital Token**: `THORAT-8421-HOSP`
  - **Hospital Login**: `thoratclinic` / `ThoratClinic@2026`
  - **Doctor Admin PIN**: `2026`
- **Owner Monitor Tool (`http://127.0.0.1:4100/`)**:
  - **Owner Username**: `thorat_owner`
  - **Owner Password**: `ThoratOwner@2026` *(change in `owner-monitor-tool/owner-config.json` before production deployment)*

---

## Running Locally (Development)

### Prerequisites
- Node.js `>= 20` (tested on Node `v24.20.0`) and `npm`

### 1. Install Dependencies & Build Owner UI
```bash
# Root Clinic Portal
npm install

# Separate Owner Monitor Tool
npm --prefix owner-monitor-tool install
npm --prefix owner-monitor-tool run build
```

### 2. Start Both Applications
Open two terminals:

**Terminal 1 — Owner Monitor Tool (API + UI on port `4100`)**
```bash
node owner-monitor-tool/server.mjs
```

**Terminal 2 — Clinic Portal (Vite Dev Server on port `5173`)**
```bash
npm run dev
```

Access:
- **Hospital Portal Gateway**: `http://127.0.0.1:5173/`
- **Thorat Clinic Portal**: `http://127.0.0.1:5173/thoratclinic`
- **Owner Monitor Tool**: `http://127.0.0.1:4100/`

> **Note:** On a production domain or different host/port, update **Owner Monitor Tool Sync URL** inside **Doctor Admin → 12 AM WhatsApp & Clinic Settings** to match your reachable Owner Monitor `/api/sync` endpoint.

---

## Deploying with Docker

### Option A: Docker Compose (Recommended for Single Host / VM)
Build and launch both services together:

```bash
docker compose up -d --build
```

- **Clinic Portal**: `http://localhost:8080` (and `http://localhost:8080/thoratclinic`)
- **Owner Monitor Tool**: `http://localhost:4100`
- Owner data persists in the `owner_monitor_data` Docker volume (`/app/data/store.json`).

To stop:
```bash
docker compose down
```

### Option B: Build & Run Individual Images
```bash
# Build Clinic Portal image
docker build -t thorat-clinic-portal:latest .

# Build Owner Monitor Tool image
docker build -t thorat-owner-monitor:latest ./owner-monitor-tool

# Run Owner Monitor with persistent data directory
docker run -d --name thorat-owner-monitor -p 4100:4100 \
  -v owner_monitor_data:/app/data thorat-owner-monitor:latest

# Run Clinic Portal
docker run -d --name thorat-clinic-portal -p 8080:80 thorat-clinic-portal:latest
```

---

## Deploying with Kubernetes

Manifests are provided under [`k8s/`](k8s/):
- [`k8s/clinic-portal.yaml`](k8s/clinic-portal.yaml) — `thorat-clinic` namespace, 2-replica `clinic-portal` Deployment + ClusterIP Service.
- [`k8s/owner-monitor.yaml`](k8s/owner-monitor.yaml) — `owner-monitor-pvc` (1Gi PersistentVolumeClaim for `/app/data`), `owner-monitor-config` Secret, `owner-monitor` Deployment + Service.
- [`k8s/ingress.yaml`](k8s/ingress.yaml) — NGINX Ingress routing `clinic.example.com` and `owner.example.com`.

### 1. Build / Push Container Images
If using a remote registry (Docker Hub, GHCR, ECR, GCR), tag and push both images and update the `image:` fields in `k8s/clinic-portal.yaml` and `k8s/owner-monitor.yaml`. For local clusters:
- **Minikube**:
  ```bash
  eval $(minikube docker-env)
  docker build -t thorat-clinic-portal:latest .
  docker build -t thorat-owner-monitor:latest ./owner-monitor-tool
  ```
- **Kind**:
  ```bash
  docker build -t thorat-clinic-portal:latest .
  docker build -t thorat-owner-monitor:latest ./owner-monitor-tool
  kind load docker-image thorat-clinic-portal:latest thorat-owner-monitor:latest
  ```

### 2. Update Secrets & Ingress Hosts
1. Edit [`k8s/owner-monitor.yaml`](k8s/owner-monitor.yaml) and change `ownerUsername` / `ownerPassword` in `owner-monitor-config` Secret.
2. Edit [`k8s/ingress.yaml`](k8s/ingress.yaml) and replace `clinic.example.com` and `owner.example.com` with your real domains (and configure TLS/cert-manager if serving HTTPS).

### 3. Apply Manifests & Verify
```bash
kubectl apply -f k8s/clinic-portal.yaml
kubectl apply -f k8s/owner-monitor.yaml
kubectl apply -f k8s/ingress.yaml

# Check rollout & pods
kubectl -n thorat-clinic get pods,svc,pvc,ingress
```

### 4. Quick Port-Forward Test (Without Ingress DNS)
```bash
kubectl -n thorat-clinic port-forward svc/clinic-portal 8080:80
kubectl -n thorat-clinic port-forward svc/owner-monitor 4100:4100
```
Then open `http://localhost:8080` and `http://localhost:4100`.
