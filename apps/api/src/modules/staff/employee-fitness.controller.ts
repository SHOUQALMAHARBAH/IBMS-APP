import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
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
import { streamed } from '../regulatory-returns/regulatory-shared';
import {
  AddEntryPaperDto,
  ExamDto,
  ExperienceDto,
  FitnessStandingDto,
  QualificationDto,
  WithdrawFitnessEntryDto,
  YearlyDeclarationDto,
} from './dto/staff.dto';
import { EmployeeFitnessService } from './employee-fitness.service';

/** MODULE 16 items 2–4, 6 and 7 — `/employees/:id/fitness`: the regulated side of an employee's file. */
@ApiTags('staff')
@Controller('employees')
export class EmployeeFitnessController {
  constructor(private readonly fitness: EmployeeFitnessService) {}

  @RequirePermissions('employee.fitness.read')
  @Get(':id/fitness')
  view(@Param('id', ParseUUIDPipe) id: string) {
    return this.fitness.view(id);
  }

  @RequirePermissions('employee.fitness.read')
  @Get(':id/fitness/papers/:documentId')
  async paper(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('documentId', ParseUUIDPipe) documentId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    return streamed(
      await this.fitness.paper(id, documentId, user.id),
      response,
    );
  }

  @RequirePermissions('employee.fitness.manage')
  @Post(':id/fitness/papers')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 8 * 1024 * 1024, files: 1 },
    }),
  )
  uploadPaper(
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.fitness.uploadPaper(file, user.id);
  }

  @RequirePermissions('employee.fitness.manage')
  @Patch(':id/fitness/standing')
  setStanding(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: FitnessStandingDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.fitness.setStanding(id, dto, user.id);
  }

  @RequirePermissions('employee.fitness.manage')
  @Post(':id/fitness/qualifications')
  addQualification(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: QualificationDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.fitness.addQualification(id, dto, user.id);
  }

  @RequirePermissions('employee.fitness.manage')
  @Post(':id/fitness/experiences')
  addExperience(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ExperienceDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.fitness.addExperience(id, dto, user.id);
  }

  @RequirePermissions('employee.fitness.manage')
  @Post(':id/fitness/exams')
  addExam(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ExamDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.fitness.addExam(id, dto, user.id);
  }

  @RequirePermissions('employee.fitness.manage')
  @Post(':id/fitness/declarations')
  addDeclaration(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: YearlyDeclarationDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.fitness.addDeclaration(id, dto, user.id);
  }

  @RequirePermissions('employee.fitness.manage')
  @Post(':id/fitness/entry-papers')
  addEntryPaper(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddEntryPaperDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.fitness.addEntryPaper(id, dto, user.id);
  }

  @RequirePermissions('employee.fitness.manage')
  @Post(':id/fitness/withdrawals')
  withdraw(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: WithdrawFitnessEntryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.fitness.withdraw(id, dto, user.id);
  }
}
