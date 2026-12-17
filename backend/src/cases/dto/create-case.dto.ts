import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { Sex } from '@prisma/client';

export class LabInputDto {
  @IsString()
  code!: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0, { message: 'Tahlil değeri negatif olamaz.' })
  value!: number;

  /** Girilen birim; verilmezse standart birim kabul edilir. Bkz. GET /catalog/lab-tests → units */
  @IsOptional()
  @IsString()
  unit?: string;
}

export class CreateCaseDto {
  @IsOptional()
  @IsString()
  protocolNo?: string;

  @Type(() => Number)
  @IsInt()
  @Min(1900)
  birthYear!: number; // üst sınır servis katmanında (yaş ≥ 0) kontrol edilir

  @IsEnum(Sex)
  sex!: Sex;

  @IsOptional()
  @IsString()
  phoneMasked?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => LabInputDto)
  labs!: LabInputDto[];

  @IsOptional()
  @IsBoolean()
  autoPredict?: boolean;
}
