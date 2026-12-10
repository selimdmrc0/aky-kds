import { CaseStatus, PredictionStatus } from '@prisma/client';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';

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
}
