import { ApiProperty } from '@nestjs/swagger'
import { IsBoolean, IsNotEmpty, IsOptional, IsString, Matches } from 'class-validator'

export class SaveFleetVehicleDto {
  @ApiProperty({ example: '68A12345' })
  @IsString()
  @IsNotEmpty()
  plate: string

  @ApiProperty({ example: '2027-12-31' })
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Ngày hết hạn bảo hiểm phải theo định dạng YYYY-MM-DD' })
  insuranceUntil: string

  @ApiProperty({ example: 'DK-PQ-2026-001' })
  @IsString()
  @IsNotEmpty()
  registrationReference: string

  @ApiProperty({ example: false })
  @IsBoolean()
  maintenance: boolean
}

export class FleetHandoverDto {
  @ApiProperty({ example: 'veh_123' })
  @IsString()
  @IsNotEmpty()
  vehicleId: string

  @ApiProperty({ example: 'HD-2026-01' })
  @IsString()
  @IsNotEmpty()
  contractReference: string

  @ApiProperty({ example: 'Sân bay Phú Quốc' })
  @IsString()
  @IsNotEmpty()
  pickupLocation: string

  @ApiProperty({ example: true })
  @IsBoolean()
  driverChecked: boolean
}

export class FleetReturnDto {
  @IsOptional()
  @IsString()
  vehicleId?: string

  @ApiProperty({ example: 'Xe nguyên vẹn, đầy bình xăng' })
  @IsString()
  @IsNotEmpty()
  note: string

  @ApiProperty({ example: false })
  @IsBoolean()
  maintenance: boolean

  @ApiProperty({ example: false })
  @IsBoolean()
  cashCollected: boolean
}

export class AdminVerifyFleetVehicleDto {
  @ApiProperty({ example: 'DK-PQ-2026-001' })
  @IsString()
  @IsNotEmpty()
  registrationReference: string

  @ApiProperty({ example: '2027-12-31' })
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Ngày hết hạn bảo hiểm phải theo định dạng YYYY-MM-DD' })
  insuranceUntil: string
}
