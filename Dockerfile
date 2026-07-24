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

ARG VITE_EXTERNAL_REDIRECT_ALLOWLIST=http://vms.aziro.com
ARG VITE_VISITOR_PUBLIC_URL=http://vms.aziro.com
ARG VITE_VISITOR_APP_URL=http://vms.aziro.com

ENV VITE_EXTERNAL_REDIRECT_ALLOWLIST=$VITE_EXTERNAL_REDIRECT_ALLOWLIST
ENV VITE_VISITOR_PUBLIC_URL=$VITE_VISITOR_PUBLIC_URL
ENV VITE_VISITOR_APP_URL=$VITE_VISITOR_APP_URL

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
