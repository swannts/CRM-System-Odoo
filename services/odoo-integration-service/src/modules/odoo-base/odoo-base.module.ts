import { Module } from '@nestjs/common';
import { OdooClientService } from './odoo-client.service.js';
import { TenantOdooConfigService } from './tenant-odoo-config.service.js';
import { TenantOdooConfigController } from './tenant-odoo-config.controller.js';

@Module({
  controllers: [TenantOdooConfigController],
  providers: [TenantOdooConfigService, OdooClientService],
  exports: [TenantOdooConfigService, OdooClientService],
})
export class OdooBaseModule {}
