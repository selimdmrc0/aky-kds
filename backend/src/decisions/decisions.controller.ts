import { ApiBearerAuth, ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Param, Post, Req, UseGuards } from '@nestjs/common';
import { Role } from '@prisma/client';
import { Request } from 'express';
import { AuthUser, CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { CaseIdPipe } from '../common/case-id.pipe';
import { DecisionsService } from './decisions.service';
import { CreateDecisionDto } from './dto/create-decision.dto';

@ApiTags('Hekim kararı')
@ApiCookieAuth()
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('cases')
export class DecisionsController {
  constructor(private readonly decisions: DecisionsService) {}

  @Roles(Role.PHYSICIAN)
  @Post(':id/decision')
  decide(
    @Param('id', CaseIdPipe) id: string,
    @Body() dto: CreateDecisionDto,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.decisions.submitDecision(id, user.id, dto, req.ip);
  }
}
