import { Controller, Get } from '@nestjs/common';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import { ReportsService } from './reports.service';

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly reportsService: ReportsService) {}

  /** GET /api/dashboard - the summary matches the caller's role. */
  @Get()
  getDashboard(@CurrentUser() actor: AuthenticatedUser): Promise<Record<string, unknown>> {
    return this.reportsService.getDashboard(actor);
  }
}
