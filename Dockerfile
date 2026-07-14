# Build stage
FROM node:20-slim AS builder

# Set the working directory
WORKDIR /app

# Copy package.json and package-lock.json
COPY package*.json ./

# Install all dependencies (including dev dependencies for building)
RUN npm install

# Copy the rest of the application code
COPY . .

# Optional incident-recovery namespace for bypassing poisoned CDN asset URLs.
ARG VITE_ASSET_NAMESPACE
ENV VITE_ASSET_NAMESPACE=${VITE_ASSET_NAMESPACE}

# Build the app
RUN npm run build

# Production stage
FROM nginx:alpine

# Copy built assets from builder stage
COPY --from=builder /app/dist /usr/share/nginx/html

# Use project-managed nginx vhost configuration.
COPY nginx/default.conf /etc/nginx/conf.d/default.conf

# Expose port 80
EXPOSE 80

# Start nginx
CMD ["nginx", "-g", "daemon off;"]
