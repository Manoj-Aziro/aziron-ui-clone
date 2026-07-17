# Build stage
FROM node:20-slim AS builder

# Set the working directory
WORKDIR /app

# Build-time configuration. Vite inlines VITE_* from process.env into the static
# bundle, so every environment-specific value is passed as a build arg and exported
# as ENV before `npm run build`. Injecting these as runtime container env has NO
# effect on an already-built bundle. There are no committed .env.<mode> files;
# pass per-environment values through Docker build args.
#  - BUILD_MODE: Vite --mode label (staging | production).
#  - VITE_ENV: 'stg' | 'prod' (code hides some features when it equals 'prod').
#  - VITE_EXTERNAL_REDIRECT_ALLOWLIST: real frontend origin(s) for SSO redirects
#    (must be set, else oauth.js defaults to http://localhost:5173).
#  - VITE_INVOICE_MFE_ENABLED: build-time switch that routes invoice pages to
#    the Module Federation remote served from /invoice-mf/remoteEntry.js.
#  - VITE_GOOGLE_CLIENT_ID / VITE_MICROSOFT_*: OAuth identifiers.
ARG BUILD_MODE=production
ARG VITE_ENV=""
ARG VITE_EXTERNAL_REDIRECT_ALLOWLIST=""
ARG VITE_INVOICE_MFE_ENABLED=true
ARG VITE_GOOGLE_CLIENT_ID=""
ARG VITE_MICROSOFT_CLIENT_ID=""
ARG VITE_MICROSOFT_TENANT_ID=""
ENV VITE_ENV=${VITE_ENV}
ENV VITE_EXTERNAL_REDIRECT_ALLOWLIST=${VITE_EXTERNAL_REDIRECT_ALLOWLIST}
ENV VITE_INVOICE_MFE_ENABLED=${VITE_INVOICE_MFE_ENABLED}
ENV VITE_GOOGLE_CLIENT_ID=${VITE_GOOGLE_CLIENT_ID}
ENV VITE_MICROSOFT_CLIENT_ID=${VITE_MICROSOFT_CLIENT_ID}
ENV VITE_MICROSOFT_TENANT_ID=${VITE_MICROSOFT_TENANT_ID}

# Copy package.json and package-lock.json
COPY package*.json ./

# Install all dependencies (including dev dependencies for building)
RUN npm install

# Copy the rest of the application code
COPY . .

# Build the host app for the requested environment
RUN npm run build -- --mode "${BUILD_MODE}"

# Production stage
FROM nginx:alpine

# Copy built host assets from builder stage
COPY --from=builder /app/dist /usr/share/nginx/html

# Invoice microfrontend remote assets. Build aziron-invoice-ui separately with
# base '/invoice-mf/' and stage it into ./invoice-mf-dist before this image is
# built, either manually via scripts/stage-invoice-remote.sh or in CI.
# nginx serves /invoice-mf/remoteEntry.js from the same origin.
COPY invoice-mf-dist /usr/share/nginx/html/invoice-mf

# Use project-managed nginx vhost configuration.
COPY nginx/default.conf /etc/nginx/conf.d/default.conf

# Expose port 80
EXPOSE 80

# Start nginx
CMD ["nginx", "-g", "daemon off;"]
