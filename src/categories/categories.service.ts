import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Category } from '../storage/entities/category.entity';
import { FixFlowStore } from '../storage/fixflow-store.interface';
import { FIXFLOW_STORE } from '../storage/fixflow-store.token';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

@Injectable()
export class CategoriesService {
  constructor(@Inject(FIXFLOW_STORE) private readonly store: FixFlowStore) {}

  /** Any authenticated user sees active categories only, ordered by ID. */
  async listActive(): Promise<Category[]> {
    const categories = await this.store.findAllCategories();
    return categories.filter((category) => category.active).sort((a, b) => a.id - b.id);
  }

  create(dto: CreateCategoryDto): Promise<Category> {
    return this.store.runExclusive(async () => {
      if (await this.store.findCategoryByName(dto.name)) {
        throw new ConflictException('A category with this name already exists');
      }
      const now = new Date().toISOString();
      return this.store.insertCategory({
        name: dto.name,
        description: dto.description,
        active: dto.active ?? true,
        createdAt: now,
        updatedAt: now,
      });
    });
  }

  /** Updates fields and also deactivates/reactivates (active). Existing requests keep their category. */
  update(id: number, dto: UpdateCategoryDto): Promise<Category> {
    return this.store.runExclusive(async () => {
      const category = await this.store.findCategoryById(id);
      if (!category) {
        throw new NotFoundException(`Category ${id} was not found`);
      }
      if (dto.name !== undefined) {
        const sameName = await this.store.findCategoryByName(dto.name);
        if (sameName && sameName.id !== id) {
          throw new ConflictException('A category with this name already exists');
        }
        category.name = dto.name;
      }
      if (dto.description !== undefined) {
        category.description = dto.description;
      }
      if (dto.active !== undefined) {
        category.active = dto.active;
      }
      category.updatedAt = new Date().toISOString();
      return this.store.updateCategory(category);
    });
  }

  /** Used by RequestsService: new or edited requests may only use an existing, active category. */
  async requireActiveCategory(categoryId: number): Promise<Category> {
    const category = await this.store.findCategoryById(categoryId);
    if (!category) {
      throw new BadRequestException(`Category ${categoryId} does not exist`);
    }
    if (!category.active) {
      throw new BadRequestException(`Category ${categoryId} is deactivated and cannot be used for new requests`);
    }
    return category;
  }

  findById(categoryId: number): Promise<Category | null> {
    return this.store.findCategoryById(categoryId);
  }
}
