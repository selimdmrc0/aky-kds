import { ApiBearerAuth, ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { Controller, Param, Post, Req, UseGuards } from '@nestjs/common';
import { Role } from '@prisma/client';
import { Request } from 'express';
import { AuthUser, CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { CaseIdPipe } from '../common/case-id.pipe';
import { PredictionsService } from './predictions.service';

@ApiTags('Model tahmini')
@ApiCookieAuth()
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.PHYSICIAN, Role.ADMIN)
@Controller('cases')
export class PredictionsController {
  constructor(private readonly predictions: PredictionsService) {}

  @Post(':id/predict')
  predict(@Param('id', CaseIdPipe) id: string, @CurrentUser() user: AuthUser, @Req() req: Request) {
    return this.predictions.predictForCase(id, user.id, req.ip, user);
  }
}
