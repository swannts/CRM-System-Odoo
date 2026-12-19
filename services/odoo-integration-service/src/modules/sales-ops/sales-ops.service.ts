import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma/prisma.service.js';

@Injectable()
export class SalesOpsService {
  constructor(private readonly prisma: PrismaService) {}

  // Discount approval workflows
  listApprovals(orgId: string, status?: string) {
    return this.prisma.discountApproval.findMany({
      where: { orgId, ...(status ? { status } : {}) },
      orderBy: { createdAt: 'desc' },
    });
  }

  createApproval(
    orgId: string,
    requestedBy: string,
    input: {
      dealOdooId?: number;
      dealName?: string;
      discountPercent: number;
      reason?: string;
    },
  ) {
    if (
      typeof input.discountPercent !== 'number' ||
      input.discountPercent <= 0 ||
      input.discountPercent > 100
    ) {
      throw new BadRequestException('discountPercent must be between 0 and 100');
    }
    return this.prisma.discountApproval.create({
      data: {
        orgId,
        dealOdooId: input.dealOdooId ?? null,
        dealName: input.dealName?.trim() || null,
        requestedBy,
        discountPercent: input.discountPercent,
        reason: input.reason?.trim() || null,
        status: 'pending',
      },
    });
  }

  async decideApproval(
    orgId: string,
    id: string,
    decidedBy: string,
    input: { decision: 'approved' | 'rejected'; decisionNote?: string },
  ) {
    if (input.decision !== 'approved' && input.decision !== 'rejected') {
      throw new BadRequestException('decision must be approved or rejected');
    }
    const existing = await this.prisma.discountApproval.findFirst({
      where: { id, orgId },
    });
    if (!existing) {
      throw new NotFoundException('Discount approval request not found');
    }
    return this.prisma.discountApproval.update({
      where: { id },
      data: {
        status: input.decision,
        decidedBy,
        decisionNote: input.decisionNote?.trim() || null,
        decidedAt: new Date(),
      },
    });
  }

  // Competitor tracking
  listCompetitors(orgId: string) {
    return this.prisma.competitorTrack.findMany({
      where: { orgId },
      orderBy: { name: 'asc' },
    });
  }

  createCompetitor(
    orgId: string,
    input: {
      name: string;
      website?: string;
      strengths?: string;
      weaknesses?: string;
      dealOdooIds?: number[];
      winCount?: number;
      lossCount?: number;
    },
  ) {
    if (!input.name?.trim()) {
      throw new BadRequestException('Competitor name is required');
    }
    return this.prisma.competitorTrack.create({
      data: {
        orgId,
        name: input.name.trim(),
        website: input.website?.trim() || null,
        strengths: input.strengths?.trim() || null,
        weaknesses: input.weaknesses?.trim() || null,
        dealOdooIds: input.dealOdooIds || [],
        winCount: input.winCount ?? 0,
        lossCount: input.lossCount ?? 0,
      },
    });
  }

  async updateCompetitor(
    orgId: string,
    id: string,
    input: {
      name?: string;
      website?: string;
      strengths?: string;
      weaknesses?: string;
      dealOdooIds?: number[];
      winCount?: number;
      lossCount?: number;
    },
  ) {
    const existing = await this.prisma.competitorTrack.findFirst({
      where: { id, orgId },
    });
    if (!existing) {
      throw new NotFoundException('Competitor record not found');
    }
    return this.prisma.competitorTrack.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.website !== undefined ? { website: input.website?.trim() || null } : {}),
        ...(input.strengths !== undefined ? { strengths: input.strengths?.trim() || null } : {}),
        ...(input.weaknesses !== undefined ? { weaknesses: input.weaknesses?.trim() || null } : {}),
        ...(input.dealOdooIds !== undefined ? { dealOdooIds: input.dealOdooIds } : {}),
        ...(input.winCount !== undefined ? { winCount: input.winCount } : {}),
        ...(input.lossCount !== undefined ? { lossCount: input.lossCount } : {}),
      },
    });
  }

  async removeCompetitor(orgId: string, id: string) {
    const existing = await this.prisma.competitorTrack.findFirst({
      where: { id, orgId },
    });
    if (!existing) {
      throw new NotFoundException('Competitor record not found');
    }
    await this.prisma.competitorTrack.delete({ where: { id } });
    return { deleted: true, id };
  }
}
