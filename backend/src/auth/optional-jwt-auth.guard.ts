import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

/** Oturum varsa req.user'ı doldurur, yoksa isteği reddetmez (req.user = null). */
@Injectable()
export class OptionalJwtAuthGuard extends AuthGuard('jwt') {
  handleRequest<TUser>(_err: unknown, user: TUser | false): TUser | null {
    return user || null;
  }
}
