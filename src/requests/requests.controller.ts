import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { lifecycleTrace } from '../common/context/lifecycle-trace';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import { RequireAtLeastOneFieldPipe } from '../common/pipes/require-at-least-one-field.pipe';
import { Feedback } from '../storage/entities/feedback.entity';
import { AssignRequestDto } from './dto/assign-request.dto';
import { CreateRequestDto } from './dto/create-request.dto';
import { ListRequestsQueryDto } from './dto/list-requests-query.dto';
import { ReopenRequestDto } from './dto/reopen-request.dto';
import { ResolveRequestDto } from './dto/resolve-request.dto';
import { SubmitFeedbackDto } from './dto/submit-feedback.dto';
import { UpdateRequestDto } from './dto/update-request.dto';
import { FeedbackService } from './feedback.service';
import { PaginatedRequests, RequestDetailsResponse, RequestResponse } from './request-response.types';
import { RequestsService } from './requests.service';

/** Thin controller: reads HTTP input, calls the service, returns the result. Rules live in the services. */
@Controller('requests')
export class RequestsController {
  constructor(
    private readonly requestsService: RequestsService,
    private readonly feedbackService: FeedbackService,
  ) {}

  /** POST /api/requests - this is the instrumented route for the lifecycle evidence. */
  @Post()
  @Roles(Role.REQUESTER)
  @HttpCode(HttpStatus.CREATED)
  create(@CurrentUser() actor: AuthenticatedUser, @Body() dto: CreateRequestDto): Promise<RequestResponse> {
    lifecycleTrace('CONTROLLER   RequestsController.create: handler runs');
    return this.requestsService.createRequest(actor, dto);
  }

  @Get()
  list(@CurrentUser() actor: AuthenticatedUser, @Query() query: ListRequestsQueryDto): Promise<PaginatedRequests> {
    return this.requestsService.listRequests(actor, query);
  }

  @Get(':id')
  details(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<RequestDetailsResponse> {
    return this.requestsService.getRequestDetails(actor, id);
  }

  @Patch(':id')
  @Roles(Role.REQUESTER)
  update(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
    @Body(RequireAtLeastOneFieldPipe) dto: UpdateRequestDto,
  ): Promise<RequestResponse> {
    return this.requestsService.updateRequest(actor, id, dto);
  }

  @Post(':id/cancel')
  @Roles(Role.REQUESTER)
  @HttpCode(HttpStatus.OK)
  cancel(@CurrentUser() actor: AuthenticatedUser, @Param('id', ParseIntPipe) id: number): Promise<RequestResponse> {
    return this.requestsService.cancelRequest(actor, id);
  }

  @Post(':id/assign')
  @Roles(Role.DISPATCHER)
  @HttpCode(HttpStatus.OK)
  assign(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AssignRequestDto,
  ): Promise<RequestResponse> {
    return this.requestsService.assignRequest(actor, id, dto);
  }

  @Post(':id/start')
  @Roles(Role.TECHNICIAN)
  @HttpCode(HttpStatus.OK)
  start(@CurrentUser() actor: AuthenticatedUser, @Param('id', ParseIntPipe) id: number): Promise<RequestResponse> {
    return this.requestsService.startRequest(actor, id);
  }

  @Post(':id/resolve')
  @Roles(Role.TECHNICIAN)
  @HttpCode(HttpStatus.OK)
  resolve(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ResolveRequestDto,
  ): Promise<RequestResponse> {
    return this.requestsService.resolveRequest(actor, id, dto);
  }

  @Post(':id/close')
  @Roles(Role.REQUESTER)
  @HttpCode(HttpStatus.OK)
  close(@CurrentUser() actor: AuthenticatedUser, @Param('id', ParseIntPipe) id: number): Promise<RequestResponse> {
    return this.requestsService.closeRequest(actor, id);
  }

  @Post(':id/reopen')
  @Roles(Role.REQUESTER)
  @HttpCode(HttpStatus.OK)
  reopen(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReopenRequestDto,
  ): Promise<RequestResponse> {
    return this.requestsService.reopenRequest(actor, id, dto);
  }

  @Post(':id/feedback')
  @Roles(Role.REQUESTER)
  @HttpCode(HttpStatus.CREATED)
  submitFeedback(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SubmitFeedbackDto,
  ): Promise<Feedback> {
    return this.feedbackService.submitFeedback(actor, id, dto);
  }
}
