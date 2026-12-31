// Uçtan uca testler için sahte model servisi. Gerçek model dosyaları repoda olmadığından
// (gitignore) CI'da bu kullanılır. Yanıt biçimi model/service/schemas.py ile aynıdır.
// Gerçek modeli taklit etmez: hemoglobin düşükse Hematoloji, değilse "Sevk gerekmiyor" önerir.
import http from 'node:http';

const PORT = Number(process.env.FAKE_MODEL_PORT ?? 8001);
const KEY = process.env.MODEL_SERVICE_KEY ?? '';

const RANGES = {
  hgb: { MALE: [13.5, 17.5], FEMALE: [12, 16], crit: [7, 20] },
  wbc: { all: [4, 11], crit: [2, 30] },
  plt: { all: [150, 400], crit: [50, 1000] },
  glu: { all: [70, 99], crit: [40, 500] },
};

function ruleCheck(labs, sex) {
  const abnormal = [];
  const critical = [];
  for (const { code, value } of labs) {
    const r = RANGES[code];
    if (!r) continue;
    const [lo, hi] = r[sex] ?? r.all;
    if (value < r.crit[0] || value > r.crit[1]) critical.push(code);
    if (value < lo || value > hi) abnormal.push(code);
  }
  // Bayrak yönü gerçek servisteki gibidir: LOW/HIGH, kritikse CRITICAL_ önekiyle
  const toItem = (code) => {
    const { value } = labs.find((l) => l.code === code);
    const [low, high] = RANGES[code][sex] ?? RANGES[code].all;
    const flag = `${critical.includes(code) ? 'CRITICAL_' : ''}${value < low ? 'LOW' : 'HIGH'}`;
    return { code, value, low, high, flag };
  };
  return { all_normal: abnormal.length === 0, missing_required: [], abnormal, critical, toItem };
}

function predict({ age, sex, labs }) {
  const rc = ruleCheck(labs, sex);
  const hgb = labs.find((l) => l.code === 'hgb')?.value;
  const anemic = hgb != null && rc.abnormal.includes('hgb');
  const top3 = anemic
    ? [
        { specialty: 'HEMATOLOGY', probability: 0.48, lift: 9.1 },
        { specialty: 'NO_REFERRAL', probability: 0.31, lift: 0.4 },
        { specialty: 'NEPHROLOGY', probability: 0.09, lift: 1.2 },
      ]
    : [
        { specialty: 'NO_REFERRAL', probability: 0.71, lift: 0.9 },
        { specialty: 'ENDOCRINOLOGY', probability: 0.12, lift: 0.8 },
        { specialty: 'HEMATOLOGY', probability: 0.05, lift: 1.1 },
      ];
  const explanations = anemic
    ? [{ rank: 1, feature: 'hgb', value: hgb, shap: 1.2, text: `Hemoglobin referans aralığının altında (${String(hgb).replace('.', ',')} g/dL). Bu değer Hematoloji önerisini en çok destekleyen etkendir.` }]
    : [];
  const warnings = [];
  if (age < 20) warnings.push('out_of_scope_age');
  if (rc.critical.length) warnings.push('critical_value');
  return {
    model_version: 'sahte-e2e-1.0',
    status: anemic || rc.critical.length ? 'MANUAL_REVIEW' : 'AUTO_SUGGESTION',
    threshold: 0.3,
    top3,
    critical_alerts: [],
    rule_check: {
      all_normal: rc.all_normal,
      missing_required: rc.missing_required,
      abnormal: rc.abnormal.map(rc.toItem),
      critical: rc.critical.map(rc.toItem),
    },
    explanations,
    disclaimer: 'Sahte model (uçtan uca test).',
    warnings,
  };
}

http
  .createServer((req, res) => {
    const send = (status, body) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    if (req.method === 'GET' && req.url === '/health') return send(200, { status: 'ok', model_version: 'sahte-e2e-1.0' });
    if (req.method === 'POST' && req.url === '/v1/predict') {
      if (KEY && req.headers['x-service-key'] !== KEY) return send(401, { detail: 'Geçersiz veya eksik servis anahtarı.' });
      let raw = '';
      req.on('data', (c) => (raw += c));
      req.on('end', () => {
        try {
          send(200, predict(JSON.parse(raw)));
        } catch {
          send(422, { detail: 'invalid body' });
        }
      });
      return;
    }
    send(404, { detail: 'not found' });
  })
  .listen(PORT, () => console.log(`Sahte model servisi: http://localhost:${PORT}`));
