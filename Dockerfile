# Use Node.js 18 as base image
FROM node:18-alpine

# Install ffmpeg for audio processing
RUN apk add --no-cache ffmpeg curl

# Set working directory
WORKDIR /app

# Copy package.json and package-lock.json
COPY package*.json ./

# Install dependencies
RUN npm ci --only=production

# Copy the rest of the application
COPY . .

# Create non-root user
RUN addgroup -g 1001 -S nodejs
RUN adduser -S monkbot -u 1001

# Change ownership of the app directory
RUN chown -R monkbot:nodejs /app
USER monkbot

# Expose port
EXPOSE 3000

# Add a simple health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 \
  CMD curl -f http://localhost:3000/health || exit 1

# Start the application
CMD ["node", "server.js"]