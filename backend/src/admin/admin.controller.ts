import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { AdminService } from './admin.service';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
@Controller('admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('stats')
  stats() {
    return this.admin.getStats();
  }

  @Get('physicians')
  physicians() {
    return this.admin.listActivePhysicians();
  }

  @Get('audit-logs')
  auditLogs(@Query('limit') limit?: string, @Query('action') action?: string) {
    return this.admin.listAuditLogs(limit ? Number(limit) : 100, action);
  }

  @Get('audit-logs/verify')
  verify() {
    return this.admin.verifyAuditChain();
  }
}
