import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma/prisma.service.js';

export interface QuoteLineItem {
  productName: string;
  quantity: number;
  unitPrice: number;
  taxRate?: number; // percentage, e.g. 8.5
}

export interface CommissionTier {
  minAmount: number;
  ratePercent: number;
}

@Injectable()
export class RevenueOpsService {
  constructor(private readonly prisma: PrismaService) {}

  private computeQuoteTotals(lineItems: QuoteLineItem[], discountPercent = 0) {
    let subtotal = 0;
    let rawTax = 0;
    for (const item of lineItems) {
      const qty = Math.max(0, Number(item.quantity || 0));
      const price = Math.max(0, Number(item.unitPrice || 0));
      const lineTotal = qty * price;
      subtotal += lineTotal;
      rawTax += lineTotal * (Math.max(0, Number(item.taxRate || 0)) / 100);
    }
    const clampedDiscount = Math.min(100, Math.max(0, Number(discountPercent || 0)));
    const discountAmount = subtotal * (clampedDiscount / 100);
    const taxableFactor = subtotal > 0 ? (subtotal - discountAmount) / subtotal : 0;
    const taxAmount = rawTax * taxableFactor;
    const total = Math.max(0, subtotal - discountAmount + taxAmount);

    return {
      subtotal: Number(subtotal.toFixed(2)),
      discountPercent: clampedDiscount,
      discountAmount: Number(discountAmount.toFixed(2)),
      taxAmount: Number(taxAmount.toFixed(2)),
      total: Number(total.toFixed(2)),
    };
  }

