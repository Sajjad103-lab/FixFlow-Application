import { Controller, Get } from '@nestjs/common';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { ReportsService, TechnicianRating } from './reports.service';

@Controller('reports')
@Roles(Role.DISPATCHER)
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  /** GET /api/reports/technicians - feedback count and average rating per technician (dispatcher only). */
  @Get('technicians')
  getTechnicianRatings(): Promise<TechnicianRating[]> {
    return this.reportsService.getTechnicianRatings();
  }
}
