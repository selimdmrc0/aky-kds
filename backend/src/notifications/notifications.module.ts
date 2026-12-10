import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { NotificationsService } from './notifications.service';

@Module({
  imports: [AuditModule],
  providers: [NotificationsService],
  exports: [NotificationsService],
})
export class NotificationsModule {}
