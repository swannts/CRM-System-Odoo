import { Module } from '@nestjs/common';
import { SalesOpsController } from './sales-ops.controller.js';
import { SalesOpsService } from './sales-ops.service.js';

@Module({
  controllers: [SalesOpsController],
  providers: [SalesOpsService],
  exports: [SalesOpsService],
})
export class SalesOpsModule {}
