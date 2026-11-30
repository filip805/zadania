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
            status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','returned'))
        );
    ");

    seed($pdo);
    return $pdo;
}

function seed(PDO $pdo): void
{
    if ((int) $pdo->query('SELECT COUNT(*) FROM cars')->fetchColumn() > 0) {
        return;
    }

    $cars = $pdo->prepare('INSERT INTO cars (brand, model, plate, year, daily_rate, status) VALUES (?,?,?,?,?,?)');
    foreach ([
        ['Toyota', 'Yaris', 'WA 12345', 2021, 120.00, 'available'],
        ['Skoda', 'Octavia', 'KR 55821', 2022, 180.00, 'available'],
        ['Volkswagen', 'Golf', 'PO 7788A', 2020, 150.00, 'available'],
        ['Ford', 'Focus', 'GD 31092', 2019, 130.00, 'maintenance'],
        ['BMW', 'X3', 'WR 90210', 2023, 320.00, 'available'],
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
