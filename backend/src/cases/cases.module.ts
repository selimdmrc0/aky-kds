import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { PredictionsModule } from '../predictions/predictions.module';
import { CasesController } from './cases.controller';
import { CasesService } from './cases.service';

@Module({
  imports: [AuditModule, PredictionsModule],
  controllers: [CasesController],
  providers: [CasesService],
  exports: [CasesService],
})
export class CasesModule {}
