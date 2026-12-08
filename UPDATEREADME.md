# BlueGuard Milestone 2 Technical Audit

Audit date: 2026-11-23

This document is an up-to-date repository assessment for the Milestone 2
presentation. It reflects implemented source code, checked-in datasets,
current models, and verified local runtime behavior.

## 1. System Requirements and Scope

### Problem statement

BlueGuard provides one web platform for:

- Citizen capture of marine-pollution or shoreline evidence.
- Geo-tagged pollution reporting.
- YOLO-assisted litter detection.
- Administrator verification.
- Public map visualization of active reports.
- Historical EEA marine-litter context.
- Verified-report statistics and a prototype risk estimate.

### Functional requirements

- Citizen/guest image capture or upload.
- Browser camera support and GPS coordinates.
- Manual latitude/longitude entry.
- Marine water, beach, and shoreline environment selection.
- Local or public image URL support.
- Automatic AI classification after upload.
- Advisory bounding boxes and confidence display.
- Administrator verification, rejection, and resolution.
- Public and authenticated account flows.
- Password reset by email.
- Profile editing and submitted-report history.
- Searchable Leaflet map with BlueGuard reports, EEA polygons, and a 25 km
  searched-area radius.
- Awareness information with cited sources.
- Historical EEA data viewing.
- Heuristic location risk assessment.

### Non-functional requirements

- Responsive React/Vite web interface.
- Express REST API.
- MongoDB/Mongoose persistence.
- JWT authentication with bcrypt password hashing.
- Helmet security headers.
- CORS and authentication rate limiting.
- JPEG/PNG/WebP upload validation.
- 5 MB image upload limit.
- 1 MB JSON request limit.
- GeoJSON coordinate validation.
- Local image storage for development.
- AI inference isolated in a Python HTTP service.
- Human moderation remains independent from AI confidence.

### Documented scope

The root README scope includes:

- Floating marine litter observed on seawater surfaces.
- Geo-tagged citizen reports.
- AI-assisted detection.
- Administrator verification.
- Public Leaflet map.
- Verified-report analytics.

### Explicit boundaries

- Beach and shoreline detection are outside the original README scope.
- Underwater litter is excluded.
- Mobile application development is not the primary web scope.
- Predictive forecasting is excluded.
- AI detections are advisory, not guaranteed verification.
- The current interface additionally lets users label beach or shoreline
  reports, but the current model is not beach-specialized.

Several documents describe plans or a Phase-0/audited architecture rather than
the final implementation. These differences are identified in the remaining-work
section.

## 2. Frontend

### Active entry and authentication

- `frontend/src/main.tsx` renders `frontend/src/App.tsx`.
- The application starts with a branded splash screen.
- The welcome state provides:
  - Sign in.
  - Register.
  - Forgot password.
  - Continue as guest.
- Registration, login, profile, and password-reset UI use the Express API.
- JWT: `blueguard_access_token`.
- Guest state: `blueguard_guest`.
- Role state: `blueguard_user_role`.
- The admin tab is shown only for a local role of `ADMIN`.

### Active navigation views

| Page | Implementation |
|---|---|
| Overview | Ocean-themed dashboard and workflow summary |
| Report Pollution | Camera/upload, URL, AI preview, environment, severity, description, GPS/coordinates |
| Pollution Map | Leaflet reports, EEA polygons, area search, 25 km radius |
| Analytics | Verified-report metrics, type/severity/status/month summaries, hotspot methodology |
| Admin Review | Role-protected status tabs and report moderation |
| Awareness | Full-width cited awareness and conservation page |
| Historical Data | EEA 2010–2021 assessment summaries |
| Potential Risk | Latitude/longitude heuristic risk estimate |
| Profile | Account editing and submitted report history |

The active biodiversity page is removed from navigation. Legacy ocean, fisheries,
climate, socioeconomic, and biodiversity files remain in the workspace but are
not active navigation views.

### Report flow

`frontend/src/pages/ReportPollutionPage.tsx` implements:

- Camera capture with `capture="environment"` or file selection.
- JPEG, PNG, and WebP file input.
- Immediate upload to `POST /api/uploads`.
- Live `POST /api/ai/classify` request after upload or URL entry.
- Browser geolocation or manual latitude/longitude entry.
- Environment selection:
  - `MARINE_WATER`
  - `BEACH`
  - `SHORELINE`
- Report fields:
  - `pollutionType`
  - `userConfirmedType`
  - `severity`
  - `description`
  - GeoJSON `location`
- Advisory UI:
  - Predicted class.
  - Confidence percentage.
  - Model version.
  - Environment.
  - Severity.
  - Area status.
  - SVG bounding boxes over the image.
- Submission to `POST /api/reports`.

AI fields are advisory; they do not automatically verify a report.

### Admin flow

`frontend/src/pages/AdminPage.tsx` provides:

