import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { setupSwagger } from './swagger';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);

  const jwtSecret = config.get<string>('JWT_SECRET');
  if (!jwtSecret) {
    throw new Error('JWT_SECRET tanımlı değil. backend/.env dosyasına güçlü bir değer ekleyin.');
  }
  if (jwtSecret === 'degistir-bunu' || jwtSecret.length < 16) {
    console.warn('UYARI: JWT_SECRET zayıf veya örnek değer. Yalnızca yerel geliştirme için uygundur.');
  }

  // Docker/nginx arkasında gerçek istemci IP'si (giriş hız sınırı ve denetim kaydı için).
  if (config.get<string>('TRUST_PROXY') === '1') {
    app.getHttpAdapter().getInstance().set('trust proxy', 1);
  }

  app.setGlobalPrefix('api');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.enableCors({
    origin: config.get<string>('CORS_ORIGIN', 'http://localhost:5173').split(','),
    credentials: true,
  });

  setupSwagger(app);

  const port = Number(config.get<string>('PORT', '3000'));
  await app.listen(port);
  console.log(`AKY-KDS Backend çalışıyor: http://localhost:${port}/api (belgeler: /api/docs)`);
}

bootstrap();
