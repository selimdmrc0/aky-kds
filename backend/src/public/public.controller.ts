import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  PayloadTooLargeException,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { SkipThrottle, Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { memoryStorage } from 'multer';
import { EvaluateDto } from './dto/evaluate.dto';
import { PublicService } from './public.service';

const MAX_BYTES = Number(process.env.UPLOAD_MAX_BYTES ?? 2 * 1024 * 1024);
const PER_MIN = Number(process.env.PUBLIC_RATE_LIMIT_PER_MIN ?? 10);

/**
 * Halka açık tahlil yükleme / ön değerlendirme uçları. Giriş gerektirmez.
 * IP başına dakikada PUBLIC_RATE_LIMIT_PER_MIN istek; dosya en fazla UPLOAD_MAX_BYTES.
 * Hiçbir uç veritabanına veya denetim kaydına yazmaz.
 */
@UseGuards(ThrottlerGuard)
@Throttle({ default: { ttl: 60_000, limit: PER_MIN } })
@Controller('public')
export class PublicController {
  constructor(private readonly service: PublicService) {}

  @SkipThrottle()
  @Get('lab-tests')
  labTests() {
    return this.service.listLabTests();
  }

  @Post('parse')
  @HttpCode(200)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(), // dosya diske yazılmaz
      limits: { fileSize: MAX_BYTES, files: 1 },
    }),
  )
  async parse(@UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('Dosya seçilmedi.');
    if (file.size > MAX_BYTES) throw new PayloadTooLargeException('Dosya çok büyük.');
    return this.service.parseUpload(file.buffer);
  }

  @Post('evaluate')
  @HttpCode(200)
  evaluate(@Body() dto: EvaluateDto) {
    return this.service.evaluate(dto);
  }
}
