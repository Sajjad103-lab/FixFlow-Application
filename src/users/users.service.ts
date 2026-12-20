import { ConflictException, Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import { Role } from '../common/enums/role.enum';
import { User } from '../storage/entities/user.entity';
import { FixFlowStore } from '../storage/fixflow-store.interface';
import { FIXFLOW_STORE } from '../storage/fixflow-store.token';

/** A user without the password hash. This is the only user shape that is ever returned by the API. */
export interface PublicUser {
  id: number;
  fullName: string;
  email: string;
  role: Role;
  supportedCategoryIds?: number[];
  createdAt: string;
}

export interface CreateUserInput {
  fullName: string;
  email: string;
  password: string;
  role: Role;
  supportedCategoryIds?: number[];
}

@Injectable()
export class UsersService {
  private readonly bcryptRounds: number;

  constructor(
    @Inject(FIXFLOW_STORE) private readonly store: FixFlowStore,
    configService: ConfigService,
  ) {
    const configuredRounds = Number(configService.get<string>('BCRYPT_ROUNDS') ?? 10);
    this.bcryptRounds = Number.isInteger(configuredRounds) && configuredRounds >= 4 ? configuredRounds : 10;
  }

  normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  /** Public registration: the role is always REQUESTER, whatever the caller sends. */
  registerRequester(input: { fullName: string; email: string; password: string }): Promise<PublicUser> {
    return this.createUser({ ...input, role: Role.REQUESTER });
  }

  /**
   * Creates any user. Only code (registration and the seed command) calls this - no HTTP route exposes the role.
   * The duplicate-email check and the insert run inside one exclusive operation, so two simultaneous
   * registrations with the same email cannot both succeed.
   */
  async createUser(input: CreateUserInput): Promise<PublicUser> {
    const email = this.normalizeEmail(input.email);
    const passwordHash = await bcrypt.hash(input.password, this.bcryptRounds);

    const user = await this.store.runExclusive(async () => {
      if (await this.store.findUserByEmail(email)) {
        throw new ConflictException('An account with this email already exists');
      }
      return this.store.insertUser({
        fullName: input.fullName.trim(),
        email,
        passwordHash,
        role: input.role,
        supportedCategoryIds: input.supportedCategoryIds ?? [],
        createdAt: new Date().toISOString(),
      });
    });
    return this.toPublicUser(user);
  }

  findById(id: number): Promise<User | null> {
    return this.store.findUserById(id);
  }

  findByEmail(email: string): Promise<User | null> {
    return this.store.findUserByEmail(this.normalizeEmail(email));
  }

  findTechnicians(): Promise<User[]> {
    return this.store.findUsersByRole(Role.TECHNICIAN);
  }

  verifyPassword(plainPassword: string, passwordHash: string): Promise<boolean> {
    return bcrypt.compare(plainPassword, passwordHash);
  }

  toPublicUser(user: User): PublicUser {
    const publicUser: PublicUser = {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      createdAt: user.createdAt,
    };
    if (user.role === Role.TECHNICIAN) {
      publicUser.supportedCategoryIds = user.supportedCategoryIds;
    }
    return publicUser;
  }
}
