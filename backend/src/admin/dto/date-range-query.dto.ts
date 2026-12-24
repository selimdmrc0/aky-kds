import { ApiPropertyOptional } from '@nestjs/swagger';
import { Matches, IsOptional } from 'class-validator';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Yönetici raporları için tarih aralığı (her iki uç dahil, Türkiye saatiyle gün). */
export class DateRangeQueryDto {
  @ApiPropertyOptional({ example: '2026-12-01', description: 'Başlangıç günü (dahil), YYYY-AA-GG' })
  @IsOptional()
  @Matches(DAY, { message: 'from YYYY-AA-GG biçiminde olmalıdır.' })
  from?: string;

  @ApiPropertyOptional({ example: '2026-12-31', description: 'Bitiş günü (dahil), YYYY-AA-GG' })
  @IsOptional()
  @Matches(DAY, { message: 'to YYYY-AA-GG biçiminde olmalıdır.' })
  to?: string;
}
