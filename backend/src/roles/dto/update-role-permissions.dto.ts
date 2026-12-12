import { ApiProperty } from '@nestjs/swagger';
import { IsArray, IsString } from 'class-validator';

export class UpdateRolePermissionsDto {
  @ApiProperty({ type: [String], example: ['orders:read', 'orders:create'] })
  @IsArray()
  @IsString({ each: true })
  permissionKeys!: string[];
}
