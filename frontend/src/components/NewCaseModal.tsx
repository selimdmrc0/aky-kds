import React, { useEffect, useState } from 'react';
import { Alert, Button, Col, Form, Modal, Row, Spinner, Table } from 'react-bootstrap';
import { api, ApiError } from '../api/client';
import { LabTest, Sex } from '../types/api';

interface LabRow {
  code: string;
  value: string;
  unit?: string; // boşsa standart birim
}

interface PresetTemplate {
  label: string;
  birthYear: number;
  sex: Sex;
  labs: LabRow[];
}

const PRESET_TEMPLATES: PresetTemplate[] = [
  {
    label: 'Anemi / Hematoloji',
    birthYear: 1988,
    sex: 'FEMALE',
    labs: [
      { code: 'hgb', value: '8.9' },
      { code: 'hct', value: '27.8' },
      { code: 'mcv', value: '68.5' },
      { code: 'rdw', value: '18.2' },
      { code: 'iron', value: '22' },
      { code: 'wbc', value: '6.9' },
      { code: 'plt', value: '270' },
      { code: 'crea', value: '0.78' },
      { code: 'glu', value: '92' },
    ],
  },
  {
    label: 'Diyabet / Endokrinoloji',
    birthYear: 1968,
    sex: 'MALE',
    labs: [
      { code: 'hba1c', value: '9.1' },
      { code: 'glu', value: '234' },
      { code: 'tg', value: '230' },
      { code: 'hdl', value: '36' },
      { code: 'crea', value: '0.96' },
      { code: 'hgb', value: '14.5' },
      { code: 'alt', value: '26' },
    ],
  },
  {
    label: 'Böbrek / Nefroloji',
    birthYear: 1960,
    sex: 'MALE',
    labs: [
      { code: 'crea', value: '3.1' },
      { code: 'bun', value: '52' },
      { code: 'k', value: '5.5' },
      { code: 'ua', value: '8.4' },
      { code: 'hgb', value: '10.6' },
      { code: 'na', value: '138' },
      { code: 'glu', value: '104' },
    ],
  },
  {
    label: 'Normal Panel',
    birthYear: 1993,
    sex: 'FEMALE',
    labs: [
      { code: 'hgb', value: '13.5' },
      { code: 'hct', value: '40.4' },
      { code: 'wbc', value: '6.5' },
      { code: 'plt', value: '240' },
      { code: 'mcv', value: '88' },
      { code: 'crea', value: '0.75' },
      { code: 'bun', value: '12' },
      { code: 'glu', value: '90' },
      { code: 'alt', value: '18' },
      { code: 'ast', value: '19' },
      { code: 'na', value: '140' },
      { code: 'k', value: '4.1' },
      { code: 'ca', value: '9.3' },
      { code: 'alb', value: '4.3' },
      { code: 'tbil', value: '0.6' },
    ],
  },
];

interface NewCaseModalProps {
  show: boolean;
  onHide: () => void;
  onCreated: (caseId: string, predictionError?: string | null) => void;
}

