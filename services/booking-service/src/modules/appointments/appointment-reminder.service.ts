import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../../database/prisma/prisma.service.js';
import { connectKafkaProducerWithRetry } from '@mymanager/node-service-kit';

@Injectable()
export class AppointmentReminderService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AppointmentReminderService.name);
  private timer: NodeJS.Timeout | null = null;
  private isRunning = false;
  private readonly windowMinutes = Math.max(
    1,
    Number(process.env.BOOKING_REMINDER_WINDOW_MINUTES || 30),
  );
  private readonly intervalMs = Math.max(
    15_000,
    Number(process.env.BOOKING_REMINDER_INTERVAL_MS || 60_000),
  );
  private readonly sentKeys = new Set<string>();
  private producer: any = null;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit() {
    if (process.env.BOOKING_REMINDERS_ENABLED === 'false') {
      this.logger.log('Booking reminders disabled via BOOKING_REMINDERS_ENABLED=false');
      return;
    }
    this.timer = setInterval(() => {
      void this.dispatchDueReminders();
    }, this.intervalMs);
    this.timer.unref?.();
    void this.dispatchDueReminders();
  }

  onModuleDestroy() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private async getProducer() {
    if (this.producer) return this.producer;
    const brokers = process.env.KAFKA_BROKERS;
    if (!brokers) return null;
    this.producer = await connectKafkaProducerWithRetry(
      { clientId: 'booking-service', brokers, logger: this.logger },
      { maxDelayMs: 5_000 },
    );
    return this.producer;
  }

  async dispatchDueReminders(now = new Date()) {
    if (this.isRunning) return 0;
    this.isRunning = true;
    try {
      const upperBound = new Date(now.getTime() + this.windowMinutes * 60_000);
      const appointments = await this.prisma.appointment.findMany({
        where: {
          status: { in: ['PENDING', 'CONFIRMED'] },
          startTime: { gte: now, lte: upperBound },
        },
        include: { bookingType: true },
        orderBy: { startTime: 'asc' },
        take: 100,
      });

      let dispatched = 0;
      const producer = await this.getProducer().catch((err) => {
        this.logger.warn(`Kafka producer unavailable for reminders: ${err instanceof Error ? err.message : String(err)}`);
        return null;
      });

      for (const appt of appointments) {
        const key = `${appt.id}:${appt.startTime.toISOString()}`;
        if (this.sentKeys.has(key)) continue;

        const payload = {
          event_id: `booking-reminder:${appt.id}:${appt.startTime.toISOString()}`,
          org_id: appt.orgId,
          appointment_id: appt.id,
          booking_title: appt.bookingType?.title || 'Appointment',
          guest_name: appt.guestName || 'Guest',
          guest_email: appt.guestEmail || undefined,
          status: appt.status,
          start_time: appt.startTime.toISOString(),
          end_time: appt.endTime.toISOString(),
          time_zone: appt.bookingType?.timeZone || 'UTC',
          message: `Upcoming appointment with ${appt.guestName || 'Guest'} at ${appt.startTime.toISOString()}`,
        };

        if (producer?.send) {
          await producer.send({
            topic: 'booking.appointment.reminder',
            messages: [{ key: appt.id, value: JSON.stringify(payload) }],
          });
        }

        this.sentKeys.add(key);
        dispatched += 1;
      }

      if (this.sentKeys.size > 5_000) {
        this.sentKeys.clear();
      }
      return dispatched;
    } catch (err) {
      this.logger.error(
        `Failed to dispatch appointment reminders: ${err instanceof Error ? err.message : String(err)}`,
      );
      return 0;
    } finally {
      this.isRunning = false;
    }
  }
}
