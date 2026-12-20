import { Body, Controller, Get, HttpStatus, HttpCode, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { RequireAtLeastOneFieldPipe } from '../common/pipes/require-at-least-one-field.pipe';
import { Category } from '../storage/entities/category.entity';
import { CategoriesService } from './categories.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

@Controller('categories')
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  /** GET /api/categories - active categories, any authenticated user. */
  @Get()
  listActive(): Promise<Category[]> {
    return this.categoriesService.listActive();
  }

  /** POST /api/categories - dispatcher only. */
  @Post()
  @Roles(Role.DISPATCHER)
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateCategoryDto): Promise<Category> {
    return this.categoriesService.create(dto);
  }

  /** PATCH /api/categories/:id - update or deactivate (active=false), dispatcher only. */
  @Patch(':id')
  @Roles(Role.DISPATCHER)
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body(RequireAtLeastOneFieldPipe) dto: UpdateCategoryDto,
  ): Promise<Category> {
    return this.categoriesService.update(id, dto);
  }
}
