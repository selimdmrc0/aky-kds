import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  Equals,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class PublicLabDto {
  @IsString()
  @MaxLength(20)
  code!: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0, { message: 'Tahlil değeri negatif olamaz.' })
  value!: number;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  unit?: string;
}

export class EvaluateDto {
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(120)
  age!: number;

  @IsIn(['MALE', 'FEMALE'])
  sex!: 'MALE' | 'FEMALE';

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(60)
  @ValidateNested({ each: true })
  @Type(() => PublicLabDto)
  labs!: PublicLabDto[];

  /** Kullanıcı uyarıyı okuyup onay kutusunu işaretlemiş olmalı */
  @IsBoolean()
  @Equals(true, { message: 'Devam etmek için bilgilendirme metnini onaylamalısınız.' })
  consent!: boolean;
}
