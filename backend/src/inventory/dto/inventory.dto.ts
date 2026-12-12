import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { StockMovementType } from '@prisma/client';
import { IsEnum, IsInt, IsOptional, IsString, IsUUID, Min } from 'class-validator';

export class StockReceiptDto {
  @ApiProperty()
  @IsUUID()
  productId!: string;

  @ApiProperty({ example: 100 })
  @IsInt()
  @Min(1)
  quantity!: number;

  @ApiPropertyOptional({
    enum: [
      StockMovementType.PURCHASE_RECEIPT,
      StockMovementType.OPENING_STOCK,
      StockMovementType.RETURN_IN,
    ],
    default: StockMovementType.PURCHASE_RECEIPT,
  })
  @IsOptional()
  @IsEnum(StockMovementType)
  movementType?: StockMovementType;

  @ApiPropertyOptional({ example: 'PO-2026-001' })
  @IsOptional()
  @IsString()
  referenceId?: string;

  @ApiPropertyOptional({ example: 'Received from supplier' })
  @IsOptional()
  @IsString()
  reason?: string;
}

export class StockAdjustmentDto {
  @ApiProperty()
  @IsUUID()
  productId!: string;

  @ApiProperty({ example: 5 })
  @IsInt()
  @Min(1)
  quantity!: number;

  @ApiProperty({
    enum: [
      StockMovementType.ADJUSTMENT_IN,
      StockMovementType.ADJUSTMENT_OUT,
      StockMovementType.DAMAGED,
    ],
  })
  @IsEnum(StockMovementType)
  movementType!: StockMovementType;

  @ApiProperty({ example: 'Damaged during unloading' })
  @IsString()
  reason!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  referenceId?: string;
}

export class StockDispatchDto {
  @ApiProperty()
  @IsUUID()
  productId!: string;

  @ApiProperty({ example: 20 })
  @IsInt()
  @Min(1)
  quantity!: number;

  @ApiPropertyOptional({ example: 'SO-2026-001' })
  @IsOptional()
  @IsString()
  referenceId?: string;

  @ApiPropertyOptional({ example: 'Manual warehouse dispatch' })
  @IsOptional()
  @IsString()
  reason?: string;
}
