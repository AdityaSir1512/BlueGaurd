# BlueGuard: AI-Powered Floating Marine Litter Detection and Monitoring System

BlueGuard is a web-based marine pollution platform for detecting floating litter
on seawater surfaces, collecting geo-tagged user reports, enabling
administrator verification, and displaying verified incidents through a
public map and analytics dashboard.

This README describes the implementation currently present in the repository as
of 2026-11-22. Features described as planned or pending are not represented as
working application capabilities.

## Project scope

### In scope

- Floating marine litter observed on seawater surfaces
- Seawater image upload and review
- AI-assisted object detection and predicted litter classes
- Geo-tagged citizen reports
- Authentication and role-based access
- Administrator approval and moderation
- Public Leaflet map of verified reports
- Recharts-capable analytics dashboard for verified data
- Awareness and marine data views

### Out of scope

- Beach or shoreline litter
- Underwater litter
- Mobile applications as a replacement for or separate primary web scope
- Predictive forecasting presented as a validated environmental forecast
- Claims of guaranteed or fully verified AI detections

BlueGuard reports are not automatically considered verified because an AI model
suggested a class. Every AI confidence score must remain an unverified
suggestion until an administrator has reviewed the evidence and approved the
report.

## System workflow

```text
User
  -> upload seawater image in React/Vite
  -> Node/Express authentication and upload API
  -> Python AI inference service
  -> YOLO bounding boxes, classes, and confidence scores
  -> user reviews suggestions and adds description + coordinates
  -> MongoDB Atlas stores the pending GeoJSON report
  -> admin approves, rejects, requests corrections, or resolves
  -> verified/resolved report appears on the public map
  -> verified data is summarized in the analytics dashboard
```

The current repository implements much of this chain, but the real YOLO model
is not yet implemented. The Python service currently returns an explicit
`unavailable` response and no predictions or confidence values.

## AI model and datasets

The intended production AI implementation is object detection using a pretrained
YOLO model implemented in PyTorch, trained on Google Colab GPUs, and served
through a Python HTTP inference service.

The planned dual-dataset configuration is:

1. **Floating Marine Litter (FML) Dataset**
   - Source: SEANOE
   - DOI: `10.17882/106148`
2. **TACO (Trash Annotations in Context) Dataset**
   - TACO classes must be inspected, filtered, license-checked, and mapped only
     to verified floating-litter concepts before training or inference.
   - TACO records that describe beach litter, unrelated waste, or non-floating
     contexts must not be assumed to match the BlueGuard scope.

Model classes must strictly correspond to reviewed and documented annotations
from FML and the approved TACO subset. Class mappings, licenses, exclusions,
model version, dataset revision, and evaluation results should be recorded in
the AI training package before deployment.

AI output fields:

```text
bounding boxes
predicted class
confidence score
model version
```

AI results are suggestions, not evidence. User confirmation and administrator
verification remain mandatory moderator-controlled steps.

## Technology stack

| Layer | Technology | Repository status |
|---|---|---|
| Web frontend | React 19, Vite 7, TypeScript 5.8, CSS | Implemented and builds |
| Maps | Leaflet and React Leaflet | Implemented |
| Charts | Recharts dependency; current analytics UI uses textual cards | Dependency present; chart integration pending |
| Backend | Node.js, Express 5, TypeScript | Implemented and builds |
| Authentication | bcryptjs, JWT | Implemented |
| Database | MongoDB/Mongoose; MongoDB Atlas target | Implemented with GeoJSON and 2dsphere support |
| AI service | Python, planned YOLO/PyTorch | HTTP interface only; model unavailable |
| Image uploads | Multer; local disk for development, Cloudflare R2 for production | R2 integration configured |
| Historical geodata | Python/geopandas tooling | Implemented for EEA data preparation |
| Mobile | Expo/React Native | Separate prototype; not required for core web scope |

Deployment targets:

- Frontend: Vercel
- Backend: Render
- AI service: cloud Python hosting
- Database: MongoDB Atlas
- Images: Cloudflare R2

## Architecture

