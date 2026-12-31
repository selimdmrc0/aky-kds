import { ApiBearerAuth, ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { Controller, Get, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { getUnitCatalog } from '../common/units.util';
import { PrismaService } from '../prisma/prisma.service';

@ApiTags('Katalog')
@ApiCookieAuth()
@ApiBearerAuth()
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
  async listLabTests() {
    const tests = await this.prisma.labTest.findMany({
      orderBy: [{ requiredCore: 'desc' }, { id: 'asc' }],
      include: { referenceRanges: true },
    });
    const catalog = getUnitCatalog();
    // units: girilebilecek birimler, standart birim ilk sırada
    return tests.map((t) => ({
      ...t,
      units: (catalog.byCode.get(t.code) ?? [{ unit: t.unit }]).map((o) => o.unit),
    }));
  }
}
