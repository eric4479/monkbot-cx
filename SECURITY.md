# Security Best Practices for MonkBot CX Production Deployment

## Overview
This document outlines security measures and best practices for deploying MonkBot CX to production environments.

## Environment Variables
- Never commit `.env` files to version control
- Use environment-specific values for production
- Rotate API keys and tokens regularly

## Authentication & Authorization
- API endpoints require authentication in production
- Use `x-api-key` header or `apiKey` query parameter
- Set `NODE_ENV=production` to enable authentication

## CORS Configuration
- Restrict origins to your domain only in production
- Update the `allowedOrigins` array in `server.js` with your actual domain
- Never use wildcard (*) origins in production

## Google Cloud Security
- Use service accounts with minimal required permissions
- Store service account keys in GCP Secret Manager (not in Docker images)
- Enable VPC Service Controls for Cloud Run
- Use Cloud IAM for fine-grained access control

## Docker Security
- Run containers as non-root user (already configured)
- Use multi-stage builds to reduce attack surface
- Keep base images updated
- Scan images for vulnerabilities before deployment

## Network Security
- Use HTTPS for all communications
- Implement rate limiting on API endpoints
- Configure firewall rules to restrict access
- Use Cloud Load Balancing with SSL termination

## Monitoring & Logging
- Enable Cloud Logging for all services
- Set up monitoring alerts for security events
- Log authentication failures
- Monitor for unusual API usage patterns

## Deployment Checklist
- [ ] Environment variables configured securely
- [ ] Service account permissions minimized
- [ ] CORS origins restricted
- [ ] Authentication enabled
- [ ] HTTPS configured
- [ ] Secrets moved to Secret Manager
- [ ] VPC Service Controls enabled
- [ ] Security scanning completed
- [ ] Monitoring and logging configured

## GCP Cloud Run Security

```bash
# Enable VPC Service Controls
gcloud services enable vpcaccess.googleapis.com

# Create a security perimeter
gcloud access-context-manager perimeters create monkbot-perimeter \
  --title="MonkBot Security Perimeter" \
  --resources=projects/YOUR_PROJECT_ID \
  --restricted-services=storage.googleapis.com,bigquery.googleapis.com

# Use Secret Manager for credentials
gcloud secrets create discord-token --data-file=-
gcloud secrets create gcp-service-account --data-file=service-account-key.json
```

## API Key Management
Generate secure API keys using:

```bash
# Generate a secure random API key
openssl rand -hex 32
```

## Incident Response
- Monitor authentication failures
- Set up alerts for suspicious activity
- Have a plan for credential rotation
- Regularly review access logs

## Compliance
- Ensure compliance with Discord's Terms of Service
- Follow Google's Cloud Security Best Practices
- Implement data retention policies
- Regular security audits and penetration testing