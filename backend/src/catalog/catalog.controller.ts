import { Controller, Get, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PrismaService } from '../prisma/prisma.service';

@UseGuards(JwtAuthGuard)
@Controller('catalog')
export class CatalogController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('specialties')
  listSpecialties() {
    return this.prisma.specialty.findMany({
      where: { isActive: true },
      orderBy: { id: 'asc' },
    });
  }

  @Get('lab-tests')
  listLabTests() {
    return this.prisma.labTest.findMany({
      orderBy: [{ requiredCore: 'desc' }, { id: 'asc' }],
      include: { referenceRanges: true },
    });
  }
}
