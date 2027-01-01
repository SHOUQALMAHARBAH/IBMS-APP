import { IsUUID } from 'class-validator';

export class OwnerDepartmentDto {
  @IsUUID()
  ownerDepartmentId!: string;
}