  // Quotes (Light CPQ)
  listQuotes(orgId: string, filters: { status?: string; dealOdooId?: number } = {}) {
    return this.prisma.quote.findMany({
      where: {
        orgId,
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.dealOdooId ? { dealOdooId: filters.dealOdooId } : {}),
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createQuote(
    orgId: string,
    userId: string,
    input: {
      quoteNumber?: string;
      dealOdooId?: number;
      contactOdooId?: number;
      currency?: string;
      lineItems: QuoteLineItem[];
      discountPercent?: number;
      validUntil?: string;
      notes?: string;
    },
  ) {
    const items = Array.isArray(input.lineItems) ? input.lineItems : [];
    const totals = this.computeQuoteTotals(items, input.discountPercent);
    const quoteNumber =
      input.quoteNumber?.trim() || `Q-${Date.now().toString(36).toUpperCase()}`;
    const status = totals.discountPercent > 15 ? 'pending_approval' : 'draft';

    return this.prisma.quote.create({
      data: {
        orgId,
        quoteNumber,
        dealOdooId: input.dealOdooId ?? null,
        contactOdooId: input.contactOdooId ?? null,
        currency: (input.currency || 'USD').toUpperCase(),
        status,
        lineItems: items as any,
        ...totals,
        validUntil: input.validUntil ? new Date(input.validUntil) : null,
        notes: input.notes?.trim() || null,
        createdBy: userId,
      },
    });
  }

  async updateQuote(
    orgId: string,
    id: string,
    input: {
      status?: string;
      lineItems?: QuoteLineItem[];
      discountPercent?: number;
      validUntil?: string | null;
      notes?: string | null;
    },
  ) {
    const existing = await this.prisma.quote.findFirst({ where: { id, orgId } });
    if (!existing) throw new NotFoundException('Quote not found');

    const lineItems = (input.lineItems ?? existing.lineItems) as unknown as QuoteLineItem[];
    const discountPercent = input.discountPercent ?? existing.discountPercent;
    const totals = this.computeQuoteTotals(
      Array.isArray(lineItems) ? lineItems : [],
      discountPercent,
    );

    return this.prisma.quote.update({
      where: { id },
      data: {
        ...(input.status ? { status: input.status } : {}),
        ...(input.lineItems !== undefined ? { lineItems: input.lineItems as any } : {}),
        ...totals,
        ...(input.validUntil !== undefined
          ? { validUntil: input.validUntil ? new Date(input.validUntil) : null }
          : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
      },
    });
  }

  // Commissions
  listCommissionPlans(orgId: string) {
    return this.prisma.commissionPlan.findMany({
      where: { orgId },
      orderBy: { createdAt: 'desc' },
    });
  }

  createCommissionPlan(
    orgId: string,
    input: { name: string; ratePercent?: number; tiers?: CommissionTier[]; isActive?: boolean },
  ) {
    if (!input.name?.trim()) {
      throw new BadRequestException('Commission plan name is required');
    }
    return this.prisma.commissionPlan.create({
      data: {
        orgId,
        name: input.name.trim(),
        ratePercent: input.ratePercent ?? 10,
        tiers: (input.tiers || []) as any,
        isActive: input.isActive ?? true,
      },
    });
  }

  async calculateCommission(
    orgId: string,
    input: {
      planId: string;
      repUserId: string;
      dealAmount: number;
      dealOdooId?: number;
      quoteId?: string;
      currency?: string;
      period?: string;
    },
  ) {
    const plan = await this.prisma.commissionPlan.findFirst({
      where: { id: input.planId, orgId },
    });
    if (!plan) throw new NotFoundException('Commission plan not found');

    const dealAmount = Number(input.dealAmount || 0);
    if (dealAmount <= 0) {
      throw new BadRequestException('dealAmount must be greater than 0');
    }

    let rate = plan.ratePercent;
    const tiers = Array.isArray(plan.tiers)
      ? (plan.tiers as unknown as CommissionTier[])
      : [];
    const sorted = [...tiers].sort((a, b) => b.minAmount - a.minAmount);
    const matchedTier = sorted.find((t) => dealAmount >= t.minAmount);
    if (matchedTier) rate = matchedTier.ratePercent;

    const commissionAmount = Number((dealAmount * (rate / 100)).toFixed(2));
    const period = input.period || new Date().toISOString().slice(0, 7);

    return this.prisma.commissionEntry.create({
      data: {
        orgId,
        planId: plan.id,
        repUserId: input.repUserId,
        dealOdooId: input.dealOdooId ?? null,
        quoteId: input.quoteId ?? null,
        dealAmount,
        commissionAmount,
        currency: (input.currency || 'USD').toUpperCase(),
        status: 'accrued',
        period,
      },
    });
  }

  listCommissions(orgId: string, filters: { repUserId?: string; period?: string; status?: string } = {}) {
    return this.prisma.commissionEntry.findMany({
      where: {
        orgId,
        ...(filters.repUserId ? { repUserId: filters.repUserId } : {}),
        ...(filters.period ? { period: filters.period } : {}),
        ...(filters.status ? { status: filters.status } : {}),
      },
      include: { plan: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async updateCommissionStatus(orgId: string, id: string, status: 'accrued' | 'approved' | 'paid') {
    if (!['accrued', 'approved', 'paid'].includes(status)) {
      throw new BadRequestException('status must be accrued, approved, or paid');
    }
    const existing = await this.prisma.commissionEntry.findFirst({ where: { id, orgId } });
    if (!existing) throw new NotFoundException('Commission entry not found');
    return this.prisma.commissionEntry.update({ where: { id }, data: { status } });
  }

  // Quotas & Weighted Forecasting
  listQuotas(orgId: string, period?: string) {
    return this.prisma.salesQuota.findMany({
      where: { orgId, ...(period ? { period } : {}) },
      orderBy: [{ period: 'desc' }, { repUserId: 'asc' }],
    });
  }

  upsertQuota(
    orgId: string,
    input: {
      repUserId: string;
      period: string;
      targetAmount: number;
      currency?: string;
      commitAmount?: number;
      bestCaseAmount?: number;
      pipelineAmount?: number;
      closedAmount?: number;
    },
  ) {
    if (!input.repUserId || !input.period || typeof input.targetAmount !== 'number') {
      throw new BadRequestException('repUserId, period, and targetAmount are required');
    }
    return this.prisma.salesQuota.upsert({
      where: {
        orgId_repUserId_period: {
          orgId,
          repUserId: input.repUserId,
          period: input.period,
        },
      },
      create: {
        orgId,
        repUserId: input.repUserId,
        period: input.period,
        targetAmount: input.targetAmount,
        currency: (input.currency || 'USD').toUpperCase(),
        commitAmount: input.commitAmount ?? 0,
        bestCaseAmount: input.bestCaseAmount ?? 0,
        pipelineAmount: input.pipelineAmount ?? 0,
        closedAmount: input.closedAmount ?? 0,
      },
      update: {
        targetAmount: input.targetAmount,
        ...(input.currency ? { currency: input.currency.toUpperCase() } : {}),
        ...(input.commitAmount !== undefined ? { commitAmount: input.commitAmount } : {}),
        ...(input.bestCaseAmount !== undefined ? { bestCaseAmount: input.bestCaseAmount } : {}),
        ...(input.pipelineAmount !== undefined ? { pipelineAmount: input.pipelineAmount } : {}),
        ...(input.closedAmount !== undefined ? { closedAmount: input.closedAmount } : {}),
      },
    });
  }

  async getForecastRollup(orgId: string, period?: string) {
    const resolvedPeriod = period || new Date().toISOString().slice(0, 7);
    const quotas = await this.prisma.salesQuota.findMany({
      where: { orgId, period: resolvedPeriod },
    });

    const totals = quotas.reduce(
      (acc, q) => {
        acc.targetAmount += q.targetAmount;
        acc.commitAmount += q.commitAmount;
        acc.bestCaseAmount += q.bestCaseAmount;
        acc.pipelineAmount += q.pipelineAmount;
        acc.closedAmount += q.closedAmount;
        return acc;
      },
      { targetAmount: 0, commitAmount: 0, bestCaseAmount: 0, pipelineAmount: 0, closedAmount: 0 },
    );

    const weightedForecast = Number(
      (totals.closedAmount + totals.commitAmount * 0.8 + totals.bestCaseAmount * 0.4 + totals.pipelineAmount * 0.15).toFixed(2),
    );
    const attainmentPercent =
      totals.targetAmount > 0 ? Number(((totals.closedAmount / totals.targetAmount) * 100).toFixed(2)) : 0;

    return {
      period: resolvedPeriod,
      repCount: quotas.length,
      ...totals,
      weightedForecast,
      gapToTarget: Number(Math.max(0, totals.targetAmount - totals.closedAmount).toFixed(2)),
      attainmentPercent,
      reps: quotas,
    };
  }
}
