import { Controller, Get, NotFoundException } from '@nestjs/common';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import { PublicUser, UsersService } from './users.service';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  /** GET /api/users/me - the profile of the logged-in user (never includes the password hash). */
  @Get('me')
  async getMyProfile(@CurrentUser() actor: AuthenticatedUser): Promise<PublicUser> {
    const user = await this.usersService.findById(actor.id);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return this.usersService.toPublicUser(user);
  }
}
