<?php
declare(strict_types=1);

require __DIR__ . '/db.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

// ---------- helpers ----------

function respond($data, int $code = 200): never
{
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function fail(string $message, int $code = 400, array $details = []): never
{
    respond(['error' => $message, 'details' => $details], $code);
}

function body(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === '' || $raw === false) {
        return [];
    }
    $data = json_decode($raw, true);
    if (!is_array($data)) {
        fail('Nieprawidłowy JSON w treści żądania.');
    }
    return $data;
}

function valid_date(mixed $s): ?DateTimeImmutable
{
    if (!is_string($s)) {
        return null;
    }
    $d = DateTimeImmutable::createFromFormat('!Y-m-d', $s);
    return ($d && $d->format('Y-m-d') === $s) ? $d : null;
}

function str_field(array $in, string $key, string $label, array &$errors, int $max = 100): string
{
    $v = trim((string) ($in[$key] ?? ''));
    if ($v === '') {
        $errors[$key] = "$label jest wymagane.";
    } elseif (mb_strlen($v) > $max) {
        $errors[$key] = "$label jest za długie (max $max znaków).";
    }
    return $v;
}

function days_between(DateTimeImmutable $a, DateTimeImmutable $b): int
{
    return (int) $a->diff($b)->format('%r%a');
}

// ---------- validation ----------

function validate_car(array $in): array
{
    $e = [];
    $car = [
        'brand' => str_field($in, 'brand', 'Marka', $e),
        'model' => str_field($in, 'model', 'Model', $e),
        'plate' => strtoupper(str_field($in, 'plate', 'Numer rejestracyjny', $e, 20)),
        'year' => filter_var($in['year'] ?? null, FILTER_VALIDATE_INT),
        'daily_rate' => filter_var($in['daily_rate'] ?? null, FILTER_VALIDATE_FLOAT),
        'status' => (string) ($in['status'] ?? 'available'),
    ];
    $max = (int) date('Y') + 1;
    if ($car['year'] === false || $car['year'] < 1980 || $car['year'] > $max) {
        $e['year'] = "Rok produkcji musi być liczbą z zakresu 1980–$max.";
    }
    if ($car['daily_rate'] === false || $car['daily_rate'] <= 0 || $car['daily_rate'] > 100000) {
        $e['daily_rate'] = 'Stawka dobowa musi być liczbą większą od 0.';
    }
    if (!in_array($car['status'], ['available', 'maintenance'], true)) {
        $e['status'] = 'Nieprawidłowy status.';
    }
    if ($e) {
        fail('Błędy walidacji.', 422, $e);
    }
    return $car;
}

function validate_customer(array $in): array
{
    $e = [];
    $c = [
        'first_name' => str_field($in, 'first_name', 'Imię', $e),
        'last_name' => str_field($in, 'last_name', 'Nazwisko', $e),
        'email' => strtolower(str_field($in, 'email', 'E-mail', $e, 150)),
        'phone' => str_field($in, 'phone', 'Telefon', $e, 30),
        'license_number' => str_field($in, 'license_number', 'Numer prawa jazdy', $e, 30),
    ];
    if (!isset($e['email']) && !filter_var($c['email'], FILTER_VALIDATE_EMAIL)) {
        $e['email'] = 'Nieprawidłowy adres e-mail.';
    }
    if (!isset($e['phone']) && !preg_match('/^[0-9+\-\s()]{6,30}$/', $c['phone'])) {
        $e['phone'] = 'Nieprawidłowy numer telefonu.';
    }
    if ($e) {
        fail('Błędy walidacji.', 422, $e);
    }
    return $c;
}

// ---------- business logic ----------

