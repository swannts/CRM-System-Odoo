import type { Express } from 'express';

import emailRoutes from '../modules/email-sync/email-sync.routes.js';
import emailTrackingRoutes from '../modules/email-sync/email-tracking.routes.js';

export function registerRoutes(app: Express) {
  // Public tracking pixel, click redirect, and KumoMTA webhook routes
  app.use('/api/v1/email', emailTrackingRoutes);
  // Authenticated email management routes
  app.use('/api/v1/email', emailRoutes);
}

export { emailRoutes, emailTrackingRoutes };
