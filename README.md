# Clinic Management Microservices (`OWNER`, `PATIENT`, `DOCTOR`)

This project is structured as **three independent microservice folders**, each with its own `package.json`, TypeScript/Vite configuration, `.env.example`, `Dockerfile`, and source code:

1. **`DOCTOR/` (port `5173`)** — Isolated Hospital Portal Gateway (`/`) and Per-Doctor Clinical Portal (`/<clinic-slug>`). Each doctor logs in with their own Login ID & Password and sees only their own patients, queue, wards, billing, and EOD exports (other doctors' details remain hidden except their contact number and live note).
2. **`PATIENT/` (port `5175`)** — Standalone Patient Portal. On startup, asks only for **Patient Full Name** and **Mobile Number** (plus clinic code if not in URL) and opens the Patient Portal directly—zero Doctor Portal visibility or access.
3. **`OWNER/` (port `4100`)** — Private Owner Admin Portal & Sync Backend (`server.mjs`). Newly registered hospitals' **Unique Hospital Tokens** appear automatically in the Owner Admin Portal upon registration.

---

## Project Structure

```text
Clinic_Management/
├── docker-compose.yml              # Orchestrates OWNER, DOCTOR, and PATIENT services
├── k8s/                            # Kubernetes manifests for all 3 microservices
├── DOCTOR/                         # Hospital Gateway & Doctor Portal microservice
│   ├── package.json
│   ├── vite.config.ts
│   ├── tsconfig.json / tsconfig.app.json
│   ├── .env.example
│   ├── Dockerfile & nginx.conf
│   ├── index.html
│   └── src/
├── PATIENT/                        # Standalone Patient Portal microservice
│   ├── package.json
│   ├── vite.config.ts
│   ├── tsconfig.json / tsconfig.app.json
│   ├── .env.example
│   ├── Dockerfile & nginx.conf
│   ├── index.html
│   └── src/
└── OWNER/                          # Owner Admin Portal & API Backend microservice
    ├── package.json
    ├── vite.config.ts
    ├── tsconfig.json / tsconfig.app.json
    ├── .env.example
    ├── owner-config.json
    ├── server.mjs
    ├── Dockerfile
    ├── index.html
    └── src/
```

---

## Running Each Microservice Independently

### 1. Install Dependencies & Build
```bash
npm --prefix OWNER install
npm --prefix OWNER run build

npm --prefix DOCTOR install
npm --prefix PATIENT install
```

### 2. Start Each Microservice (3 Terminals)

**Terminal 1 — `OWNER` (API + Admin UI on port `4100`)**
```bash
cd OWNER
node server.mjs
```

**Terminal 2 — `DOCTOR` (Gateway + Doctor Portal on port `5173`)**
```bash
cd DOCTOR
npm run dev
```

**Terminal 3 — `PATIENT` (Patient Startup & Portal on port `5175`)**
```bash
cd PATIENT
npm run dev
```

Access:
- **Owner Admin Portal**: `http://127.0.0.1:4100/`
- **Hospital Gateway & Doctor Portal**: `http://127.0.0.1:5173/` (and `/thoratclinic`)
- **Patient Portal Startup**: `http://127.0.0.1:5175/` (and `/thoratclinic`)

### Or Run All Three with Docker Compose
```bash
docker compose up -d --build
```
