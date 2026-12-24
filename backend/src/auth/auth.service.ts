import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly audit: AuditService,
  ) {}

  async login(email: string, password: string, ipAddress?: string | null) {
    const user = await this.prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
    if (!user || !user.isActive) {
      throw new UnauthorizedException('E-posta veya parola hatalı.');
    }
    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException('E-posta veya parola hatalı.');
    }

    const accessToken = await this.jwtService.signAsync({
      sub: user.id,
      email: user.email,
      role: user.role,
    });

    await this.audit.append({
      actorId: user.id,
      action: 'LOGIN',
      entityType: 'User',
      entityId: user.id,
      payload: { email: user.email, role: user.role },
      ipAddress: ipAddress ?? null,
    });

    const { exp } = this.jwtService.decode(accessToken) as { exp?: number };
    return {
      accessToken,
      expiresInMs: exp ? exp * 1000 - Date.now() : undefined,
      user: { id: user.id, email: user.email, fullName: user.fullName, role: user.role },
    };
  }
}
