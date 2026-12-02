import { ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { User } from './user.entity.js';

@Injectable()
export class UsersService {
  constructor(@InjectRepository(User) private repo: Repository<User>) {}

  async create(email: string, name: string, password: string) {
    if (await this.repo.findOne({ where: { email } })) {
      throw new ConflictException('Email already registered');
    } 
    const passwordHash = await bcrypt.hash(password, 10);
    const user = await this.repo.save(
      this.repo.create({ email, name, passwordHash }),
    );
    const { passwordHash: _, ...safe } = user;
    return safe;
  }

  findByEmail(email: string) {
    // passwordHash is select:false, so add it explicitly for login checks
    return this.repo
      .createQueryBuilder('u')
      .addSelect('u.passwordHash')
      .where('u.email = :email', { email })
      .getOne();
  }

  findById(id: number) {
    return this.repo.findOne({ where: { id } });
  }
}
