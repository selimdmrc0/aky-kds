import React from 'react';
import { Badge } from 'react-bootstrap';
import { PublicOutOfRangeGroup } from '../api/client';
import { ResultFlag } from '../types/api';
import { FLAG_BADGE, FLAG_LABEL, formatNumber, formatRange } from '../utils/labels';

const flagOf = (l: PublicOutOfRangeGroup['labs'][number]): ResultFlag =>
  l.critical ? `CRITICAL_${l.direction}` : l.direction;

/**
 * Halka açık sonuç ekranı: referans dışındaki tüm değerler ve olası etkileri.
 * Birlikte yorumlanan tahliller (ör. hemoglobin ve hematokrit) tek açıklama paylaşır.
 */
export const OutOfRangeList: React.FC<{ groups: PublicOutOfRangeGroup[] }> = ({ groups }) => (
  <section className="mb-3">
    <h3 className="h6">Referans aralığı dışındaki değerleriniz</h3>
    {groups.map((g) => (
      <div
        key={g.labs.map((l) => l.code).join('-')}
        data-testid="out-of-range-group"
        className={`border-start border-3 ps-3 py-1 mb-3 ${g.critical ? 'border-danger' : 'border-warning'}`}
      >
        {g.labs.map((l) => (
          <div key={l.code} className="d-flex flex-wrap align-items-center gap-2">
            <strong>{l.nameTr}</strong>
            {l.value != null && (
              <span>
                {formatNumber(l.value)} {l.unit}
              </span>
            )}
            <Badge bg={FLAG_BADGE[flagOf(l)]} text={l.critical ? undefined : 'dark'}>
              {FLAG_LABEL[flagOf(l)]}
            </Badge>
            {(l.low != null || l.high != null) && (
              <span className="text-muted small">referans {formatRange(l.low, l.high)}</span>
            )}
          </div>
        ))}
        <div className="small mt-1">{g.text}</div>
        {g.sources.length > 0 && (
          <div className="text-muted" style={{ fontSize: '0.75rem' }}>
            Kaynak (MedlinePlus, İngilizce):{' '}
            {g.sources.map((s, i) => (
              <React.Fragment key={s.url}>
                {i > 0 && ', '}
                <a href={s.url} target="_blank" rel="noopener noreferrer">
                  {s.title}
                </a>
              </React.Fragment>
            ))}
          </div>
        )}
      </div>
    ))}
    <div className="text-muted small">
      Bu açıklamalar genel bilgidir, tanı değildir. Yazılan belirtiler sizde olmayabilir veya başka bir nedenden
      kaynaklanabilir.
    </div>
  </section>
);
