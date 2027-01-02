import { Controller, Get, Query, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { generated } from '../regulatory-returns/regulatory-shared';
import { FieldGradeFilterDto, FieldGradeQueryDto } from './dto';
import { FieldGradeService } from './field-grade.service';

@ApiTags('field-grades')
@Controller('field-grades')
export class FieldGradeController {
  constructor(private readonly grades: FieldGradeService) {}

  @RequirePermissions('field-grade.read')
  @Get()
  list(
    @Query() query: FieldGradeQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.grades.list(query, actor);
  }

  @RequirePermissions('field-grade.read')
  @Get('file')
  async file(
    @Query() query: FieldGradeFilterDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    return generated(await this.grades.file(query, actor), response);
  }
}
