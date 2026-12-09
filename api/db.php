<?php
declare(strict_types=1);

const DB_FILE = __DIR__ . '/../data/database.db';

function db(): PDO
{
    static $pdo = null;
    if ($pdo !== null) {
        return $pdo;
    }

    $dir = dirname(DB_FILE);
    if (!is_dir($dir)) {
        mkdir($dir, 0775, true);
    }

    $pdo = new PDO('sqlite:' . DB_FILE);
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
    $pdo->exec('PRAGMA foreign_keys = ON');

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS cars (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            brand TEXT NOT NULL,
            model TEXT NOT NULL,
            plate TEXT NOT NULL UNIQUE,
            year INTEGER NOT NULL,
            daily_rate REAL NOT NULL,
            status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available','maintenance'))
        );
        CREATE TABLE IF NOT EXISTS customers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            first_name TEXT NOT NULL,
            last_name TEXT NOT NULL,
            email TEXT NOT NULL UNIQUE,
            phone TEXT NOT NULL,
            license_number TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS rentals (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            car_id INTEGER NOT NULL REFERENCES cars(id),
            customer_id INTEGER NOT NULL REFERENCES customers(id),
            start_date TEXT NOT NULL,
            end_date TEXT NOT NULL,
            return_date TEXT,
            daily_rate REAL NOT NULL,
            total_cost REAL NOT NULL,
            status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','returned','cancelled')),
            promo_code TEXT,
            promo_percent INTEGER NOT NULL DEFAULT 0,
            discount REAL NOT NULL DEFAULT 0,
            cancelled_at TEXT
        );
    ");

    migrate($pdo);
    seed($pdo);
    seed_promos($pdo);
    return $pdo;
}

function seed(PDO $pdo): void
{
    if ((int) $pdo->query('SELECT COUNT(*) FROM cars')->fetchColumn() > 0) {
        return;
    }

    $cars = $pdo->prepare('INSERT INTO cars (brand, model, plate, year, daily_rate, status, description) VALUES (?,?,?,?,?,?,?)');
    foreach ([
        ['Toyota', 'Yaris', 'WA 12345', 2021, 120.00, 'available', 'Zwinny miejski hatchback z hybrydowym napędem. Mało pali, łatwo się parkuje — idealny na miasto i krótkie wyjazdy.'],
        ['Skoda', 'Octavia', 'KR 55821', 2022, 180.00, 'available', 'Przestronne kombi z dużym bagażnikiem. Wygodne na długie trasy i rodzinne wyjazdy.'],
        ['Volkswagen', 'Golf', 'PO 7788A', 2020, 150.00, 'available', 'Kompaktowy klasyk: komfortowy, oszczędny i przyjemny w prowadzeniu zarówno w mieście, jak i w trasie.'],
        ['Ford', 'Focus', 'GD 31092', 2019, 130.00, 'maintenance', 'Zrównoważone auto kompaktowe z precyzyjnym prowadzeniem. Chwilowo w serwisie.'],
        ['BMW', 'X3', 'WR 90210', 2023, 320.00, 'available', 'Premium SUV z napędem na cztery koła, bogatym wyposażeniem i dużą dawką komfortu.'],
    ] as $c) {
        $cars->execute($c);
    }

    $cust = $pdo->prepare('INSERT INTO customers (first_name, last_name, email, phone, license_number) VALUES (?,?,?,?,?)');
    foreach ([
        ['Anna', 'Kowalska', 'anna.kowalska@example.com', '500100200', 'PL1234567'],
        ['Piotr', 'Nowak', 'piotr.nowak@example.com', '600300400', 'PL7654321'],
        ['Marta', 'Wiśniewska', 'marta.w@example.com', '700500600', 'PL1122334'],
    ] as $c) {
        $cust->execute($c);
    }

    $rent = $pdo->prepare('INSERT INTO rentals (car_id, customer_id, start_date, end_date, return_date, daily_rate, total_cost, status) VALUES (?,?,?,?,?,?,?,?)');
    $today = new DateTimeImmutable('today');
    $rent->execute([1, 1, $today->modify('-1 day')->format('Y-m-d'), $today->modify('+3 days')->format('Y-m-d'), null, 120.00, 480.00, 'active']);
    $rent->execute([2, 2, $today->modify('-10 days')->format('Y-m-d'), $today->modify('-7 days')->format('Y-m-d'), $today->modify('-7 days')->format('Y-m-d'), 180.00, 540.00, 'returned']);
}

