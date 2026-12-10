import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { DecisionReason, DecisionType } from '@prisma/client';

export class CreateDecisionDto {
  @IsEnum(DecisionType)
  type!: DecisionType;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  selectedSpecialtyId?: number | null;

  @IsOptional()
  @IsEnum(DecisionReason)
  reason?: DecisionReason;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  timeToDecisionMs?: number;
}