export const NewCaseModal: React.FC<NewCaseModalProps> = ({ show, onHide, onCreated }) => {
  const [labTests, setLabTests] = useState<LabTest[]>([]);
  const [birthYear, setBirthYear] = useState(1985);
  const [sex, setSex] = useState<Sex>('FEMALE');
  const [phoneMasked, setPhoneMasked] = useState('05** *** 99 01');
  const [rows, setRows] = useState<LabRow[]>(PRESET_TEMPLATES[0].labs);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!show || labTests.length > 0) return;
    api
      .getLabTests()
      .then(setLabTests)
      .catch(() => {
        /* form fallback uses common codes if catalog fails */
      });
  }, [show, labTests.length]);

  const applyTemplate = (tpl: PresetTemplate) => {
    setBirthYear(tpl.birthYear);
    setSex(tpl.sex);
    setRows(tpl.labs.map((l) => ({ ...l })));
    setError(null);
  };

  const addRow = () => {
    const used = new Set(rows.map((r) => r.code));
    const nextTest = labTests.find((t) => !used.has(t.code)) ?? labTests[0];
    setRows([...rows, { code: nextTest?.code ?? 'hgb', value: '' }]);
  };

  const updateRow = (idx: number, patch: Partial<LabRow>) => {
    setRows(rows.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const removeRow = (idx: number) => {
    setRows(rows.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedLabs: { code: string; value: number; unit?: string }[] = [];
    for (const r of rows) {
      // Not: Number('') === 0 olduğundan boş değer ayrıca kontrol edilir;
      // aksi halde boş bırakılan satır "0" olarak kaydedilirdi.
      const raw = r.value.trim().replace(',', '.');
      const val = Number(raw);
      if (!r.code || raw === '' || !Number.isFinite(val)) {
        setError(`Tahlil değeri boş veya geçersiz: ${r.code || '(boş)'}. Değeri girin ya da satırı silin.`);
        return;
      }
      if (val < 0) {
        setError(`Tahlil değeri negatif olamaz: ${r.code}`);
        return;
      }
      parsedLabs.push({ code: r.code, value: val, unit: r.unit || undefined });
    }
    if (parsedLabs.length === 0) {
      setError('En az bir tahlil değeri girilmelidir.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await api.createCase({
        birthYear,
        sex,
        phoneMasked: phoneMasked.trim() || undefined,
        labs: parsedLabs,
        autoPredict: true,
      });
      onCreated(created.id, created.predictionError);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Vaka oluşturulamadı.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal show={show} onHide={onHide} size="lg" scrollable>
      <Modal.Header closeButton>
        <Modal.Title>Yeni Sentetik Vaka Ekle</Modal.Title>
      </Modal.Header>
      <Form onSubmit={handleSubmit} className="d-flex flex-column overflow-hidden" style={{ minHeight: 0 }}>
        <Modal.Body>
          {error && <Alert variant="danger">{error}</Alert>}

          <div className="mb-3">
            <div className="small text-muted mb-1">Hızlı Sentetik Klinik Şablonlar:</div>
            <div className="d-flex flex-wrap gap-2">
              {PRESET_TEMPLATES.map((tpl) => (
                <Button
                  key={tpl.label}
                  type="button"
                  variant="outline-primary"
                  size="sm"
                  onClick={() => applyTemplate(tpl)}
                >
                  {tpl.label}
                </Button>
              ))}
            </div>
          </div>

          <Row className="g-3 mb-3">
            <Col md={4}>
              <Form.Group controlId="newCaseBirthYear">
                <Form.Label>Doğum Yılı</Form.Label>
                <Form.Control
                  type="number"
                  min={1910}
                  max={new Date().getFullYear()}
                  value={birthYear}
                  onChange={(e) => setBirthYear(Number(e.target.value))}
                  required
                />
                {new Date().getFullYear() - birthYear < 20 && (
                  <Form.Text className="text-warning-emphasis">
                    20 yaş altı: model bu yaş grubu için eğitilmedi, öneri yalnızca uyarıyla gösterilir.
                  </Form.Text>
                )}
              </Form.Group>
            </Col>
            <Col md={4}>
              <Form.Group controlId="newCaseSex">
                <Form.Label>Cinsiyet</Form.Label>
                <Form.Select value={sex} onChange={(e) => setSex(e.target.value as Sex)}>
                  <option value="FEMALE">Kadın</option>
                  <option value="MALE">Erkek</option>
                </Form.Select>
              </Form.Group>
            </Col>
            <Col md={4}>
              <Form.Group controlId="newCasePhone">
                <Form.Label>Maskeli Telefon (Opsiyonel)</Form.Label>
                <Form.Control
                  type="text"
                  value={phoneMasked}
                  onChange={(e) => setPhoneMasked(e.target.value)}
                  placeholder="05** *** 00 00"
                />
              </Form.Group>
            </Col>
          </Row>

          <div className="d-flex justify-content-between align-items-center mb-2">
            <strong>Tahlil Sonuçları</strong>
            <Button type="button" variant="outline-secondary" size="sm" onClick={addRow}>
              + Tahlil Satırı Ekle
            </Button>
          </div>

          <Table size="sm" bordered responsive>
            <thead className="table-light">
              <tr>
                <th>Tahlil</th>
                <th style={{ width: '160px' }}>Değer</th>
                <th style={{ width: '150px' }}>Birim</th>
                <th style={{ width: '70px' }}>Sil</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, idx) => {
                const meta = labTests.find((t) => t.code === row.code);
                return (
                  <tr key={`${idx}-${row.code}`}>
                    <td>
                      {labTests.length > 0 ? (
                        <Form.Select
                          size="sm"
                          value={row.code}
                          onChange={(e) => updateRow(idx, { code: e.target.value, unit: undefined })}
                        >
                          {labTests.map((t) => (
                            <option key={t.code} value={t.code}>
                              {t.nameTr} ({t.code})
                            </option>
                          ))}
                        </Form.Select>
                      ) : (
                        <Form.Control
                          size="sm"
                          value={row.code}
                          onChange={(e) => updateRow(idx, { code: e.target.value })}
                        />
                      )}
                    </td>
                    <td>
                      <Form.Control
                        size="sm"
                        type="number"
                        step="any"
                        value={row.value}
                        onChange={(e) => updateRow(idx, { value: e.target.value })}
                        required
                      />
                    </td>
                    <td className="align-middle">
                      {meta?.units && meta.units.length > 1 ? (
                        <Form.Select
                          size="sm"
                          aria-label="Birim"
                          value={row.unit ?? meta.units[0]}
                          onChange={(e) =>
                            updateRow(idx, { unit: e.target.value === meta.units![0] ? undefined : e.target.value })
                          }
                        >
                          {meta.units.map((u) => (
                            <option key={u} value={u}>
                              {u}
                            </option>
                          ))}
                        </Form.Select>
                      ) : (
                        <span className="small text-muted">{meta?.unit ?? '-'}</span>
                      )}
                    </td>
                    <td className="text-center">
                      <Button
                        type="button"
                        variant="outline-danger"
                        size="sm"
                        onClick={() => removeRow(idx)}
                        disabled={rows.length <= 1}
                      >
                        ×
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
          <div className="small text-muted">
            Kaydedildiğinde backend otomatik referans kontrolü yapar ve FastAPI modeliyle anında tahmin üretir.
          </div>
        </Modal.Body>
        <Modal.Footer>
          <Button type="button" variant="secondary" onClick={onHide} disabled={submitting}>
            İptal
          </Button>
          <Button type="submit" variant="primary" disabled={submitting}>
            {submitting ? (
              <>
                <Spinner size="sm" className="me-2" /> Oluşturuluyor...
              </>
            ) : (
              'Vakayı Oluştur ve Tahmin Üret'
            )}
          </Button>
        </Modal.Footer>
      </Form>
    </Modal>
  );
};
