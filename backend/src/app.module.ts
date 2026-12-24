import { Controller, Get, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { PublicModule } from './public/public.module';
import { AdminModule } from './admin/admin.module';
import { AuditModule } from './audit/audit.module';
import { AuthModule } from './auth/auth.module';
import { CasesModule } from './cases/cases.module';
import { CatalogModule } from './catalog/catalog.module';
import { DecisionsModule } from './decisions/decisions.module';
import { NotificationsModule } from './notifications/notifications.module';
import { PredictionsModule } from './predictions/predictions.module';
import { PrismaModule } from './prisma/prisma.module';
import { PrismaService } from './prisma/prisma.service';

@Controller('health')
class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async health() {
    await this.prisma.$queryRaw`SELECT 1`;
    return { status: 'ok', service: 'aky-kds-backend' };
  }
}

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    // Yalnızca @UseGuards(ThrottlerGuard) olan uçlarda (giriş) uygulanır.
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => [
        { ttl: 60_000, limit: Number(config.get<string>('LOGIN_RATE_LIMIT_PER_MIN', '10')) },
      ],
    }),
    PrismaModule,
    AuditModule,
    AuthModule,
    CatalogModule,
    NotificationsModule,
    PredictionsModule,
    CasesModule,
    DecisionsModule,
    AdminModule,
    PublicModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
