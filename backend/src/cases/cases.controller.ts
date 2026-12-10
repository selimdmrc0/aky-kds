import { Body, Controller, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { CaseStatus, PredictionStatus, Role } from '@prisma/client';
import { Request } from 'express';
import { AuthUser, CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { CasesService } from './cases.service';
import { CreateCaseDto } from './dto/create-case.dto';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('cases')
export class CasesController {
  constructor(private readonly cases: CasesService) {}

  @Roles(Role.PHYSICIAN, Role.ADMIN)
  @Get()
  list(
    @Query('status') status?: CaseStatus,
    @Query('predictionStatus') predictionStatus?: PredictionStatus,
    @Query('search') search?: string,
  ) {
    return this.cases.listCases({ status, predictionStatus, search });
  }

  @Roles(Role.PHYSICIAN, Role.ADMIN)
  @Get(':id')
  detail(@Param('id') id: string) {
    return this.cases.getCaseDetail(id);
  }

  @Roles(Role.PHYSICIAN, Role.ADMIN)
  @Post()
  create(@Body() dto: CreateCaseDto, @CurrentUser() user: AuthUser, @Req() req: Request) {
    return this.cases.createSyntheticCase(dto, user.id, req.ip);
  }
}
