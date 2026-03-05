import { ApiProperty } from '@nestjs/swagger';
import { IsNumber, IsPositive, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class AddToCartDto {
  @ApiProperty({ example: 1, description: 'ID продукта' })
  @IsNumber()
  @IsPositive()
  @Type(() => Number)
  productId: number;

  @ApiProperty({ example: 2, description: 'Количество' })
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  quantity: number;
}

export class UpdateCartDto {
  @ApiProperty({ example: 3, description: 'Новое количество (0 = удалить)' })
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  quantity: number;
}
