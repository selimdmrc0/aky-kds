/**
 * Referans dışı tahlil değerlerinin olası etkileri (halka açık sonuç ekranı).
 *
 * Metinler MedlinePlus (ABD Ulusal Tıp Kütüphanesi) sayfalarından özetlenmiştir; hekim
 * tarafından doğrulanmamıştır. Yazım kuralları:
 *  - Tanı koymaz; "görülebilir", "yol açabilir" der.
 *  - Genelde belirti vermeyen sapmada belirti uydurulmaz, bu açıkça yazılır.
 *  - Kritik sınırı olan her yönün ayrı `criticalText` metni vardır (test/lab-effects.spec.ts).
 *
 * Düşük/yüksek/kritik ayrımı burada yapılmaz; model servisinin `rule_check` sonucu kullanılır.
 */
export type Direction = 'LOW' | 'HIGH';
export type EffectKey = `${string}:${Direction}`;

export interface EffectSource {
  title: string;
  url: string;
}

export interface LabEffect {
  /** Bu metni paylaşan tahlil + yön çiftleri; birlikte görülürse tek açıklamada toplanır */
  keys: EffectKey[];
  text: string;
  criticalText?: string;
  sources: EffectSource[];
}

/** Model servisinin `rule_check.abnormal` / `rule_check.critical` öğesi */
export interface RuleItem {
  code: string;
  flag: string;
  value?: number;
  low?: number | null;
  high?: number | null;
}

export interface OutOfRangeLab {
  code: string;
  nameTr: string;
  unit: string;
  value: number | null;
  low: number | null;
  high: number | null;
  direction: Direction;
  critical: boolean;
}

export interface OutOfRangeGroup {
  labs: OutOfRangeLab[];
  critical: boolean;
  text: string;
  sources: EffectSource[];
}

/** Tabloda metni olmayan bir tahlil gelirse değer yine gösterilir. */
export const GENERIC_TEXT = 'Bu değerin sizin için ne anlama geldiğini hekiminize danışın.';

const lab = (title: string, slug: string): EffectSource => ({ title, url: `https://medlineplus.gov/lab-tests/${slug}/` });
const ency = (title: string, id: string): EffectSource => ({ title, url: `https://medlineplus.gov/ency/article/${id}.htm` });
const topic = (title: string, slug: string): EffectSource => ({ title, url: `https://medlineplus.gov/${slug}.html` });

const RBC_COUNT = lab('Eritrosit sayımı', 'red-blood-cell-rbc-count');
const RBC_INDICES = lab('Eritrosit indeksleri', 'red-blood-cell-rbc-indices');
const DIFFERENTIAL = ency('Lökosit formülü', '003657');
const WBC = lab('Lökosit sayımı', 'white-blood-count-wbc');
const LOW_WBC: EffectSource = {
  title: 'Düşük lökosit sayısı',
  url: 'https://medlineplus.gov/ency/patientinstructions/000675.htm',
};
const EGFR = lab('eGFR testi', 'glomerular-filtration-rate-gfr-test');
const END_STAGE_KIDNEY = ency('Son dönem böbrek hastalığı', '000500');
const SODIUM = lab('Sodyum testi', 'sodium-blood-test');
const CALCIUM = lab('Kalsiyum testi', 'calcium-blood-test');
const CO2 = lab('Karbondioksit (bikarbonat) testi', 'carbon-dioxide-co2-in-blood');
const OSMOLALITY = lab('Osmolalite testi', 'osmolality-tests');
const PROTEIN = lab('Total protein testi', 'total-protein-and-albumin-globulin-a-g-ratio');

