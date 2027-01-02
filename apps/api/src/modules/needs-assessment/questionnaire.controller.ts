import {
  Body,
  Controller,
  Get,
  Param,
  ParseEnumPipe,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CustomerType } from '@ibms/db';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { PublishQuestionnaireDto } from './dto/questionnaire.dto';
import { QuestionnaireService } from './questionnaire.service';

/** Owner decision 252 item 1 — `/settings/needs-questionnaire`. Whoever fills an assessment reads its questions
 *  from `/needs-assessments/questionnaire`. */
@ApiTags('needs-assessments')
@Controller('needs-questionnaires')
export class QuestionnaireController {
  constructor(private readonly questionnaires: QuestionnaireService) {}

  @RequirePermissions('needs-questionnaire.manage')
  @Get('versions/:id')
  version(@Param('id', ParseUUIDPipe) id: string) {
    return this.questionnaires.version(id);
  }

  @RequirePermissions('needs-questionnaire.manage')
  @Get(':kind')
  read(@Param('kind', new ParseEnumPipe(CustomerType)) kind: CustomerType) {
    return this.questionnaires.read(kind);
  }

  @RequirePermissions('needs-questionnaire.manage')
  @Post(':kind/versions')
  publish(
    @Param('kind', new ParseEnumPipe(CustomerType)) kind: CustomerType,
    @Body() dto: PublishQuestionnaireDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.questionnaires.publish(kind, dto, user);
  }
}
