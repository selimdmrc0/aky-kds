// Her test dosyası (jest worker) test veritabanını kullansın.
// globalSetup'ta ayarlanan değişken worker'lara her zaman taşınmadığı için burada da ayarlanır.
import { resolveTestDatabaseUrl } from './global-setup';

process.env.DATABASE_URL = resolveTestDatabaseUrl();
