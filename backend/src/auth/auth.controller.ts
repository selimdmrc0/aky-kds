import { Body, Controller, Get, HttpCode, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { Request, Response } from 'express';
import { AuthService } from './auth.service';
import { AuthUser, CurrentUser } from './current-user.decorator';
import { LoginDto } from './dto/login.dto';
import { JwtAuthGuard } from './jwt-auth.guard';
import { SESSION_COOKIE, sessionCookieOptions } from './session-cookie';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  // Kaba kuvvet denemelerine karşı IP başına dakikada LOGIN_RATE_LIMIT_PER_MIN deneme.
  @UseGuards(ThrottlerGuard)
  @Post('login')
  async login(@Body() dto: LoginDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const result = await this.authService.login(dto.email, dto.password, req.ip);
    res.cookie(SESSION_COOKIE, result.accessToken, sessionCookieOptions(result.expiresInMs));
    // accessToken gövdede de döner (API istemcileri ve testler için); tarayıcı arayüzü onu saklamaz.
    return { accessToken: result.accessToken, user: result.user };
  }

  /** Oturum çerezini siler. Oturum açık olmasa da 204 döner. */
  @Post('logout')
  @HttpCode(204)
  logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie(SESSION_COOKIE, sessionCookieOptions());
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return user;
  }
}
