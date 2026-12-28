import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import {
  RecordCourseDto,
  WithdrawCourseDto,
  YearQueryDto,
} from './dto/regulatory-returns.dto';
import { streamed } from './regulatory-shared';
import { TrainingService } from './training.service';

/**
 * MODULE 12 part 2 — `/training`: the one training register and the yearly counter.
 * Reading is `training.read`; recording stays on the code that always recorded training.
 */
@ApiTags('training')
@Controller('training')
export class TrainingController {
  constructor(private readonly training: TrainingService) {}

  @RequirePermissions('training.read', 'training.record')
  @Get()
  register(@Query() query: YearQueryDto) {
    return this.training.register(query.year);
  }

  @RequirePermissions('training.record')
  @Post('courses')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 8 * 1024 * 1024, files: 1 },
    }),
  )
  record(
    @Body() dto: RecordCourseDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.training.record(dto, file, user.id);
  }

  @RequirePermissions('training.record')
  @Post('courses/:id/withdrawal')
  withdraw(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: WithdrawCourseDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.training.withdraw(id, dto, user.id);
  }

  @RequirePermissions('training.read', 'training.record')
  @Get('courses/:id/certificate')
  async certificate(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    return streamed(await this.training.certificate(id, user.id), response);
  }
}