export const LAB_EFFECTS: LabEffect[] = [
  // ── Tam kan sayımı ──
  {
    keys: ['hgb:LOW', 'hct:LOW', 'rbc:LOW'],
    text: 'Kansızlıkla (anemi) ilişkili olabilir. Halsizlik, çabuk yorulma, baş ağrısı, baş dönmesi ve nefes darlığı görülebilir. Hafif düşüklük belirti vermeyebilir.',
    criticalText:
      'Ağır kansızlıkla ilişkili olabilir. Belirgin halsizlik, solukluk, nefes darlığı, baş dönmesi ve kalp atışında düzensizlik görülebilir.',
    sources: [ency('Anemi', '000560'), RBC_COUNT],
  },
  {
    keys: ['hgb:HIGH', 'hct:HIGH', 'rbc:HIGH'],
    text: 'Vücudun susuz kalması sık bir nedenidir; akciğer ve kalp hastalıklarında da görülebilir. Baş ağrısı, baş dönmesi ve görme sorunlarına yol açabilir.',
    criticalText:
      'Kanın koyulaşmasıyla ilişkili olabilir. Baş ağrısı, baş dönmesi, görme sorunları ve özellikle yatarken nefes darlığı görülebilir.',
    sources: [RBC_COUNT, lab('Hematokrit testi', 'hematocrit-test'), ency('Polisitemi vera', '000589')],
  },
  {
    keys: ['mcv:LOW', 'mch:LOW', 'mchc:LOW'],
    text: 'Kendine özgü bir belirtisi yoktur. Demir eksikliği veya talasemi (Akdeniz anemisi) ile ilişkili olabilir. Kansızlık da varsa halsizlik ve baş dönmesi görülebilir.',
    sources: [RBC_INDICES],
  },
  {
    keys: ['mcv:HIGH', 'mch:HIGH'],
    text: 'Kendine özgü bir belirtisi yoktur. B12 vitamini veya folik asit eksikliğiyle ilişkili olabilir. Kansızlık da varsa halsizlik ve baş dönmesi görülebilir.',
    sources: [lab('MCV testi', 'mcv-mean-corpuscular-volume'), RBC_INDICES],
  },
  {
    keys: ['mchc:HIGH'],
    text: 'Kendine özgü bir belirtisi yoktur. Alyuvarların normalden hızlı yıkıldığı kansızlık türlerinde görülebilir.',
    sources: [RBC_INDICES],
  },
  {
    keys: ['rdw:LOW'],
    text: 'Alyuvarların birbirine yakın boyutta olduğunu gösterir; genellikle endişe edilecek bir durum değildir.',
    sources: [lab('RDW testi', 'rdw-red-cell-distribution-width')],
  },
  {
    keys: ['rdw:HIGH'],
    text: 'Kendine özgü bir belirtisi yoktur. Alyuvar boyutlarının farklılaştığını gösterir; diğer kan değerleriyle birlikte yorumlanır.',
    sources: [lab('RDW testi', 'rdw-red-cell-distribution-width')],
  },
  {
    keys: ['plt:LOW'],
    text: 'Kanın pıhtılaşması zorlaşabilir. Kolay morarma, burun kanaması ve küçük kesiklerin uzun süre kanaması görülebilir.',
    criticalText:
      'Kanama riski artabilir. Nedensiz morarma, ciltte küçük kırmızı noktalar, durmayan burun kanaması, idrarda veya dışkıda kan görülebilir.',
    sources: [lab('Trombosit testleri', 'platelet-tests')],
  },
  {
    keys: ['plt:HIGH'],
    text: 'Enfeksiyon, iltihap veya kansızlıkla ilişkili olabilir. Baş ağrısı, baş dönmesi, el ve ayaklarda uyuşma görülebilir.',
    criticalText:
      'Pıhtı oluşumuyla ilgili sorunlara yol açabilir. Baş ağrısı, baş dönmesi, el ve ayaklarda uyuşma, bacakta ağrı, şişlik veya sıcaklık görülebilir.',
    sources: [lab('Trombosit testleri', 'platelet-tests')],
  },
  {
    keys: ['mpv:LOW', 'mpv:HIGH'],
    text: 'Kendine özgü bir belirtisi yoktur ve tek başına bir hastalığı göstermez; trombosit sayısıyla birlikte yorumlanır.',
    sources: [lab('MPV testi', 'mpv-blood-test')],
  },
  {
    keys: ['wbc:LOW', 'neu_abs:LOW'],
    text: 'Vücudun enfeksiyonlarla savaşması zorlaşabilir. Bazı viral enfeksiyonlar ve ilaçlar da bu değeri düşürebilir.',
    criticalText:
      'Enfeksiyonlara karşı savunma belirgin biçimde zayıflayabilir ve enfeksiyona yakalanma olasılığı artabilir. Ateş veya titreme olursa beklemeden başvurun.',
    sources: [LOW_WBC, WBC, DIFFERENTIAL],
  },
  {
    keys: ['wbc:HIGH', 'neu_abs:HIGH'],
    text: 'Çoğunlukla enfeksiyon, iltihap veya vücudun strese yanıtıyla ilişkilidir; sigara da yükseltebilir. Enfeksiyon varsa ateş, titreme ve vücut ağrısı görülebilir.',
    criticalText:
      'Ciddi bir enfeksiyon veya kan hastalığıyla ilişkili olabilir. Ateş, titreme, halsizlik ve vücut ağrısı görülebilir.',
    sources: [WBC, DIFFERENTIAL],
  },
  {
    keys: ['lym_abs:LOW'],
    text: 'Kendine özgü bir belirtisi yoktur. Kortizon türü ilaçlar, ağır enfeksiyonlar ve yaşlanmayla görülebilir.',
    sources: [DIFFERENTIAL],
  },
  {
    keys: ['lym_abs:HIGH'],
    text: 'Çoğunlukla viral enfeksiyonlarla ilişkilidir. Ateş, boğaz ağrısı ve lenf bezlerinde şişlik eşlik edebilir.',
    sources: [DIFFERENTIAL],
  },
  {
    keys: ['mono_abs:LOW'],
    text: 'Tek başına yorumlanmaz; diğer kan hücrelerinizle birlikte hekiminize danışın.',
    sources: [DIFFERENTIAL],
  },
  {
    keys: ['mono_abs:HIGH'],
    text: 'Kendine özgü bir belirtisi yoktur. Viral enfeksiyonlar ve uzun süren iltihaplı hastalıklarla ilişkili olabilir.',
    sources: [DIFFERENTIAL],
  },
  {
    keys: ['eos_abs:HIGH'],
    text: 'Çoğunlukla saman nezlesi, astım ve egzama gibi alerjik hastalıklarla veya parazit enfeksiyonlarıyla ilişkilidir. Belirtiler altta yatan nedene göre değişir.',
    sources: [ency('Eozinofil sayımı', '003649')],
  },
  {
    keys: ['baso_abs:HIGH'],
    text: 'Kendine özgü bir belirtisi yoktur. Alerjik reaksiyonlarda, daha seyrek olarak da kan hastalıklarında görülebilir.',
    sources: [DIFFERENTIAL],
  },
  {
    // Bir hücre türünün yüzdesi artınca diğerlerininki düşer: hepsi tek açıklamada toplanır.
    keys: [
      'neu_pct:LOW', 'neu_pct:HIGH', 'lym_pct:LOW', 'lym_pct:HIGH', 'mono_pct:LOW', 'mono_pct:HIGH',
      'eos_pct:HIGH', 'baso_pct:HIGH',
    ],
    text: 'Yüzde değerleri tek başına belirti göstermez: bir hücre türünün oranı artınca diğerlerininki düşer. Aynı hücrenin sayısıyla (#) birlikte yorumlanır.',
    sources: [DIFFERENTIAL],
  },

  // ── Karaciğer, safra ve kas enzimleri ──
  {
    keys: ['alt:LOW', 'ast:LOW'],
    text: 'Genellikle önemli bir sorun göstermez ve belirti vermez.',
    sources: [lab('AST testi', 'ast-test'), lab('ALT testi', 'alt-blood-test')],
  },
  {
    keys: ['alt:HIGH', 'ast:HIGH', 'ggt:HIGH'],
    text: 'Karaciğerin zorlandığını gösterebilir. İlaçlar bu değerleri, yoğun egzersiz ise ALT ve AST’yi yükseltebilir. Her zaman belirti vermez; karaciğer hastalığı varsa halsizlik, iştahsızlık, bulantı ve ciltte sararma görülebilir.',
    sources: [lab('ALT testi', 'alt-blood-test'), lab('AST testi', 'ast-test'), lab('GGT testi', 'gamma-glutamyl-transferase-ggt-test')],
  },
  {
    keys: ['ggt:LOW'],
    text: 'Karaciğer hastalığı olasılığının düşük olduğunu düşündürür; endişe edilecek bir durum değildir.',
    sources: [lab('GGT testi', 'gamma-glutamyl-transferase-ggt-test')],
  },
  {
    keys: ['alp:LOW'],
    text: 'Sık görülmez ve kendine özgü bir belirtisi yoktur. Çinko veya protein eksikliği ve yetersiz beslenmeyle ilişkili olabilir.',
    sources: [lab('ALP testi', 'alkaline-phosphatase')],
  },
  {
    keys: ['alp:HIGH'],
    text: 'Safra yolları, karaciğer veya kemiklerle ilişkili olabilir; gebelikte ve büyüme çağında da yükselir. Safra akışı engellenmişse sararma, kaşıntı ve koyu renkli idrar görülebilir.',
    sources: [lab('ALP testi', 'alkaline-phosphatase'), ency('Sarılık', '000210')],
  },
  {
    keys: ['ldh:LOW'],
    text: 'Sık görülmez ve genellikle bir sağlık sorunu sayılmaz.',
    sources: [lab('LDH testi', 'lactate-dehydrogenase-ldh-test')],
  },
  {
    keys: ['ldh:HIGH'],
    text: 'Vücutta bir dokunun zarar gördüğünü gösterebilir, ancak yerini göstermez. Yoğun egzersiz de yükseltebilir. Kendine özgü bir belirtisi yoktur.',
    sources: [lab('LDH testi', 'lactate-dehydrogenase-ldh-test')],
  },
  {
    keys: ['ck:LOW'],
    text: 'Kendine özgü bir belirtisi yoktur. Bu değer kas kütlesine ve hareket düzeyine göre kişiden kişiye değişir.',
    sources: [lab('Kreatin kinaz testi', 'creatine-kinase')],
  },
  {
    keys: ['ck:HIGH'],
    text: 'Kaslarda zorlanma veya hasarla ilişkili olabilir. Kas ağrısı ve güçsüzlük görülebilir; idrar koyu veya kola rengine dönerse beklemeden başvurun.',
    sources: [lab('Kreatin kinaz testi', 'creatine-kinase'), ency('Rabdomiyoliz', '000473')],
  },
  {
    keys: ['tbil:LOW'],
    text: 'Genellikle endişe edilecek bir durum değildir ve belirti vermez.',
    sources: [lab('Bilirubin testi', 'bilirubin-blood-test')],
  },
  {
    keys: ['tbil:HIGH'],
    text: 'Karaciğer, safra yolları veya alyuvar yıkımıyla ilişkili olabilir. Ciltte ve göz aklarında sararma, koyu renkli idrar ve kaşıntı görülebilir.',
    criticalText:
      'Belirgin sarılığa yol açabilir. Ciltte ve göz aklarında koyu sararma, koyu renkli idrar, açık renkli dışkı ve kaşıntı görülebilir.',
    sources: [lab('Bilirubin testi', 'bilirubin-blood-test'), ency('Sarılık', '000210')],
  },

  // ── Proteinler ──
  {
    keys: ['alb:LOW'],
    text: 'Karaciğer veya böbrek hastalığı, yetersiz beslenme ya da enfeksiyonla ilişkili olabilir. Vücutta sıvı birikmesine yol açabilir.',
    criticalText:
      'Karın boşluğunda veya akciğerlerde sıvı birikmesine yol açabilir. Karında şişlik ve nefes darlığı görülebilir.',
    sources: [lab('Albümin testi', 'albumin-blood-test')],
  },
  {
    keys: ['alb:HIGH'],
    text: 'Çoğunlukla vücudun susuz kalmasıyla ilişkilidir; kendine özgü bir belirtisi yoktur.',
    sources: [lab('Albümin testi', 'albumin-blood-test')],
  },
  {
    keys: ['tp:LOW', 'glob:LOW'],
    text: 'Kendine özgü bir belirtisi yoktur. Karaciğer veya böbrek hastalığı ve yetersiz beslenmeyle ilişkili olabilir.',
    sources: [PROTEIN, lab('Globulin testi', 'globulin-test')],
  },
  {
    keys: ['tp:HIGH', 'glob:HIGH'],
    text: 'Kendine özgü bir belirtisi yoktur. Enfeksiyon, iltihaplı hastalıklar veya bağışıklık sistemi hastalıklarıyla ilişkili olabilir.',
    sources: [PROTEIN, lab('Globulin testi', 'globulin-test')],
  },

  // ── Böbrek ──
  {
    keys: ['crea:LOW'],
    text: 'Sık görülmez ve kendine özgü bir belirtisi yoktur. Kas kütlesinin az olması veya yetersiz beslenmeyle ilişkili olabilir.',
    sources: [lab('Kreatinin testi', 'creatinine-test')],
  },
  {
    // Kreatinin yükseldikçe eGFR düşer: ikisi aynı durumu anlatır.
    keys: ['crea:HIGH', 'egfr:LOW'],
    text: 'Böbreklerin kanı süzme gücünün azaldığını gösterebilir; susuz kalma ve yoğun egzersiz de kreatinini yükseltebilir. Erken dönemde genellikle belirti vermez; ilerlerse bacaklarda şişlik, halsizlik ve idrar değişiklikleri görülebilir.',
    criticalText:
      'Böbreklerin ileri derecede zorlandığını gösterebilir. Halsizlik, bulantı, iştahsızlık, kaşıntı, el ve ayaklarda şişlik, uykuya eğilim veya bilinç bulanıklığı görülebilir.',
    sources: [lab('Kreatinin testi', 'creatinine-test'), EGFR, END_STAGE_KIDNEY],
  },
  {
    keys: ['bun:LOW'],
    text: 'Kendine özgü bir belirtisi yoktur. Az protein alınması, yetersiz beslenme veya karaciğer hastalığıyla ilişkili olabilir.',
    sources: [lab('BUN testi', 'bun-blood-urea-nitrogen')],
  },
  {
    keys: ['bun:HIGH'],
    text: 'Böbreklerin iyi çalışmadığını gösterebilir; susuz kalma ve proteinden zengin beslenme de yükseltebilir. Erken dönemde belirti vermeyebilir; ilerlerse halsizlik, kaşıntı ve şişlik görülebilir.',
    criticalText:
      'Böbreklerin ileri derecede zorlandığını gösterebilir. Bulantı, kusma, halsizlik, kaşıntı, uykuya eğilim veya bilinç bulanıklığı görülebilir.',
    sources: [lab('BUN testi', 'bun-blood-urea-nitrogen'), END_STAGE_KIDNEY],
  },
  {
    keys: ['ua:LOW'],
    text: 'Sık görülmez ve genellikle sağlık sorununa yol açmaz.',
    sources: [lab('Ürik asit testi', 'uric-acid-test')],
  },
  {
    keys: ['ua:HIGH'],
    text: 'Birçok kişide belirti vermez. Gut hastalığına yol açarsa, çoğunlukla ayak başparmağında olmak üzere eklemlerde ani ve şiddetli ağrı, şişlik ve kızarıklık görülebilir; böbrek taşı da oluşabilir.',
    sources: [lab('Ürik asit testi', 'uric-acid-test'), topic('Gut', 'gout')],
  },

  // ── Kan şekeri ve yağlar ──
  {
    keys: ['glu:LOW'],
    text: 'Titreme, terleme, açlık hissi, baş dönmesi, baş ağrısı ve çarpıntı görülebilir.',
    criticalText:
      'Çok düşük kan şekeri bilinç bulanıklığı, görme ve konuşma güçlüğü, bayılma ve nöbete yol açabilir; hızla müdahale gerektirir.',
    sources: [lab('Kan şekeri testi', 'blood-glucose-test'), topic('Hipoglisemi', 'hypoglycemia')],
  },
  {
    keys: ['glu:HIGH', 'hba1c:HIGH'],
    text: 'Prediyabet veya diyabetle ilişkili olabilir. Hafif yükseklik genellikle belirti vermez; değer yükseldikçe çok susama, sık idrara çıkma, halsizlik ve bulanık görme görülebilir. Uzun sürerse kalp, böbrek ve sinirlere zarar verebilir.',
    criticalText:
      'Çok yüksek kan şekeri acil bir duruma dönüşebilir. Bulantı, kusma, karın ağrısı, nefes almada güçlük, aşırı uyku hâli ve bilinç bulanıklığı görülebilir.',
    sources: [topic('Hiperglisemi', 'hyperglycemia'), topic('Prediyabet', 'prediabetes'), lab('HbA1c testi', 'hemoglobin-a1c-hba1c-test')],
  },
  {
    keys: ['hba1c:LOW'],
    text: 'Tek başına yorumlanmaz; kan şekeri ve diğer değerlerinizle birlikte hekiminize danışın.',
    sources: [lab('HbA1c testi', 'hemoglobin-a1c-hba1c-test')],
  },
  {
    keys: ['tg:HIGH'],
    text: 'Genellikle belirti vermez. Uzun vadede kalp ve damar hastalığı riskini artırabilir; 500 mg/dL ve üzerinde pankreas iltihabı riski de artar.',
    criticalText:
      'Pankreas iltihabı riskini artırır. Bu durum, sırta yayılabilen şiddetli karın ağrısı, bulantı, kusma ve ateşe yol açabilir.',
    sources: [lab('Trigliserit testi', 'triglycerides-test'), ency('Akut pankreatit', '000287')],
  },
  {
    keys: ['tchol:HIGH', 'ldl:HIGH'],
    text: 'Genellikle belirti vermez. Uzun vadede damarlarda birikerek kalp krizi ve felç riskini artırabilir.',
    sources: [topic('Kolesterol', 'cholesterol'), lab('Kolesterol testi', 'cholesterol-levels')],
  },
  {
    keys: ['hdl:LOW'],
    text: 'Belirti vermez. “İyi kolesterol” olarak bilinir; düşük olması kalp ve damar hastalığı riskini artırabilir.',
    sources: [topic('HDL kolesterol', 'hdlthegoodcholesterol'), lab('Kolesterol testi', 'cholesterol-levels')],
  },

  // ── Mineraller ve sıvı dengesi ──
  {
    keys: ['na:LOW'],
    text: 'Halsizlik, baş ağrısı, bulantı ve kas krampları görülebilir. Kusma, ishal ve bazı ilaçlar (ör. idrar söktürücüler) düşürebilir.',
    criticalText: 'Bilinç bulanıklığı, kas seğirmesi, nöbet ve bilinç kaybına yol açabilir; acil değerlendirme gerektirir.',
    sources: [ency('Düşük sodyum', '000394'), SODIUM],
  },
  {
    keys: ['na:HIGH'],
    text: 'Çoğunlukla vücudun susuz kalmasıyla ilişkilidir. Susama ve az idrara çıkma görülebilir.',
    criticalText: 'Bilinç bulanıklığı, kas seğirmesi, nöbet ve bilinç kaybına yol açabilir; acil değerlendirme gerektirir.',
    sources: [SODIUM],
  },
  {
    keys: ['k:LOW'],
    text: 'Küçük düşüşler çoğu zaman belirti vermez. Halsizlik, kas krampları, kabızlık ve çarpıntı görülebilir.',
    criticalText: 'Kalp ritmini bozabilir. Çarpıntı, belirgin kas güçsüzlüğü, baş dönmesi ve bayılma görülebilir; acil değerlendirme gerektirir.',
    sources: [ency('Düşük potasyum', '000479'), lab('Potasyum testi', 'potassium-blood-test')],
  },
  {
    keys: ['k:HIGH'],
    text: 'Çoğu zaman belirti vermez. Halsizlik, kas güçsüzlüğü, bulantı ve uyuşma görülebilir.',
    criticalText: 'Kalp ritmini tehlikeli biçimde bozabilir. Çarpıntı, göğüs ağrısı, nefes darlığı ve ani bayılma görülebilir; acil değerlendirme gerektirir.',
    sources: [ency('Yüksek potasyum', '001179'), lab('Potasyum testi', 'potassium-blood-test')],
  },
  {
    keys: ['cl:LOW', 'cl:HIGH'],
    text: 'Kendine özgü bir belirtisi yoktur. Kusma, ishal ve susuz kalma gibi sıvı dengesini bozan durumlarda değişebilir; sodyum ve bikarbonatla birlikte yorumlanır.',
    sources: [lab('Klorür testi', 'chloride-blood-test')],
  },
  {
    keys: ['hco3:LOW'],
    text: 'Vücutta asit artışıyla ilişkili olabilir; uzun süren ishal ve böbrek hastalığı düşürebilir. Hafif düşüklük belirti vermeyebilir; hızlı ve derin nefes alma ile halsizlik görülebilir.',
    criticalText: 'Kanda ciddi asit artışıyla ilişkili olabilir. Hızlı ve derin nefes alma, uyuşukluk ve bilinç bulanıklığı görülebilir; acil değerlendirme gerektirir.',
    sources: [CO2, ency('Metabolik asidoz', '000335')],
  },
  {
    keys: ['hco3:HIGH'],
    text: 'Kusma, susuz kalma veya akciğer hastalıklarıyla ilişkili olabilir. Halsizlik görülebilir.',
    criticalText: 'Sıvı ve asit-baz dengesinin ciddi biçimde bozulduğunu gösterebilir. Nefes almada güçlük, halsizlik ve bilinç bulanıklığı görülebilir.',
    sources: [CO2],
  },
  {
    keys: ['ca:LOW'],
    text: 'Birçok kişide belirti vermez. Kas krampları ile dudak, parmak ve ayaklarda karıncalanma görülebilir. D vitamini eksikliğiyle ilişkili olabilir.',
    criticalText: 'Şiddetli kas kasılmaları, kalp atışında düzensizlik ve nöbete yol açabilir; acil değerlendirme gerektirir.',
    sources: [CALCIUM],
  },
  {
    keys: ['ca:HIGH'],
    text: 'Birçok kişide belirti vermez. Susama, sık idrara çıkma, kabızlık, bulantı ve halsizlik görülebilir.',
    criticalText: 'Bulantı, kusma, karın ağrısı, belirgin halsizlik ve bilinç bulanıklığı görülebilir; acil değerlendirme gerektirir.',
    sources: [CALCIUM, ency('Hiperkalsemi', '000365')],
  },
  {
    keys: ['phos:LOW'],
    text: 'Hafif düşüklük genellikle belirti vermez.',
    criticalText: 'Kas güçsüzlüğü, kemik ağrısı, bilinç bulanıklığı ve nöbete yol açabilir; acil değerlendirme gerektirir.',
    sources: [lab('Fosfat testi', 'phosphate-in-blood'), ency('Düşük fosfor', '000307')],
  },
  {
    keys: ['phos:HIGH'],
    text: 'Genellikle kendi başına belirti vermez. Böbrek hastalığıyla ilişkili olabilir.',
    sources: [lab('Fosfat testi', 'phosphate-in-blood')],
  },
  {
    keys: ['iron:LOW'],
    text: 'Demir eksikliğiyle ilişkili olabilir. Çok düşmeden belirti vermeyebilir; halsizlik, baş dönmesi ve nefes darlığı görülebilir.',
    sources: [lab('Demir testleri', 'iron-tests')],
  },
  {
    keys: ['iron:HIGH'],
    text: 'Vücutta demir birikmesiyle ilişkili olabilir. Halsizlik, eklem ağrısı, karın ağrısı ve ciltte koyulaşma görülebilir.',
    sources: [lab('Demir testleri', 'iron-tests'), ency('Hemokromatoz', '000327')],
  },
  {
    keys: ['osm:LOW'],
    text: 'Vücutta suyun tuza göre fazla olduğunu gösterebilir. Bulantı, baş ağrısı ve halsizlik görülebilir.',
    sources: [OSMOLALITY],
  },
  {
    keys: ['osm:HIGH'],
    text: 'Çoğunlukla vücudun susuz kalmasıyla ilişkilidir. Aşırı susama, baş ağrısı ve halsizlik görülebilir.',
    sources: [OSMOLALITY],
  },
];