function migrate(PDO $pdo): void
{
    $pdo->exec("
        CREATE TABLE IF NOT EXISTS promos (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            code TEXT NOT NULL UNIQUE,
            title TEXT NOT NULL,
            discount_percent INTEGER NOT NULL CHECK (discount_percent BETWEEN 1 AND 90),
            min_days INTEGER NOT NULL DEFAULT 1,
            active INTEGER NOT NULL DEFAULT 1
        )
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            email TEXT NOT NULL UNIQUE,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('admin','user')),
            customer_id INTEGER REFERENCES customers(id),
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
    ");
    if ((int) $pdo->query('SELECT COUNT(*) FROM users')->fetchColumn() === 0) {
        $pdo->prepare("INSERT INTO users (email, password_hash, role) VALUES (?,?, 'admin')")
            ->execute(['admin@drivedesk.pl', password_hash('Admin123!', PASSWORD_DEFAULT)]);
    }

    // reset hasła przez e-mail (w bazie jest tylko skrót tokenu) i limity prób
    $pdo->exec("
        CREATE TABLE IF NOT EXISTS password_resets (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            token_hash TEXT NOT NULL UNIQUE,
            expires_at INTEGER NOT NULL,
            used_at INTEGER,
            created_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS throttle (
            bucket TEXT NOT NULL,
            at INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_throttle ON throttle(bucket, at);
    ");

    // zdjęcie i opis auta (starsze bazy ich nie mają)
    $carCols = array_column($pdo->query('PRAGMA table_info(cars)')->fetchAll(), 'name');
    foreach (['photo' => 'TEXT', 'description' => 'TEXT'] as $name => $def) {
        if (!in_array($name, $carCols, true)) {
            $pdo->exec("ALTER TABLE cars ADD COLUMN $name $def");
        }
    }

    // ulubione auta zalogowanych użytkowników
    $pdo->exec("
        CREATE TABLE IF NOT EXISTS favorites (
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            car_id INTEGER NOT NULL REFERENCES cars(id) ON DELETE CASCADE,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (user_id, car_id)
        )
    ");

    // starsze bazy nie mają kolumn rabatu w tabeli wypożyczeń
    $cols = array_column($pdo->query('PRAGMA table_info(rentals)')->fetchAll(), 'name');
    foreach ([
        'promo_code' => 'TEXT',
        'promo_percent' => 'INTEGER NOT NULL DEFAULT 0',
        'discount' => 'REAL NOT NULL DEFAULT 0',
        'cancelled_at' => 'TEXT',
    ] as $name => $def) {
        if (!in_array($name, $cols, true)) {
            $pdo->exec("ALTER TABLE rentals ADD COLUMN $name $def");
        }
    }

    // Starsza tabela rentals ma CHECK bez statusu 'cancelled'. SQLite nie zmienia ograniczeń,
    // więc przebudowujemy tabelę (jednorazowo, z zachowaniem wszystkich danych).
    $ddl = (string) $pdo->query("SELECT sql FROM sqlite_master WHERE type='table' AND name='rentals'")->fetchColumn();
    if (!str_contains($ddl, "'cancelled'")) {
        $pdo->exec('PRAGMA foreign_keys = OFF');
        try {
            $pdo->exec('BEGIN');
            $pdo->exec("
                CREATE TABLE rentals_new (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    car_id INTEGER NOT NULL REFERENCES cars(id),
                    customer_id INTEGER NOT NULL REFERENCES customers(id),
                    start_date TEXT NOT NULL,
                    end_date TEXT NOT NULL,
                    return_date TEXT,
                    daily_rate REAL NOT NULL,
                    total_cost REAL NOT NULL,
                    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','returned','cancelled')),
                    promo_code TEXT,
                    promo_percent INTEGER NOT NULL DEFAULT 0,
                    discount REAL NOT NULL DEFAULT 0,
                    cancelled_at TEXT
                )
            ");
            $pdo->exec('INSERT INTO rentals_new (id, car_id, customer_id, start_date, end_date, return_date, daily_rate, total_cost, status, promo_code, promo_percent, discount, cancelled_at)
                        SELECT id, car_id, customer_id, start_date, end_date, return_date, daily_rate, total_cost, status, promo_code, promo_percent, discount, cancelled_at FROM rentals');
            $pdo->exec('DROP TABLE rentals');
            $pdo->exec('ALTER TABLE rentals_new RENAME TO rentals');
            $pdo->exec('COMMIT');
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->exec('ROLLBACK');
            }
            throw $e;
        } finally {
            $pdo->exec('PRAGMA foreign_keys = ON');
        }
    }

    // opinie: jedna na zakończone wypożyczenie
    $pdo->exec("
        CREATE TABLE IF NOT EXISTS reviews (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            rental_id INTEGER NOT NULL UNIQUE REFERENCES rentals(id) ON DELETE CASCADE,
            car_id INTEGER NOT NULL REFERENCES cars(id) ON DELETE CASCADE,
            customer_id INTEGER NOT NULL REFERENCES customers(id),
            rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
            comment TEXT,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX IF NOT EXISTS idx_reviews_car ON reviews(car_id);
    ");

    // płatności (dodatnie kwoty) i zwroty środków (ujemne); suma = ile klient faktycznie wpłacił
    $pdo->exec("
        CREATE TABLE IF NOT EXISTS payments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            rental_id INTEGER NOT NULL REFERENCES rentals(id) ON DELETE CASCADE,
            amount REAL NOT NULL,
            method TEXT NOT NULL CHECK (method IN ('card','blik','transfer','cash','refund')),
            reference TEXT NOT NULL,
            card_last4 TEXT,
            created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX IF NOT EXISTS idx_payments_rental ON payments(rental_id);
    ");

    // pomoc techniczna: zgłoszenia klientów i wątek wiadomości (klient ↔ obsługa)
    $pdo->exec("
        CREATE TABLE IF NOT EXISTS support_tickets (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            rental_id INTEGER REFERENCES rentals(id) ON DELETE SET NULL,
            category TEXT NOT NULL CHECK (category IN ('breakdown','car','booking','payment','account','website','other')),
            subject TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','answered','closed')),
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX IF NOT EXISTS idx_support_user ON support_tickets(user_id, status);
        CREATE TABLE IF NOT EXISTS support_messages (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            ticket_id INTEGER NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
            user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
            is_staff INTEGER NOT NULL DEFAULT 0,
            body TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX IF NOT EXISTS idx_support_msg ON support_messages(ticket_id);
    ");
}

function seed_promos(PDO $pdo): void
{
    if ((int) $pdo->query('SELECT COUNT(*) FROM promos')->fetchColumn() > 0) {
        return;
    }
    $st = $pdo->prepare('INSERT INTO promos (code, title, discount_percent, min_days, active) VALUES (?,?,?,?,1)');
    foreach ([
        ['START10', 'Na dobry początek', 10, 1],
        ['ZIMA20', 'Zimowa promocja — od 3 dni', 20, 3],
        ['TYDZIEN15', 'Tydzień z autem — od 7 dni', 15, 7],
    ] as $p) {
        $st->execute($p);
    }
}
