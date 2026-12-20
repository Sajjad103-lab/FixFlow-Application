import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PublicUser, UsersService } from '../users/users.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

export interface LoginResult {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: string;
  user: PublicUser;
}

// A valid bcrypt hash of a random string. It is compared when the email is unknown,
// so "unknown email" and "wrong password" take a similar time and return the same message.
const DUMMY_PASSWORD_HASH = bcrypt.hashSync('not-a-real-password-0', 4);

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  register(dto: RegisterDto): Promise<PublicUser> {
    return this.usersService.registerRequester(dto);
  }

  async login(dto: LoginDto): Promise<LoginResult> {
    const user = await this.usersService.findByEmail(dto.email);
    const passwordIsCorrect = await this.usersService.verifyPassword(
      dto.password,
      user ? user.passwordHash : DUMMY_PASSWORD_HASH,
    );
    if (!user || !passwordIsCorrect) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const accessToken = await this.jwtService.signAsync({ sub: user.id, role: user.role });
    return {
      accessToken,
      tokenType: 'Bearer',
      expiresIn: this.configService.get<string>('JWT_EXPIRES_IN') ?? '1h',
      user: this.usersService.toPublicUser(user),
    };
  }
}
