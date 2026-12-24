import { Controller, Get, Header, Query, Req, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Request, Response } from 'express';
import { AuthUser, CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { AdminService } from './admin.service';
import { toDateWindow } from './date-range';
import { AuditLogsQueryDto } from './dto/audit-logs-query.dto';
import { DateRangeQueryDto } from './dto/date-range-query.dto';

@ApiTags('Yönetici')
@ApiCookieAuth()
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
@Controller('admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @ApiOperation({ summary: 'Vaka ve karar istatistikleri (isteğe bağlı tarih aralığı)' })
  @Get('stats')
  stats(@Query() query: DateRangeQueryDto) {
    return this.admin.getStats(toDateWindow(query.from, query.to));
  }

  @ApiOperation({ summary: 'Etkin hekimler (vaka aktarma için)' })
  @Get('physicians')
  physicians() {
    return this.admin.listActivePhysicians();
  }

  @ApiOperation({ summary: 'Karar listesi (en yeni 200; hasta kimliği içermez)' })
  @Get('decisions')
  decisions(@Query() query: DateRangeQueryDto) {
    return this.admin.listDecisions(toDateWindow(query.from, query.to), 200);
  }

  @ApiOperation({
    summary: 'Kararları CSV olarak indir',
    description: 'Ayraç ";" (Excel Türkçe). Hasta protokol no, doğum yılı, telefon ve hekim notu dosyaya girmez.',
  })
  @ApiProduces('text/csv')
  @Get('decisions/export')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Cache-Control', 'no-store')
  async exportDecisions(
    @Query() query: DateRangeQueryDto,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const csv = await this.admin.exportDecisionsCsv(toDateWindow(query.from, query.to), user.id, req.ip);
    const name = `kararlar_${query.from ?? 'baslangic'}_${query.to ?? 'bugun'}.csv`;
    res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
    return csv;
  }

  @ApiOperation({ summary: 'Denetim kayıtları (eylem ve tarih aralığına göre süzülebilir)' })
  @Get('audit-logs')
  auditLogs(@Query() query: AuditLogsQueryDto) {
    return this.admin.listAuditLogs(query.limit ?? 100, query.action, toDateWindow(query.from, query.to));
  }

  @ApiOperation({ summary: 'Denetim kaydı hash zincirini doğrula' })
  @Get('audit-logs/verify')
  verify() {
    return this.admin.verifyAuditChain();
  }
}
