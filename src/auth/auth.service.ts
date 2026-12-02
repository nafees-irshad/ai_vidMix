import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcrypt';
import { UsersService } from '../users/users.service.js';
import { SignupDto } from './dto/signup.dto.js';
import { LoginDto } from './dto/login.dto.js';

@Injectable()
export class AuthService {
  constructor(
    private users: UsersService,
    private jwt: JwtService,
  ) {}

  private sign(user: { id: number; email: string; role: string }) {
    return this.jwt.signAsync({
      sub: user.id,
      email: user.email,
      role: user.role,
    });
  }

  async signup(dto: SignupDto) {
    const user = await this.users.create(dto.email, dto.name, dto.password);
    return { user, accessToken: await this.sign(user) };
  }

  async login(dto: LoginDto) {
    const user = await this.users.findByEmail(dto.email);
    // same error for unknown email and wrong password, so emails can't be probed
    const valid = user
      ? await bcrypt.compare(dto.password, user.passwordHash)
      : false;
    if (!user || !valid)
      throw new UnauthorizedException('Invalid email or password');

    const { passwordHash: _, ...safe } = user;
    return { user: safe, accessToken: await this.sign(user) };
  }
}
