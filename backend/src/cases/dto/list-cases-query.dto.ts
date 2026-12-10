import { CaseStatus, PredictionStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class ListCasesQueryDto {
  @IsOptional()
  @IsEnum(CaseStatus, { message: 'Geçersiz vaka durumu.' })
  status?: CaseStatus;

  @IsOptional()
  @IsEnum(PredictionStatus, { message: 'Geçersiz model durumu.' })
  predictionStatus?: PredictionStatus;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;
}
