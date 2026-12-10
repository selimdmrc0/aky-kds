import { ForbiddenException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuthUser } from '../auth/current-user.decorator';

/**
 * Hekim yalnızca kendisine atanmış vakaları görebilir ve işleyebilir.
 * Yönetici tüm vakalara erişir.
 */
export function assertCaseAccess(user: AuthUser, assignedPhysicianId: string | null): void {
  if (user.role === Role.ADMIN) return;
  if (assignedPhysicianId !== user.id) {
    throw new ForbiddenException('Bu vaka size atanmamış.');
  }
}