function car_is_free(PDO $pdo, int $carId, string $from, string $to): bool
{
    $st = $pdo->prepare("SELECT COUNT(*) FROM rentals
        WHERE car_id = ? AND status = 'active' AND start_date < ? AND end_date > ?");
    $st->execute([$carId, $to, $from]);
    return (int) $st->fetchColumn() === 0;
}

function validate_promo(array $in): array
{
    $e = [];
    $p = [
        'code' => strtoupper(str_field($in, 'code', 'Kod', $e, 20)),
        'title' => str_field($in, 'title', 'Nazwa promocji', $e, 60),
        'discount_percent' => filter_var($in['discount_percent'] ?? null, FILTER_VALIDATE_INT),
        'min_days' => filter_var($in['min_days'] ?? 1, FILTER_VALIDATE_INT),
        'active' => (string) ($in['active'] ?? '1') === '0' ? 0 : 1,
    ];
    if (!isset($e['code']) && !preg_match('/^[A-Z0-9_-]{3,20}$/', $p['code'])) {
        $e['code'] = 'Kod: 3–20 znaków (litery bez polskich znaków, cyfry, - lub _).';
    }
    if ($p['discount_percent'] === false || $p['discount_percent'] < 1 || $p['discount_percent'] > 90) {
        $e['discount_percent'] = 'Rabat musi być liczbą całkowitą od 1 do 90%.';
    }
    if ($p['min_days'] === false || $p['min_days'] < 1 || $p['min_days'] > 365) {
        $e['min_days'] = 'Minimalna liczba dni: 1–365.';
    }
    if ($e) {
        fail('Błędy walidacji.', 422, $e);
    }
    return $p;
}

function find_promo(PDO $pdo, string $code, int $days): array
{
    $st = $pdo->prepare('SELECT * FROM promos WHERE code = ?');
    $st->execute([strtoupper($code)]);
    $p = $st->fetch();
    if (!$p || !(int) $p['active']) {
        fail('Błędy walidacji.', 422, ['promo_code' => 'Nieprawidłowy lub nieaktywny kod promocyjny.']);
    }
    if ($days < (int) $p['min_days']) {
        fail('Błędy walidacji.', 422, ['promo_code' => "Ten kod wymaga wynajmu na co najmniej {$p['min_days']} dni."]);
    }
    return $p;
}

function unique_violation(PDOException $e): bool
{
    return str_contains($e->getMessage(), 'UNIQUE');
}

// ---------- routing ----------

$method = $_SERVER['REQUEST_METHOD'];
$path = $_SERVER['PATH_INFO'] ?? '';
if ($path === '') {
    $uri = parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH) ?? '';
    $pos = strpos($uri, 'index.php');
    $path = $pos !== false ? substr($uri, $pos + strlen('index.php')) : '';
}
$seg = array_values(array_filter(explode('/', trim($path, '/')), 'strlen'));
$resource = $seg[0] ?? '';
$id = isset($seg[1]) && ctype_digit($seg[1]) ? (int) $seg[1] : null;
$action = $seg[2] ?? ($id === null ? ($seg[1] ?? null) : null);

