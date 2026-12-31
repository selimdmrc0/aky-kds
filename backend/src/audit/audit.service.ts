import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface AuditAppendInput {
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  payload?: Record<string, unknown> | null;
  ipAddress?: string | null;
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => (item === undefined ? 'null' : stableStringify(item))).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(',')}}`;
}

/** audit_logs hash zinciri için advisory lock anahtarı (sabit, uygulama genelinde tek). */
export const AUDIT_CHAIN_LOCK_KEY = 7_420_260_001;

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  static computeHash(params: {
    prevHash: string | null;
    action: string;
    entityType: string;
    entityId: string;
    payload: unknown;
    createdAt: Date;
  }): string {
    const body = stableStringify({
      prevHash: params.prevHash,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      payload: params.payload ?? null,
      createdAt: params.createdAt.toISOString(),
    });
    return createHash('sha256').update(body).digest('hex');
  }

  /**
   * Hash zincirine yeni kayıt ekler. Eşzamanlı isteklerin aynı `prevHash`'i
   * okuyup zinciri çatallamasını önlemek için transaction süresince bir
   * PostgreSQL advisory lock alınır; kayıtlar böylece tek sırada yazılır.
   */
  async append(entry: AuditAppendInput, tx?: Prisma.TransactionClient) {
    if (!tx) {
      return this.prisma.$transaction((innerTx) => this.appendLocked(entry, innerTx));
    }
    return this.appendLocked(entry, tx);
  }

  private async appendLocked(entry: AuditAppendInput, db: Prisma.TransactionClient) {
    await db.$executeRaw`SELECT pg_advisory_xact_lock(${AUDIT_CHAIN_LOCK_KEY})`;
    const last = await db.auditLog.findFirst({ orderBy: { id: 'desc' }, select: { hash: true } });
    const prevHash = last?.hash ?? null;
    const createdAt = new Date();
    const payload = entry.payload ?? null;
    const hash = AuditService.computeHash({
      prevHash,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      payload,
      createdAt,
    });

    const created = await db.auditLog.create({
      data: {
        actorId: entry.actorId ?? null,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        payload: payload === null ? Prisma.JsonNull : (payload as Prisma.InputJsonValue),
        ipAddress: entry.ipAddress ?? null,
        prevHash,
        hash,
        createdAt,
      },
    });
    return { ...created, id: created.id.toString() };
  }

  async verifyChain(): Promise<{ valid: boolean; totalLogs: number; brokenAtId: string | null }> {
    const rows = await this.prisma.auditLog.findMany({ orderBy: { id: 'asc' } });
    let expectedPrev: string | null = null;
    for (const row of rows) {
      if (row.prevHash !== expectedPrev) {
        return { valid: false, totalLogs: rows.length, brokenAtId: row.id.toString() };
      }
      const expectedHash = AuditService.computeHash({
        prevHash: row.prevHash,
        action: row.action,
        entityType: row.entityType,
        entityId: row.entityId,
        payload: row.payload,
        createdAt: row.createdAt,
      });
      if (row.hash !== expectedHash) {
        return { valid: false, totalLogs: rows.length, brokenAtId: row.id.toString() };
      }
      expectedPrev = row.hash;
    }
    return { valid: true, totalLogs: rows.length, brokenAtId: null };
  }

  async listLogs(limit = 100, action?: string, window?: { gte?: Date; lte?: Date }) {
    const rows = await this.prisma.auditLog.findMany({
      where: {
        ...(action ? { action } : {}),
        ...(window ? { createdAt: window } : {}),
      },
      orderBy: { id: 'desc' },
      take: Math.min(Math.max(limit, 1), 500),
      include: { actor: { select: { id: true, fullName: true, email: true, role: true } } },
    });
    return rows.map((r) => ({ ...r, id: r.id.toString() }));
  }
}