- Status tabs: Pending, Verified, Rejected, Resolved.
- Pending actions: Verify or Reject.
- Verified action: Mark Resolved.
- Evidence image, coordinates, description, type, and severity review.
- AI prediction, confidence, model, environment, severity, and advisory status.

The admin page is only added to the navigation for a local `ADMIN` role.
Backend role enforcement remains authoritative.

### Profile flow

`frontend/src/pages/ProfilePage.tsx` provides:

- `/api/auth/me` profile loading.
- `/api/reports/my` report loading.
- Display-name update.
- Email update.
- Password update.
- Report count.
- Pending, Verified, Rejected, and Resolved counts.
- Submitted location and status list.

Guest submissions are not linked to a user because the current public report
creation route is anonymous.

## 3. Backend

### Server setup

`backend/src/app.ts` configures:

- Helmet security headers.
- CORS.
- JSON and URL-encoded body limits of 1 MB.
- Static `/uploads` serving.
- Authentication rate limiting: 20 attempts per 15 minutes.
- Root and health endpoints.

### REST API routes

| Group | Routes |
|---|---|
| System | `GET /`, `GET /health` |
| Auth | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `PATCH /api/auth/profile`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password` |
| Upload | `POST /api/uploads` |
| AI | `POST /api/ai/classify` |
| Reports | `GET /api/reports`, `GET /api/reports/map`, `GET /api/reports/my`, `POST /api/reports`, `GET /api/reports/:id`, `PATCH /api/reports/:id` |
| Admin | `GET /api/admin/reports`, `PATCH /api/admin/reports/:id/verify`, `PATCH /api/admin/reports/:id/reject`, `PATCH /api/admin/reports/:id/resolve` |
| Analytics | `GET /api/statistics`, `GET /api/hotspots` |
| Awareness | `GET /api/awareness`, `GET /api/conservation` |
| Historical | `GET /api/historical-assessments/map`, `GET /api/historical-assessments` |
| Risk | `GET /api/risk` |
| Biodiversity | `GET /api/biodiversity`, `POST /api/biodiversity/import` |

### Authentication middleware

`backend/src/middleware/auth.ts` provides:

- `requireAuth`: verifies a Bearer JWT and sets `res.locals.userId` and
  `res.locals.userRole`.
- `requireAdmin`: requires authentication and `role === "ADMIN"`.
- `createAuthToken`: signs a seven-day JWT with `sub` and role.
- Password reset tokens are SHA-256 hashed and expire after 30 minutes by
  default.

### File upload handling

`backend/src/routes/uploads.ts` uses Multer disk storage:

- UUID filenames.
- Local `backend/uploads` directory.
- Maximum file size: 5 MB.
- Accepted MIME types: JPEG, PNG, WebP.
- Static URL format: `/uploads/<filename>`.
- Development-only local storage.

### AI proxy

`backend/src/routes/ai.ts`:

- Accepts public `{ imageUrl, environment }` requests.
- Forwards the request to `AI_SERVICE_URL/classify`.
- Uses a 10-second timeout.
- Passes the Python service JSON through unchanged.
- Returns `503` if the service is unavailable or not configured.

## 4. Database Design

### User collection

Collection: `users`

Fields:

- `email`
- `passwordHash`
- `role`
- `displayName`
- `resetPasswordTokenHash`
- `resetPasswordExpires`
- `createdAt`
- `updatedAt`

Indexes:

- Unique index on `email`.

### PollutionReport collection

Collection: `pollutionReports`

Fields:

- `userId`
- `imageUrl`
- `pollutionType`
- `environment`
- `aiPrediction`
- `aiConfidence`
- `aiModelVersion`
- `aiSeverity`
- `aiEnvironment`
- `advisoryAreaStatus`
- `verificationRecommendation`
- `userConfirmedType`
- `severity`
- `description`
- `location`
- `status`
- `source`
- `verifiedBy`
- `verifiedAt`
- `moderationNote`
- `createdAt`
- `updatedAt`

Enums:

- Environment: `MARINE_WATER`, `BEACH`, `SHORELINE`.
- Severity: `LOW`, `MEDIUM`, `HIGH`.
- Status: `PENDING`, `VERIFIED`, `REJECTED`, `RESOLVED`.
- Source: `USER_REPORT`.
- Advisory status: `HIGH`, `GOOD`, `MOD`, `POOR`, `BAD`, `UNCLASSIFIED`.

GeoJSON Point:

```json
{
  "type": "Point",
  "coordinates": [longitude, latitude]
}
```

Indexes:

- `location: 2dsphere`.
- `{ status: 1, createdAt: -1 }`.
- `{ userId: 1, createdAt: -1 }`.
- `{ pollutionType: 1, severity: 1 }`.

### HistoricalPollutionAssessment collection

Collection: `historicalPollutionAssessments`

Fields:

- `source`
- `sourceDataset`
- `sourceMetadataId`
- `sourceLicense`
- `sourceChecksum`
- `assessmentStart`
- `assessmentEnd`
- `originalObjectId`
- `gridCode`
- `areaKm2`
- `originalAreaKm2`
- `assessmentClass`
- `geometry`
- `importedAt`

Geometry:

- GeoJSON `MultiPolygon`.
- Coordinates transformed to WGS84/EPSG:4326.

Indexes:

- `geometry: 2dsphere`.
- `assessmentClass`.
- Assessment date range.
- Unique source metadata/object pair.

### Biodiversity collection

The active Mongoose model contains:

- `decimalLatitude`
- `decimalLongitude`
- `date_year`
- `depth`
- `family`
- `familyid`
- `genus`
- `genusid`
- `habitat`
- `dataset_id`
- `class`
- `classid`

The biodiversity frontend page is removed, but its model, route, source JSON,
and import tooling remain in the repository.

### Status transitions

```text
PENDING -> VERIFIED
PENDING -> REJECTED
VERIFIED -> RESOLVED
```

Public discovery currently includes `PENDING` and `VERIFIED`. Rejected and
resolved reports are excluded.

## 5. AI Service

### Model

The weights file exists at `ai/models/blueguard_best.pt`.

The service:

- Defaults `MODEL_PATH` to `./models/blueguard_best.pt`.
- Loads the YOLO model once at startup.
- Uses `MODEL_VERSION` or the weight filename stem.
- Default confidence threshold: `0.25`.
- Model class: `floating_litter`.

The current model is a floating-litter detector, not a beach-specific
multi-class detector.

### Inference pipeline

1. Accept `{ imageUrl, environment }`.
2. Resolve HTTP/HTTPS URLs, local paths, or backend upload URLs.
3. Validate/decode with Pillow.
4. Limit downloads to 15 MB.
5. Run Ultralytics YOLO with `conf=0.25`.
6. Extract `xyxy` boxes and confidence values.
7. Normalize detections to:
   - `class: "floating_litter"`
   - `predictedClass: "floating_litter"`
8. Return `{ x1, y1, x2, y2 }` bounding boxes in image pixels.
9. Set `prediction` to `floating_litter` when detections exist.
10. Set confidence to the maximum detected confidence.
11. Include environment, severity, area status, and a human-review recommendation.

### Advisory severity calculation

No detections:

- Severity: `LOW`.
- Area status: `GOOD`.

High:

- Four or more detections; or
- 25% or more estimated litter coverage; or
- 12% or more coverage with average confidence of at least 80%.

Medium:

- Two or more detections; or
- 8% or more coverage; or
- Average confidence of at least 75%.

Otherwise:

- Severity: `LOW`.
- Area status: `MOD`.

This is a heuristic, not a scientifically validated pollution measurement.

### Environment behavior

The report can be labeled:

- Marine water.
- Beach.
- Shoreline.

The model itself does not detect or distinguish these environments separately.

## 6. Current Status

### Working locally

- Frontend builds successfully.
- Backend builds successfully.
- Nine backend smoke tests pass.
- Frontend is served on port `5173`.
- Backend runs on port `5001`.
- MongoDB Atlas connection is working at runtime.
- Public map endpoint returns active reports.
- Registration, login, JWT, profile, and role authentication are implemented.
- Upload route stores JPEG/PNG/WebP locally.
- The YOLO weights and dependencies exist.
- The AI inference pipeline has passed direct tests.
- Camera/GPS/report UI exists.
- Public map includes active verified reports and excludes resolved/rejected
  reports.
- EEA 7,083-record prepared dataset and map endpoint exist.
- Location search uses OpenStreetMap/Nominatim.
- Admin status tabs and Verify/Reject/Resolve controls exist.
- Forgot-password/reset UI and backend routes exist.
- Profile dashboard exists.

### Remaining for final evaluation

- Start the AI service as a separate process unless managed by the deployment.
- The AI service was not listening at the final runtime check.
- No beach-specific YOLO dataset/model is trained.
- No formal model evaluation or precision/recall report.
- SMTP delivery credentials are not verified.
- Public report submission does not attach `userId`, so profile counts may not
  include anonymous submissions.
- Local file storage is not production-safe.
- No cloud image/object storage.
- No complete Vercel/cloud backend/cloud AI deployment.
- No production CI/CD, monitoring, backup, or secret-management setup.
- No end-to-end browser test suite.
- No frontend component test suite.
- Analytics uses text summaries rather than Recharts chart rendering.
- Biodiversity backend remains legacy and is not active in the UI.
- README and several docs contain older/outdated claims.
- Request-corrections moderation is not implemented.
- Mobile app is not production-integrated.
- Privacy, image retention, and deletion policies are not implemented.
- No production image moderation or malware scanning.