const EFFECT_BY_KEY = new Map<string, LabEffect>(LAB_EFFECTS.flatMap((e) => e.keys.map((k) => [k, e] as const)));

export function findEffect(code: string, direction: Direction): LabEffect | undefined {
  return EFFECT_BY_KEY.get(`${code}:${direction}`);
}

/**
 * Referans dışı tüm değerleri olası etkileriyle gruplar. Kritik değerler iki listede de
 * bulunabilir; her tahlil bir kez döner. Kritik gruplar önce, gerisi geliş sırasıyla gelir.
 */
export function buildOutOfRange(
  abnormal: RuleItem[],
  critical: RuleItem[],
  names: Map<string, { nameTr: string; unit: string }>,
): OutOfRangeGroup[] {
  const criticalCodes = new Set(critical.map((c) => c.code));
  const items = new Map([...abnormal, ...critical].map((i) => [i.code, i]));

  const groups = new Map<LabEffect | string, { effect?: LabEffect; labs: OutOfRangeLab[] }>();
  for (const item of items.values()) {
    const direction: Direction = item.flag.endsWith('LOW') ? 'LOW' : 'HIGH';
    const effect = findEffect(item.code, direction);
    const key = effect ?? item.code;
    const group = groups.get(key) ?? { effect, labs: [] };
    group.labs.push({
      code: item.code,
      nameTr: names.get(item.code)?.nameTr ?? item.code,
      unit: names.get(item.code)?.unit ?? '',
      value: item.value ?? null,
      low: item.low ?? null,
      high: item.high ?? null,
      direction,
      critical: criticalCodes.has(item.code),
    });
    groups.set(key, group);
  }

  return [...groups.values()]
    .map(({ effect, labs }) => {
      const isCritical = labs.some((l) => l.critical);
      return {
        labs,
        critical: isCritical,
        text: (isCritical && effect?.criticalText) || effect?.text || GENERIC_TEXT,
        sources: effect?.sources ?? [],
      };
    })
    .sort((a, b) => Number(b.critical) - Number(a.critical));
}
