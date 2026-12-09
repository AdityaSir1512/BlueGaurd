# BlueGuard Infrastructure Setup

## Deployment status

The repository includes a Render Blueprint for the API, a Vercel SPA rewrite,
and optional Cloudflare R2 storage integration. These files do not create or
deploy cloud resources. Production deployment still requires provider accounts
and private environment configuration.

| Service | Purpose | Environment variables | Configuration location |
|---|---|---|---|
| MongoDB Atlas | Application database | `MONGODB_URI` | Render environment |
| Cloudflare R2 | Persistent report image storage | `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PUBLIC_BASE_URL` | Render environment |
| Render | Node.js API hosting | `CORS_ORIGIN`, `FRONTEND_URL`, plus backend settings | `render.yaml` |
| Vercel | Frontend hosting | `VITE_API_URL` | `frontend/` project settings |
| Python AI service | Optional inference endpoint; no trained model is currently available | `AI_SERVICE_URL` | Render environment if separately hosted |

## MongoDB Atlas

Create a dedicated database user for BlueGuard and configure network access to
the Render service's outbound IP addresses. Do not use an unrestricted network
rule for production. Put the connection URI directly in Render's private
environment settings; never paste credentials into chat or commit them.

## Cloudflare R2

Create a bucket and an API token scoped to that bucket with object-write
permission. Configure a public custom domain for image reads and set
`R2_PUBLIC_BASE_URL` to its HTTPS origin. Report evidence is publicly accessible
in the existing application; images served through the configured R2 domain
are public as well. Keep the token values only in Render's private environment
settings.

## Render and Vercel

Connect the repository to Render and deploy the Blueprint in `render.yaml`.
Configure the Atlas URI, R2 values, and exact Vercel frontend origin in
`CORS_ORIGIN` and `FRONTEND_URL`. Choose an always-on Render plan after
reviewing current provider pricing.

Create the Vercel project with `frontend/` as its root directory and set
`VITE_API_URL` to the Render API origin. The `frontend/vercel.json` rewrite
supports client-side routes.

## Environment variable policy

- Private values belong only in ignored local `.env` files or provider secret
  settings.
- `VITE_*` and `EXPO_PUBLIC_*` variables are public and must never contain
  secrets.
- Backend secrets include `MONGODB_URI`, `JWT_SECRET`, and R2 credentials.
- Production uploads do not fall back to local disk when R2 is missing.
- The AI service is optional for deployment; classification remains
  unavailable until a real model is deployed.

Production deployment is not complete until the provider resources are
provisioned, private environment values are configured, and the health and
upload flows are verified against the deployed services.
