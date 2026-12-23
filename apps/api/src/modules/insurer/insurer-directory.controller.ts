import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { InsurerDirectoryService } from './insurer-directory.service';
import { ListInsurerDirectoryQueryDto } from './dto/insurer-directory.dto';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';

/**
 * The cross-office insurer directory.
 *
 * ONE route, and it is a GET. There is deliberately nothing else: no contract request, no
 * follow-up record, no "we approached them" note. Everything after the search happens
 * outside the system, and an endpoint that recorded an approach would be the first step
 * towards the system knowing which offices are talking to which companies — which is the
 * fact this whole boundary exists to keep private.
 *
 * `insurer.directory.read`, its own code rather than `insurer.read`. They answer opposite
 * questions: one is "who does my office deal with, on what terms", the other is "which
 * companies exist at all". Folding them together would mean an office could not be given
 * the market without also being given its own panel.
 */
@ApiTags('insurer')
@Controller('insurer-directory')
export class InsurerDirectoryController {
  constructor(private readonly directory: InsurerDirectoryService) {}

  /**
   * Every company any office has registered, one entry per company. Searchable by name in
   * either script and filterable by platform line code — "who writes engineering cover"
   * is the question the directory exists for, and it was unanswerable until the filter
   * landed. Never says which offices deal with any of them.
   */
  @RequirePermissions('insurer.directory.read')
  @Get()
  list(@Query() query: ListInsurerDirectoryQueryDto) {
    return this.directory.list(query);
  }

  /**
   * One company from the directory, by the key the list printed — walk findings A4 and A12.
   *
   * 🔴 THE SAME GATE AS THE LIST, AND THAT IS THE WHOLE POINT. The office administrator is the
   * only seeded role holding `insurer.create` and it does NOT hold `insurer.master.read`, so the
   * screen that registers a company cannot look it up in the master registry — the reader who
   * pressed «add this one» would meet a 403. ⛔ A grant is not the fix (rule 131); the same rows
   * under the same code, narrowed to one company, is.
   *
   * ⚠️ IT CANNOT WIDEN THE BOUNDARY. The directory VIEW is what holds «never say which offices
   * deal with whom», and this reads the same view through the same allow-list as the list does.
   */
  @RequirePermissions('insurer.directory.read')
  @Get(':directoryKey')
  get(@Param('directoryKey') directoryKey: string) {
    return this.directory.get(directoryKey);
  }
}