try {
    $pdo = db();

    switch ($resource) {
        // ===== dashboard =====
        case 'dashboard':
            if ($method !== 'GET') fail('Metoda niedozwolona.', 405);
            $today = date('Y-m-d');
            $one = fn(string $sql, array $p = []) => (function () use ($pdo, $sql, $p) {
                $s = $pdo->prepare($sql);
                $s->execute($p);
                return $s->fetchColumn();
            })();
            $total = (int) $one('SELECT COUNT(*) FROM cars');
            $rentedNow = (int) $one("SELECT COUNT(DISTINCT car_id) FROM rentals WHERE status='active' AND start_date <= ?", [$today]);
            respond([
                'cars_total' => $total,
                'cars_maintenance' => (int) $one("SELECT COUNT(*) FROM cars WHERE status='maintenance'"),
                'cars_rented' => $rentedNow,
                'cars_available' => (int) $one("SELECT COUNT(*) FROM cars WHERE status='available' AND id NOT IN (SELECT car_id FROM rentals WHERE status='active' AND start_date <= ?)", [$today]),
                'customers_total' => (int) $one('SELECT COUNT(*) FROM customers'),
                'rentals_active' => (int) $one("SELECT COUNT(*) FROM rentals WHERE status='active'"),
                'rentals_overdue' => (int) $one("SELECT COUNT(*) FROM rentals WHERE status='active' AND end_date < ?", [$today]),
                'revenue' => (float) $one("SELECT COALESCE(SUM(total_cost),0) FROM rentals WHERE status='returned'"),
            ]);

        // ===== cars =====
        case 'cars':
            if ($method === 'GET' && $action === 'availability') {
                $from = valid_date($_GET['from'] ?? null);
                $to = valid_date($_GET['to'] ?? null);
                if (!$from || !$to) fail('Podaj daty from i to w formacie RRRR-MM-DD.', 422);
                if ($to <= $from) fail('Data końca musi być późniejsza niż data początku.', 422);
                $cars = $pdo->query("SELECT * FROM cars WHERE status='available' ORDER BY brand, model")->fetchAll();
                $free = array_values(array_filter($cars, fn($c) => car_is_free($pdo, (int) $c['id'], $from->format('Y-m-d'), $to->format('Y-m-d'))));
                respond($free);
            }
            if ($method === 'GET' && $id === null) {
                respond($pdo->query('SELECT * FROM cars ORDER BY brand, model')->fetchAll());
            }
            if ($method === 'POST' && $id === null) {
                $c = validate_car(body());
                try {
                    $pdo->prepare('INSERT INTO cars (brand, model, plate, year, daily_rate, status) VALUES (:brand,:model,:plate,:year,:daily_rate,:status)')->execute($c);
                } catch (PDOException $e) {
                    if (unique_violation($e)) fail('Auto o takim numerze rejestracyjnym już istnieje.', 409);
                    throw $e;
                }
                respond(['id' => (int) $pdo->lastInsertId()] + $c, 201);
            }
            if ($id !== null && $method === 'PUT') {
                $c = validate_car(body());
                try {
                    $st = $pdo->prepare('UPDATE cars SET brand=:brand, model=:model, plate=:plate, year=:year, daily_rate=:daily_rate, status=:status WHERE id=:id');
                    $st->execute($c + ['id' => $id]);
                } catch (PDOException $e) {
                    if (unique_violation($e)) fail('Auto o takim numerze rejestracyjnym już istnieje.', 409);
                    throw $e;
                }
                if ($st->rowCount() === 0 && !$pdo->query("SELECT 1 FROM cars WHERE id=$id")->fetch()) fail('Nie znaleziono auta.', 404);
                respond(['id' => $id] + $c);
            }
            if ($id !== null && $method === 'DELETE') {
                $s = $pdo->prepare('SELECT COUNT(*) FROM rentals WHERE car_id=?');
                $s->execute([$id]);
                if ((int) $s->fetchColumn() > 0) fail('Nie można usunąć auta, które ma historię wypożyczeń.', 409);
                $st = $pdo->prepare('DELETE FROM cars WHERE id=?');
                $st->execute([$id]);
                if ($st->rowCount() === 0) fail('Nie znaleziono auta.', 404);
                respond(['deleted' => $id]);
            }
            fail('Nieznany endpoint.', 404);

        // ===== customers =====
        case 'customers':
            if ($method === 'GET' && $id === null) {
                respond($pdo->query('SELECT * FROM customers ORDER BY last_name, first_name')->fetchAll());
            }
            if ($method === 'POST' && $id === null) {
                $c = validate_customer(body());
                try {
                    $pdo->prepare('INSERT INTO customers (first_name,last_name,email,phone,license_number) VALUES (:first_name,:last_name,:email,:phone,:license_number)')->execute($c);
                } catch (PDOException $e) {
                    if (unique_violation($e)) fail('Klient z takim adresem e-mail już istnieje.', 409);
                    throw $e;
                }
                respond(['id' => (int) $pdo->lastInsertId()] + $c, 201);
            }
            if ($id !== null && $method === 'PUT') {
                $c = validate_customer(body());
                try {
                    $st = $pdo->prepare('UPDATE customers SET first_name=:first_name,last_name=:last_name,email=:email,phone=:phone,license_number=:license_number WHERE id=:id');
                    $st->execute($c + ['id' => $id]);
                } catch (PDOException $e) {
                    if (unique_violation($e)) fail('Klient z takim adresem e-mail już istnieje.', 409);
                    throw $e;
                }
                if ($st->rowCount() === 0 && !$pdo->query("SELECT 1 FROM customers WHERE id=$id")->fetch()) fail('Nie znaleziono klienta.', 404);
                respond(['id' => $id] + $c);
            }
            if ($id !== null && $method === 'DELETE') {
                $s = $pdo->prepare('SELECT COUNT(*) FROM rentals WHERE customer_id=?');
                $s->execute([$id]);
                if ((int) $s->fetchColumn() > 0) fail('Nie można usunąć klienta, który ma historię wypożyczeń.', 409);
                $st = $pdo->prepare('DELETE FROM customers WHERE id=?');
                $st->execute([$id]);
                if ($st->rowCount() === 0) fail('Nie znaleziono klienta.', 404);
                respond(['deleted' => $id]);
            }
            fail('Nieznany endpoint.', 404);

        // ===== promos =====
        case 'promos':
            if ($method === 'GET' && $id === null) {
                respond($pdo->query('SELECT * FROM promos ORDER BY active DESC, discount_percent DESC, code')->fetchAll());
            }
            if ($method === 'POST' && $id === null) {
                $p = validate_promo(body());
                try {
                    $pdo->prepare('INSERT INTO promos (code,title,discount_percent,min_days,active) VALUES (:code,:title,:discount_percent,:min_days,:active)')->execute($p);
                } catch (PDOException $e) {
                    if (unique_violation($e)) fail('Taki kod promocyjny już istnieje.', 409);
                    throw $e;
                }
                respond(['id' => (int) $pdo->lastInsertId()] + $p, 201);
            }
            if ($id !== null && $method === 'PUT') {
                $p = validate_promo(body());
                try {
                    $st = $pdo->prepare('UPDATE promos SET code=:code,title=:title,discount_percent=:discount_percent,min_days=:min_days,active=:active WHERE id=:id');
                    $st->execute($p + ['id' => $id]);
                } catch (PDOException $e) {
                    if (unique_violation($e)) fail('Taki kod promocyjny już istnieje.', 409);
                    throw $e;
                }
                if ($st->rowCount() === 0 && !$pdo->query("SELECT 1 FROM promos WHERE id=$id")->fetch()) fail('Nie znaleziono promocji.', 404);
                respond(['id' => $id] + $p);
            }
            if ($id !== null && $method === 'DELETE') {
                $st = $pdo->prepare('DELETE FROM promos WHERE id=?');
                $st->execute([$id]);
                if ($st->rowCount() === 0) fail('Nie znaleziono promocji.', 404);
                respond(['deleted' => $id]);
            }
            fail('Nieznany endpoint.', 404);

        // ===== rentals =====
        case 'rentals':
            if ($method === 'GET' && $id === null) {
                respond($pdo->query("
                    SELECT r.*, c.brand, c.model, c.plate,
                           cu.first_name || ' ' || cu.last_name AS customer_name
                    FROM rentals r
                    JOIN cars c ON c.id = r.car_id
                    JOIN customers cu ON cu.id = r.customer_id
                    ORDER BY (r.status = 'active') DESC, r.start_date DESC, r.id DESC
                ")->fetchAll());
            }
            if ($method === 'POST' && $id === null) {
                $in = body();
                $e = [];
                $carId = filter_var($in['car_id'] ?? null, FILTER_VALIDATE_INT);
                $custId = filter_var($in['customer_id'] ?? null, FILTER_VALIDATE_INT);
                $from = valid_date($in['start_date'] ?? null);
                $to = valid_date($in['end_date'] ?? null);
                if ($carId === false) $e['car_id'] = 'Wybierz auto.';
                if ($custId === false) $e['customer_id'] = 'Wybierz klienta.';
                if (!$from) $e['start_date'] = 'Nieprawidłowa data początku (RRRR-MM-DD).';
                if (!$to) $e['end_date'] = 'Nieprawidłowa data końca (RRRR-MM-DD).';
                if (!$e && $to <= $from) $e['end_date'] = 'Data końca musi być późniejsza niż data początku.';
                if ($e) fail('Błędy walidacji.', 422, $e);

                $car = $pdo->prepare('SELECT * FROM cars WHERE id=?');
                $car->execute([$carId]);
                $car = $car->fetch();
                if (!$car) fail('Nie znaleziono auta.', 404);
                $cust = $pdo->prepare('SELECT 1 FROM customers WHERE id=?');
                $cust->execute([$custId]);
                if (!$cust->fetch()) fail('Nie znaleziono klienta.', 404);
                if ($car['status'] !== 'available') fail('Auto jest w serwisie i nie można go wypożyczyć.', 409);

                $f = $from->format('Y-m-d');
                $t = $to->format('Y-m-d');
                $days = days_between($from, $to);
                $gross = round($days * (float) $car['daily_rate'], 2);

                $code = trim((string) ($in['promo_code'] ?? ''));
                $promoCode = null;
                $percent = 0;
                $discount = 0.0;
                if ($code !== '') {
                    $promo = find_promo($pdo, $code, $days);
                    $promoCode = $promo['code'];
                    $percent = (int) $promo['discount_percent'];
                    $discount = round($gross * $percent / 100, 2);
                }
                $total = round($gross - $discount, 2);

                $pdo->exec('BEGIN IMMEDIATE');
                if (!car_is_free($pdo, $carId, $f, $t)) {
                    $pdo->exec('ROLLBACK');
                    fail('Auto jest już zarezerwowane w wybranym terminie.', 409);
                }
                $pdo->prepare("INSERT INTO rentals (car_id, customer_id, start_date, end_date, daily_rate, total_cost, promo_code, promo_percent, discount, status) VALUES (?,?,?,?,?,?,?,?,?, 'active')")
                    ->execute([$carId, $custId, $f, $t, $car['daily_rate'], $total, $promoCode, $percent, $discount]);
                $newId = (int) $pdo->lastInsertId();
                $pdo->exec('COMMIT');
                respond(['id' => $newId, 'days' => $days, 'discount' => $discount, 'total_cost' => $total], 201);
            }
            if ($id !== null && $action === 'return' && $method === 'PUT') {
                $st = $pdo->prepare('SELECT * FROM rentals WHERE id=?');
                $st->execute([$id]);
                $r = $st->fetch();
                if (!$r) fail('Nie znaleziono wypożyczenia.', 404);
                if ($r['status'] === 'returned') fail('To wypożyczenie zostało już zakończone.', 409);

                $in = body();
                $ret = isset($in['return_date']) && $in['return_date'] !== ''
                    ? valid_date($in['return_date'])
                    : new DateTimeImmutable('today');
                if (!$ret) fail('Nieprawidłowa data zwrotu (RRRR-MM-DD).', 422);
                $start = new DateTimeImmutable($r['start_date']);
                $end = new DateTimeImmutable($r['end_date']);
                if ($ret < $start) fail('Data zwrotu nie może być wcześniejsza niż data początku.', 422);

                // Płatne są co najmniej dni z rezerwacji; spóźnienie dolicza dodatkowe dni.
                $days = max(days_between($start, $end), days_between($start, $ret));
                $gross = round($days * (float) $r['daily_rate'], 2);
                $discount = round($gross * (int) $r['promo_percent'] / 100, 2);
                $total = round($gross - $discount, 2);
                $pdo->prepare("UPDATE rentals SET status='returned', return_date=?, total_cost=?, discount=? WHERE id=?")
                    ->execute([$ret->format('Y-m-d'), $total, $discount, $id]);
                respond(['id' => $id, 'return_date' => $ret->format('Y-m-d'), 'days' => $days, 'total_cost' => $total]);
            }
            fail('Nieznany endpoint.', 404);

        default:
            fail('Nieznany endpoint.', 404);
    }
} catch (PDOException $e) {
    error_log('DriveDesk DB error: ' . $e->getMessage());
    fail('Błąd bazy danych.', 500);
}
