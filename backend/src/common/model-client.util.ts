import { ConfigService } from '@nestjs/config';

/**
 * Model servisine (FastAPI) giden istek başlıkları. MODEL_SERVICE_KEY tanımlıysa
 * `X-Service-Key` olarak eklenir; model servisi aynı anahtar olmadan /v1/predict'i reddeder.
 */
export function modelServiceHeaders(config: ConfigService): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const key = config.get<string>('MODEL_SERVICE_KEY');
  if (key) headers['X-Service-Key'] = key;
  return headers;
}