```text
+---------------------+       +-----------------------------+
| React/Vite frontend | ----> | Node/Express REST backend  |
| Leaflet/Recharts    |       | Auth, reports, uploads,    |
|                     |       | moderation, analytics      |
+----------+----------+       +------+----------------+------+
           |                         |                |
           |                         | image URL      | MongoDB
           |                         v                v
           |                  +-------------+  +----------------+
           |                  | Python AI   |  | MongoDB Atlas  |
           |                  | YOLO stub   |  | GeoJSON Points |
           |                  +-------------+  +----------------+
           v
     Public browser
```

The backend stores pollution report locations as:

```json
{
  "type": "Point",
  "coordinates": [longitude, latitude]
}
```

The Mongoose report model creates a `2dsphere` index on `location`.

## Repository structure

```text
BlueGuard/
├── README.md
├── UPDATEREADME.md
├── package.json
├── ai/
│   ├── README.md
│   ├── .env.example
│   ├── service.py
│   └── __pycache__/                   # generated local artifact
├── backend/
│   ├── .env.example
│   ├── package.json
│   ├── requirements-geo.txt
│   ├── tsconfig.json
│   ├── Biodiveristy.json
│   ├── data/
│   │   └── eea-marine-litter/
│   │       └── eea_v_3035_100_k_marine-litter_p_2010-2021_v01_r00/
│   ├── dist/                          # generated TypeScript build output
│   ├── models/                        # legacy/duplicate generated JS/TS sources
│   ├── routes/                        # legacy/duplicate route sources
│   ├── scripts/
│   │   ├── importBiodiversity.js
│   │   ├── importEeaHistorical.js
│   │   ├── prepareEeaHistorical.py
│   │   ├── promoteAdmin.js
│   │   └── importData.js              # legacy/destructive import script
│   ├── src/
│   │   ├── app.ts
│   │   ├── index.ts
│   │   ├── middleware/
│   │   ├── models/
│   │   └── routes/
│   ├── test/
│   └── uploads/
├── frontend/
│   ├── .env.example
│   ├── package.json
│   ├── vite.config.ts
│   ├── eslint.config.js
│   └── src/
│       ├── App.tsx
│       ├── components/
│       └── pages/
├── mobile/
│   ├── App.tsx
│   ├── app.json
│   ├── package.json
│   └── .env.example
└── docs/
    ├── ARCHITECTURE.md
    ├── DATABASE_DATA_REQUIREMENTS.md
    ├── DATABASE_SCHEMA.md
    ├── DEVELOPMENT_PLAN.md
    ├── HISTORICAL_DATA_RESEARCH.md
    ├── INFRASTRUCTURE_SETUP.md
    └── REPOSITORY_AUDIT.md
```

The active backend implementation is in `backend/src`. The top-level
`backend/models` and `backend/routes` directories contain legacy or duplicate
generated sources and should not be treated as the primary implementation.

## Implementation status checklist

| Module | Status | Current implementation |
|---|---|---|
| Project shell and navigation | **Done** | React/Vite app with overview and feature pages |
| Authentication | **Done** | Register, login, `/me`, bcrypt password hashing, JWT, and auth middleware |
| Role-based access | **Done** | `USER`/`ADMIN` model and protected admin endpoints |
| Image upload | **In progress** | Local Multer upload for development; Cloudflare R2 integration for production (JPEG/PNG/WebP, maximum 5 MB) |
| AI detection | **Pending** | Backend proxy and Python HTTP interface exist, but no YOLO/PyTorch model or prediction |
| Geo-tagged reporting | **Done** | GeoJSON `Point`, `[longitude, latitude]`, validation, and report status lifecycle |
| Report editing | **In progress** | Owners can patch pending reports; UI coverage is limited |
| Admin verification | **In progress** | Verify/reject API and UI are present; resolve API exists, UI action and request-corrections status are pending |
| Interactive public map | **Done** | Leaflet map shows verified/resolved reports only |
| Analytics dashboard | **In progress** | Statistics and 0.1-degree hotspots are served; Recharts chart integration is pending |
| Awareness content | **Done** | Public cited awareness content endpoint and page |
| Historical marine litter data | **Done** | EEA import/preparation, model, API, and frontend page exist |
| Biodiversity data | **In progress** | Model/import/API/page exist; production data population and protection require review |
| Prototype risk estimate | **In progress** | Explicit heuristic endpoint/page exist; not a validated scientific prediction |
| Mobile app | **In progress** | Separate Expo prototype provides auth, evidence selection, GPS, reporting, and map features |
| Cloud deployment | **In progress** | Vercel/Render configuration exists; provider resources and private environment values are still required |

