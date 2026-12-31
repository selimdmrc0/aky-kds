import { ApiBearerAuth, ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Role } from '@prisma/client';
import { Request } from 'express';
import { AuthUser, CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { CaseIdPipe } from '../common/case-id.pipe';
import { CasesService } from './cases.service';
import { AssignCaseDto } from './dto/assign-case.dto';
import { CreateCaseDto } from './dto/create-case.dto';
import { ListCasesQueryDto } from './dto/list-cases-query.dto';

@ApiTags('Vakalar')
@ApiCookieAuth()
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('cases')
export class CasesController {
  constructor(private readonly cases: CasesService) {}

  @Roles(Role.PHYSICIAN, Role.ADMIN)
  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: ListCasesQueryDto) {
    return this.cases.listCases(query, user);
  }

  @Roles(Role.PHYSICIAN, Role.ADMIN)
  @Get(':id')
  detail(@Param('id', CaseIdPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.cases.getCaseDetail(id, user);
  }

  @Roles(Role.PHYSICIAN, Role.ADMIN)
  @Post()
  create(@Body() dto: CreateCaseDto, @CurrentUser() user: AuthUser, @Req() req: Request) {
    return this.cases.createSyntheticCase(dto, user, req.ip);
  }

  @Roles(Role.ADMIN)
  @Patch(':id/assignment')
  assign(@Param('id', CaseIdPipe) id: string, @Body() dto: AssignCaseDto, @CurrentUser() user: AuthUser, @Req() req: Request) {
    return this.cases.reassignCase(id, dto.physicianId, user.id, req.ip);
  }
}
