import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { SESSION_COOKIE } from './auth/session-cookie';

/**
 * API belgesi: /api/docs (arayüz) ve /api/docs-json (OpenAPI JSON).
 * "Authorize" ile POST /api/auth/login yanıtındaki accessToken girilerek korumalı uçlar denenebilir.
 */
export function setupSwagger(app: INestApplication): void {
  const config = new DocumentBuilder()
    .setTitle('AKY-KDS API')
    .setDescription(
      'Anormal Klinik Yönlendirme Karar Destek Sistemi. Hekim/yönetici uçları oturum gerektirir ' +
        `(tarayıcıda httpOnly "${SESSION_COOKIE}" çerezi, API istemcilerinde Bearer belirteci). ` +
        '"Halka açık" uçlar giriş gerektirmez; tahlil değerlerini saklamaz.',
    )
    .setVersion('5.0')
    .addBearerAuth()
    .addCookieAuth(SESSION_COOKIE)
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document, {
    jsonDocumentUrl: 'api/docs-json',
    customSiteTitle: 'AKY-KDS API belgesi',
  });
}