Supported report moderation states:

```text
PENDING -> VERIFIED
PENDING -> REJECTED
VERIFIED -> RESOLVED
```

The requested admin workflow includes **Request Corrections**. It is not
implemented as a dedicated status or API action in the current code; pending
reports can only be edited by their owner through the report PATCH route.

## Core data models

### Pollution report

Primary fields include:

- `userId`
- `imageUrl`
- `pollutionType`
- `userConfirmedType`
- `aiPrediction`
- `aiConfidence`
- `aiModelVersion`
- `severity`
- `description`
- `location`
- `status`
- `source`
- `verifiedBy`
- `verifiedAt`
- `moderationNote`

Only `VERIFIED` and `RESOLVED` reports are returned by public report and map
endpoints. Analytics currently aggregates those statuses.

### Authentication

The user model stores a bcrypt password hash and a `USER` or `ADMIN` role.
Protected routes require a bearer JWT.

## API overview

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/health` | Public | Backend health |
| POST | `/api/auth/register` | Public | Register account |
| POST | `/api/auth/login` | Public | Login |
| GET | `/api/auth/me` | Authenticated | Current user |
| POST | `/api/uploads` | Authenticated | Upload local development image |
| POST | `/api/ai/classify` | Authenticated | Proxy image to AI service |
| GET | `/api/reports` | Public | Verified/resolved reports |
| GET | `/api/reports/map` | Public | Public verified map records |
| POST | `/api/reports` | Authenticated | Create pending report |
| GET | `/api/reports/my` | Authenticated | Current user's reports |
| PATCH | `/api/reports/:id` | Report owner | Edit pending report |
| GET | `/api/admin/reports` | Admin | List reports, optionally by status |
| PATCH | `/api/admin/reports/:id/verify` | Admin | Verify pending report |
| PATCH | `/api/admin/reports/:id/reject` | Admin | Reject pending report |
| PATCH | `/api/admin/reports/:id/resolve` | Admin | Resolve verified report |
| GET | `/api/statistics` | Public | Verified report breakdown |
| GET | `/api/hotspots` | Public | Verified 0.1-degree hotspot grid |
| GET | `/api/biodiversity` | Public | Biodiversity records |
| GET | `/api/historical` | Public | Historical marine litter assessments |
| GET | `/api/risk` | Public | Prototype risk estimate |

## Local setup

Prerequisites:

- Node.js 20+ and npm
- MongoDB Atlas or a local MongoDB instance
- Python 3 for the AI service
- Optional Python `geopandas` environment for historical geodata scripts

Install workspace dependencies:

```bash
npm run install:all
```

### Backend environment

Copy the example:

```bash
cp backend/.env.example backend/.env
```

Set at least:

```text
MONGODB_URI=<MongoDB Atlas or local MongoDB URI>
JWT_SECRET=<long random secret>
PORT=5001
CORS_ORIGIN=http://localhost:5173
AI_SERVICE_URL=http://localhost:8000
```

Run:

```bash
npm run dev:backend
```

Build and start:

```bash
npm run build:backend
npm run start:backend
```

### Frontend environment

Copy the example:

```bash
cp frontend/.env.example frontend/.env
```

Run:

```bash
npm run dev:frontend
```

Build and preview:

```bash
npm run build:frontend
npm run start:frontend
```

The web is configured with `VITE_API_URL=http://localhost:5001` by default.

### Python AI service

No third-party Python packages are required for the current stub. It is run
with the standard-library HTTP implementation:

```bash
cd ai
python3 service.py
```

The service listens on `http://localhost:8000` by default. Health and
classification endpoints are available, but classification remains unavailable
until a trained YOLO model is configured.

