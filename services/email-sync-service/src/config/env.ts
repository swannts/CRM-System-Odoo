import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.string().default('development'),
  PORT: z.string().default('7160'),
  DATABASE_URL: z.string().url(),
  CORS_ORIGINS: z.string().default('http://localhost:3000'),
  RABBITMQ_URL: z.string().default('amqp://localhost:5672'),
  KEYCLOAK_URL: z.string().url(),
  KEYCLOAK_REALM: z.string().default('mymanager'),
  KEYCLOAK_CLIENT_ID: z.string().default('crm-api'),
  GMAIL_CLIENT_ID: z.string().optional(),
  GMAIL_CLIENT_SECRET: z.string().optional(),
  OUTLOOK_CLIENT_ID: z.string().optional(),
  OUTLOOK_CLIENT_SECRET: z.string().optional(),
  ENCRYPTION_KEY: z.string().optional(),
  EMAIL_SYNC_INTERVAL_MS: z.string().optional(),
  KUMOMTA_URL: z.string().url().default('http://localhost:8000'),
  KUMOMTA_API_KEY: z.string().optional(),
  KUMOMTA_FROM_EMAIL: z.string().email().optional().or(z.literal('')),
  KUMOMTA_FROM_NAME: z.string().default('CRM'),
  KUMOMTA_WEBHOOK_SECRET: z.string().optional(),
  EMAIL_TRACKING_BASE_URL: z.string().url().optional().or(z.literal('')),
});

const envVars = envSchema.parse(process.env);

if (envVars.NODE_ENV === "production") {
  if (!envVars.ENCRYPTION_KEY || envVars.ENCRYPTION_KEY.trim().length < 32) {
    throw new Error("ENCRYPTION_KEY must be set to a strong value (>=32 chars) in production");
  }
}

export const config = {
  nodeEnv: envVars.NODE_ENV,
  port: parseInt(envVars.PORT, 10),
  databaseUrl: envVars.DATABASE_URL,
  corsOrigins: envVars.CORS_ORIGINS.split(',').map(url => url.trim()),
  rabbitmqUrl: envVars.RABBITMQ_URL,
  keycloak: {
    url: envVars.KEYCLOAK_URL,
    realm: envVars.KEYCLOAK_REALM,
    clientId: envVars.KEYCLOAK_CLIENT_ID
  },
  gmail: {
    clientId: envVars.GMAIL_CLIENT_ID,
    clientSecret: envVars.GMAIL_CLIENT_SECRET
  },
  outlook: {
    clientId: envVars.OUTLOOK_CLIENT_ID,
    clientSecret: envVars.OUTLOOK_CLIENT_SECRET
  },
  encryptionKey: envVars.ENCRYPTION_KEY,
  emailSyncIntervalMs: envVars.EMAIL_SYNC_INTERVAL_MS ? parseInt(envVars.EMAIL_SYNC_INTERVAL_MS, 10) : 5 * 60 * 1000,
  kumomta: {
    url: envVars.KUMOMTA_URL,
    apiKey: envVars.KUMOMTA_API_KEY || undefined,
    fromEmail: envVars.KUMOMTA_FROM_EMAIL || undefined,
    fromName: envVars.KUMOMTA_FROM_NAME,
    webhookSecret: envVars.KUMOMTA_WEBHOOK_SECRET || undefined,
  },
  trackingBaseUrl: envVars.EMAIL_TRACKING_BASE_URL || undefined,
};
