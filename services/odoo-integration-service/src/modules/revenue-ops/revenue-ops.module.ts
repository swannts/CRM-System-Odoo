import { Module } from '@nestjs/common';
import { RevenueOpsController } from './revenue-ops.controller.js';
import { RevenueOpsService } from './revenue-ops.service.js';

@Module({
  controllers: [RevenueOpsController],
  providers: [RevenueOpsService],
  exports: [RevenueOpsService],
})
export class RevenueOpsModule {}