When a real model is added, install project-specific PyTorch/Ultralytics
dependencies explicitly and use `MODEL_PATH` or a documented model registry
identifier. The repository does not currently contain `requirements.txt` or a
PyTorch/Ultralytics lock file under `ai/`.

## Cloud deployment

Deployment configuration targets Vercel for the frontend and Render for the
backend. The Render Blueprint is in `render.yaml`; the Vercel SPA rewrite is in
`frontend/vercel.json`. These files do not create or deploy cloud resources.

1. Configure the MongoDB Atlas database user and restrict network access to the
   Render service's outbound IP addresses. Do not use a catch-all network rule
   for production.
2. Create a Cloudflare R2 bucket and a bucket-scoped API token. Configure
   public reads through a custom domain. Report evidence is publicly accessible
   in this app, so objects served by the configured R2 domain are public too.
3. Connect the repository to Render and deploy its Blueprint. Set
   `MONGODB_URI`, `CORS_ORIGIN`, `FRONTEND_URL`, and all `R2_*` values in
   Render's private environment settings. Keep R2 credentials out of Git.
4. Create a Vercel project with `frontend/` as its root directory. Set
   `VITE_API_URL` to the Render API origin, then set the exact Vercel site
   origin in Render's `CORS_ORIGIN` and `FRONTEND_URL`.
5. Select an always-on Render instance plan suitable for production after
   reviewing current provider pricing. Do not put secrets in `VITE_*` values.

Production image uploads fail explicitly if R2 is missing; the API does not
fall back to ephemeral local disk. The Python AI service remains unavailable
until a real model is deployed. Configure Atlas and R2 before publishing.

### Historical geodata tooling

The backend geodata Python requirements are:

```text
geopandas>=1.1,<2
```

Install and prepare the EEA source data:

```bash
python3 -m pip install -r backend/requirements-geo.txt
python3 backend/scripts/prepareEeaHistorical.py
```

Import prepared biodiversity or historical data:

```bash
npm run import:biodiversity --prefix backend
npm run import:eea-historical --prefix backend
```

Promote an existing registered account to administrator:

```bash
npm run admin:promote --prefix backend -- user@example.com
```

### Mobile prototype

The mobile directory is a separate Expo prototype and not part of the required
web scope:

```bash
npm run dev:mobile
npm --prefix mobile run typecheck
```

## Validation status

Verified repository checks:

```text
Backend build:      passes
Frontend build:     passes
Mobile typecheck:   passes
Backend tests:      9 pass
Python syntax:      passes
```

The frontend lint command currently fails before linting because of an ESLint
configuration error in `frontend/eslint.config.js`.

There are no visible model tests, dataset quality checks, AI inference tests,
frontend component tests, mobile behavior tests, or end-to-end tests.

## Known gaps and limitations

- No trained BlueGuard YOLO model, FML/TACO training files, or model weights
- No verified FML or TACO class mapping in the application
- No Recharts rendering in the current analytics page
- No request-corrections moderation state or action
- Local image storage is development-only; production requires R2 and a
  reviewed image retention/lifecycle policy
- Deployment configuration exists, but cloud resources and CI are not
  provisioned
- Admin UI displays pending reports and supports verify/reject; resolve is
  API-only
- The report owner PATCH route is less explicit than report creation validation
- Historical and biodiversity modules are supplementary and should not be
  conflated with floating-litter detection
- The prototype risk score is heuristic and not scientifically validated
- Existing environment examples include public client URLs only; private secrets
  must never be committed

## Security and data handling

- Hash passwords with bcrypt before storing them
- Keep `JWT_SECRET` private and rotate it when compromised
- Restrict the MongoDB URI, storage credentials, and model credentials
- Use HTTPS and restricted CORS origins in deployment
- Validate image extensions and MIME types, and consider image magic-byte
  validation and malware scanning before production
- Store images in private or controlled object storage with signed URLs
- Keep public API payloads free of private user identities and moderation notes
- Log moderation decisions and model versions for auditability
- Require administrator review even if a model returns high confidence
