<?php
declare(strict_types=1);

require __DIR__ . '/db.php';
require __DIR__ . '/mail.php';

session_name('drivedesk');
session_set_cookie_params(['lifetime' => 0, 'path' => '/', 'httponly' => true, 'samesite' => 'Lax']);
session_start();

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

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

const PHOTO_DIR = __DIR__ . '/../uploads/cars';
const PHOTO_URL = 'uploads/cars';
const PHOTO_MAX_BYTES = 5 * 1024 * 1024;

function delete_photo_file(?string $photo): void
{
    if (!$photo || !preg_match('#^uploads/cars/[A-Za-z0-9_.-]+$#', $photo)) {
        return;
    }
    $file = __DIR__ . '/../' . $photo;
    if (is_file($file)) {
        @unlink($file);
    }
}

/** Waliduje wgrany plik i zapisuje go; zwraca ścieżkę względną (np. uploads/cars/car5_ab12.jpg). */
function save_car_photo(?array $file, int $carId): string
{
    if ($file === null || !isset($file['error'])) {
        fail('Nie wybrano pliku albo przekracza on limit serwera (post_max_size).', 422, ['photo' => 'Nie wybrano pliku albo jest za duży.']);
    }
    if (is_array($file['error'])) {
        fail('Wyślij jeden plik.', 422, ['photo' => 'Wyślij jeden plik.']);
    }
    $err = (int) $file['error'];
    if ($err === UPLOAD_ERR_INI_SIZE || $err === UPLOAD_ERR_FORM_SIZE) {
        fail('Plik jest za duży.', 422, ['photo' => 'Plik jest za duży (max 5 MB).']);
    }
    if ($err !== UPLOAD_ERR_OK) {
        fail('Nie udało się wgrać pliku.', 422, ['photo' => 'Nie udało się wgrać pliku (kod ' . $err . ').']);
    }
    $tmp = (string) $file['tmp_name'];
    if (!is_uploaded_file($tmp)) {
        fail('Nieprawidłowy plik.', 422, ['photo' => 'Nieprawidłowy plik.']);
    }
    if ((int) $file['size'] > PHOTO_MAX_BYTES) {
        fail('Plik jest za duży.', 422, ['photo' => 'Plik jest za duży (max 5 MB).']);
    }
    $info = @getimagesize($tmp);
    $types = [IMAGETYPE_JPEG => 'jpg', IMAGETYPE_PNG => 'png', IMAGETYPE_WEBP => 'webp'];
    if (!$info || !isset($types[$info[2]])) {
        fail('Nieobsługiwany format.', 422, ['photo' => 'Dozwolone formaty: JPG, PNG, WebP.']);
    }
    if ($info[0] * $info[1] > 40_000_000) {
        fail('Obraz jest zbyt duży.', 422, ['photo' => 'Obraz ma zbyt dużą rozdzielczość.']);
    }
    if (!is_dir(PHOTO_DIR) && !mkdir(PHOTO_DIR, 0775, true) && !is_dir(PHOTO_DIR)) {
        fail('Nie można utworzyć katalogu na zdjęcia.', 500);
    }
    $name = sprintf('car%d_%s.%s', $carId, bin2hex(random_bytes(6)), $types[$info[2]]);
    if (!move_uploaded_file($tmp, PHOTO_DIR . '/' . $name)) {
        fail('Nie udało się zapisać pliku (sprawdź uprawnienia katalogu uploads/).', 500);
    }
    return PHOTO_URL . '/' . $name;
}

// średnia ocen i liczba opinii dołączane do aut (alias tabeli: c)
const CAR_RATING_COLS = '(SELECT ROUND(AVG(v.rating), 1) FROM reviews v WHERE v.car_id = c.id) AS rating_avg, (SELECT COUNT(*) FROM reviews v WHERE v.car_id = c.id) AS rating_count';

function rental_number(int $id): string
{
    return 'WYP-' . str_pad((string) $id, 6, '0', STR_PAD_LEFT);
}

function validate_review(array $in): array
{
    $e = [];
    $rating = filter_var($in['rating'] ?? null, FILTER_VALIDATE_INT);
    if ($rating === false || $rating < 1 || $rating > 5) {
        $e['rating'] = 'Wybierz ocenę od 1 do 5 gwiazdek.';
    }
    $comment = trim((string) ($in['comment'] ?? ''));
    if (mb_strlen($comment) > 1000) {
        $e['comment'] = 'Komentarz jest za długi (max 1000 znaków).';
    }
    if ($e) {
        fail('Błędy walidacji.', 422, $e);
    }
    return ['rating' => $rating, 'comment' => $comment === '' ? null : $comment];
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
        'description' => trim((string) ($in['description'] ?? '')),
    ];
    if (mb_strlen($car['description']) > 2000) {
        $e['description'] = 'Opis jest za długi (max 2000 znaków).';
    }
    if ($car['description'] === '') {
        $car['description'] = null;
    }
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

function validate_customer(array $in, array $extra = []): array
{
    $e = $extra;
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

function password_error(mixed $pw): ?string
{
    $pw = (string) $pw;
    if (strlen($pw) < 8) return 'Hasło musi mieć co najmniej 8 znaków.';
    if (strlen($pw) > 72) return 'Hasło może mieć maksymalnie 72 znaki.';
    return null;
}

function current_user(PDO $pdo): ?array
{
    $uid = $_SESSION['uid'] ?? null;
    if (!$uid) return null;
    $st = $pdo->prepare('SELECT id, email, role, customer_id FROM users WHERE id = ?');
    $st->execute([$uid]);
    $u = $st->fetch();
    if (!$u) {
        unset($_SESSION['uid']);
        return null;
    }
    return $u;
}

function user_payload(PDO $pdo, array $u): array
{
    $name = $u['email'];
    if ($u['customer_id']) {
        $st = $pdo->prepare("SELECT first_name || ' ' || last_name FROM customers WHERE id = ?");
        $st->execute([$u['customer_id']]);
        $name = $st->fetchColumn() ?: $name;
    }
    return ['id' => (int) $u['id'], 'email' => $u['email'], 'role' => $u['role'], 'customer_id' => $u['customer_id'], 'name' => $name];
}

function unique_violation(PDOException $e): bool
{
    return str_contains($e->getMessage(), 'UNIQUE');
}

// ---------- limity prób i adres aplikacji ----------

function client_ip(): string
{
    return (string) ($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0');
}

function throttle_count(PDO $pdo, string $bucket, int $window): int
{
    $st = $pdo->prepare('SELECT COUNT(*) FROM throttle WHERE bucket = ? AND at > ?');
    $st->execute([$bucket, time() - $window]);
    return (int) $st->fetchColumn();
}

function throttle_hit(PDO $pdo, string $bucket): void
{
    $pdo->prepare('INSERT INTO throttle (bucket, at) VALUES (?, ?)')->execute([$bucket, time()]);
    if (random_int(1, 20) === 1) {
        $pdo->prepare('DELETE FROM throttle WHERE at < ?')->execute([time() - 86400]);
    }
}

/** Publiczny adres aplikacji do linków w mailach (bez końcowego ukośnika) albo null, gdy nie można go bezpiecznie ustalić. */
function app_base_url(): ?string
{
    $cfg = trim((string) (mail_config()['base_url'] ?? ''));
    if ($cfg !== '') return rtrim($cfg, '/');

    // Bez base_url ufamy nagłówkowi Host tylko dla localhost i sieci lokalnej (ochrona przed podmianą linku).
    $host = strtolower((string) ($_SERVER['HTTP_HOST'] ?? ''));
    if (!preg_match('/^(\[::1\]|[a-z0-9.\-]+)(:\d{1,5})?$/', $host)) return null;
    $name = preg_replace('/:\d+$/', '', $host);
    $local = $name === 'localhost' || $name === '[::1]' || str_ends_with($name, '.local')
        || preg_match('/^(127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/', $name) === 1;
    if (!$local) return null;

    $scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
    $dir = str_replace('\\', '/', dirname(dirname((string) ($_SERVER['SCRIPT_NAME'] ?? '/api/index.php'))));
    $dir = ($dir === '/' || $dir === '.') ? '' : rtrim($dir, '/');
    return $scheme . '://' . $host . $dir;
}

// ---------- pomoc techniczna ----------

const SUPPORT_CATEGORIES = [
    'breakdown' => 'Awaria lub wypadek w trakcie wynajmu',
    'car' => 'Problem z autem',
    'booking' => 'Rezerwacja',
    'payment' => 'Płatność',
    'account' => 'Konto i logowanie',
    'website' => 'Błąd strony lub aplikacji',
    'other' => 'Inne',
];

const SUPPORT_SELECT = "SELECT t.*, u.email AS user_email,
        COALESCE(c.first_name || ' ' || c.last_name, u.email) AS customer_name,
        r.id AS rental_ref, TRIM(COALESCE(ca.brand, '') || ' ' || COALESCE(ca.model, '')) AS rental_car,
        (SELECT COUNT(*) FROM support_messages m WHERE m.ticket_id = t.id) AS messages
    FROM support_tickets t
    JOIN users u ON u.id = t.user_id
    LEFT JOIN customers c ON c.id = u.customer_id
    LEFT JOIN rentals r ON r.id = t.rental_id
    LEFT JOIN cars ca ON ca.id = r.car_id";

function support_number(int $id): string
{
    return 'ZGL-' . str_pad((string) $id, 6, '0', STR_PAD_LEFT);
}

/** Zwraca zgłoszenie, jeśli użytkownik jest jego właścicielem albo administratorem; inaczej 404 (nie ujawniamy, że istnieje). */
function support_ticket(PDO $pdo, int $id, array $user): array
{
    $st = $pdo->prepare(SUPPORT_SELECT . ' WHERE t.id = ?');
    $st->execute([$id]);
    $t = $st->fetch();
    if (!$t || ($user['role'] !== 'admin' && (int) $t['user_id'] !== (int) $user['id'])) {
        fail('Nie znaleziono zgłoszenia.', 404);
    }
    return $t;
}

/** Powiadomienie e-mail jest dodatkiem: błąd wysyłki nigdy nie psuje zapisu zgłoszenia. */
function support_notify(array $emails, string $subject, string $text): void
{
    $subject = str_replace(["\r", "\n"], ' ', $subject);
    foreach (array_unique($emails) as $to) {
        try {
            send_mail((string) $to, $subject, $text);
        } catch (Throwable $e) {
            error_log('DriveDesk support mail: ' . $e->getMessage());
        }
    }
}

function support_admin_emails(PDO $pdo): array
{
    return $pdo->query("SELECT email FROM users WHERE role = 'admin'")->fetchAll(PDO::FETCH_COLUMN);
}

function support_mail_text(array $t, string $intro, string $msg): string
{
    $base = app_base_url();
    return $intro . "\n\n"
        . 'Zgłoszenie: ' . support_number((int) $t['id']) . ' — ' . $t['subject'] . "\n"
        . 'Kategoria: ' . (SUPPORT_CATEGORIES[$t['category']] ?? $t['category']) . "\n\n"
        . mb_substr($msg, 0, 500) . (mb_strlen($msg) > 500 ? '…' : '') . "\n\n"
        . ($base ? "Zaloguj się, aby odpowiedzieć: $base/index.html\n" : '');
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

    // Ochrona CSRF: żądania zmieniające dane muszą mieć nagłówek ustawiany tylko przez nasz frontend.
    if ($method !== 'GET' && ($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '') !== 'drivedesk') {
        fail('Brak wymaganego nagłówka żądania.', 403);
    }

    // ===== auth =====
    if ($resource === 'auth') {
        $in = $method === 'GET' ? [] : body();

        if ($action === 'me' && $method === 'GET') {
            $u = current_user($pdo);
            respond(['user' => $u ? user_payload($pdo, $u) : null, 'default_password' => $u && !empty($_SESSION['default_pw'])]);
        }

        if ($action === 'register' && $method === 'POST') {
            $pw = (string) ($in['password'] ?? '');
            $extra = [];
            if ($err = password_error($pw)) $extra['password'] = $err;
            if (!$extra && $pw !== (string) ($in['password2'] ?? $pw)) $extra['password2'] = 'Hasła nie są takie same.';
            $c = validate_customer($in, $extra);
            try {
                $pdo->exec('BEGIN');
                $pdo->prepare('INSERT INTO customers (first_name,last_name,email,phone,license_number) VALUES (:first_name,:last_name,:email,:phone,:license_number)')->execute($c);
                $cid = (int) $pdo->lastInsertId();
                $pdo->prepare("INSERT INTO users (email, password_hash, role, customer_id) VALUES (?,?, 'user', ?)")
                    ->execute([$c['email'], password_hash($pw, PASSWORD_DEFAULT), $cid]);
                $uid = (int) $pdo->lastInsertId();
                $pdo->exec('COMMIT');
            } catch (PDOException $e) {
                if ($pdo->inTransaction()) $pdo->exec('ROLLBACK');
                if (unique_violation($e)) fail('Konto z takim adresem e-mail już istnieje.', 409, ['email' => 'Ten adres e-mail jest już zajęty.']);
                throw $e;
            }
            session_regenerate_id(true);
            $_SESSION['uid'] = $uid;
            $_SESSION['default_pw'] = false;
            respond(['user' => user_payload($pdo, current_user($pdo)), 'default_password' => false], 201);
        }

        if ($action === 'login' && $method === 'POST') {
            $email = strtolower(trim((string) ($in['email'] ?? '')));
            // Limity w bazie (nie do obejścia przez kasowanie ciasteczek): 5 błędów na parę IP+e-mail i 20 na IP w 15 minut.
            $ip = client_ip();
            $bIp = 'login:ip:' . $ip;
            $bPair = 'login:pair:' . $ip . '|' . substr($email, 0, 150);
            if (throttle_count($pdo, $bIp, 900) >= 20 || throttle_count($pdo, $bPair, 900) >= 5) {
                fail('Zbyt wiele nieudanych prób logowania. Spróbuj ponownie za kilkanaście minut.', 429);
            }
            $pw = (string) ($in['password'] ?? '');
            $st = $pdo->prepare('SELECT * FROM users WHERE email = ?');
            $st->execute([$email]);
            $u = $st->fetch();
            if (!$u || !password_verify($pw, $u['password_hash'])) {
                throttle_hit($pdo, $bIp);
                throttle_hit($pdo, $bPair);
                usleep(300000);
                fail('Nieprawidłowy e-mail lub hasło.', 401);
            }
            session_regenerate_id(true);
            $_SESSION['uid'] = (int) $u['id'];
            $pdo->prepare('DELETE FROM throttle WHERE bucket = ?')->execute([$bPair]);
            $_SESSION['default_pw'] = $u['role'] === 'admin' && $pw === 'Admin123!';
            respond(['user' => user_payload($pdo, current_user($pdo)), 'default_password' => $_SESSION['default_pw']]);
        }

        if ($action === 'forgot' && $method === 'POST') {
            $generic = ['ok' => true, 'message' => 'Jeśli konto o tym adresie istnieje, wysłaliśmy na nie link do ustawienia nowego hasła.'];
            $email = strtolower(trim((string) ($in['email'] ?? '')));
            if ($email === '' || mb_strlen($email) > 150 || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
                fail('Błędy walidacji.', 422, ['email' => 'Podaj poprawny adres e-mail.']);
            }
            $ip = client_ip();
            // Po przekroczeniu limitu odpowiadamy tak samo, ale maila nie wysyłamy (bez spamu i bez zdradzania, które konta istnieją).
            if (throttle_count($pdo, 'forgot:ip:' . $ip, 3600) >= 10 || throttle_count($pdo, 'forgot:em:' . $email, 3600) >= 3) {
                respond($generic);
            }
            throttle_hit($pdo, 'forgot:ip:' . $ip);
            throttle_hit($pdo, 'forgot:em:' . $email);

            $st = $pdo->prepare('SELECT id, email FROM users WHERE email = ?');
            $st->execute([$email]);
            $u = $st->fetch();
            if ($u) {
                $base = app_base_url();
                if ($base === null) {
                    error_log('DriveDesk: ustaw base_url w api/mail_config.php, aby wysyłać linki resetu hasła.');
                    respond($generic);
                }
                $ttl = max(5, (int) (mail_config()['reset_ttl_min'] ?? 60));
                $token = bin2hex(random_bytes(32));
                // aktywny jest zawsze tylko najnowszy link
                $pdo->prepare('DELETE FROM password_resets WHERE user_id = ? OR expires_at < ?')->execute([$u['id'], time() - 86400]);
                $pdo->prepare('INSERT INTO password_resets (user_id, token_hash, expires_at, created_at) VALUES (?,?,?,?)')
                    ->execute([$u['id'], hash('sha256', $token), time() + $ttl * 60, time()]);
                $link = $base . '/index.html#reset=' . $token;
                send_mail(
                    (string) $u['email'],
                    'DriveDesk — ustaw nowe hasło',
                    "Cześć!\n\nOtrzymaliśmy prośbę o zresetowanie hasła do konta DriveDesk.\n"
                    . "Aby ustawić nowe hasło, otwórz ten link (ważny $ttl min, działa jednorazowo):\n\n$link\n\n"
                    . "Jeśli to nie Ty, zignoruj tę wiadomość — Twoje hasło pozostanie bez zmian.\n\nZespół DriveDesk\n"
                );
            }
            respond($generic);
        }

        if ($action === 'reset' && $method === 'POST') {
            $ip = client_ip();
            if (throttle_count($pdo, 'reset:ip:' . $ip, 900) >= 10) {
                fail('Zbyt wiele prób. Spróbuj ponownie za kilkanaście minut.', 429);
            }
            $token = (string) ($in['token'] ?? '');
            $pw = (string) ($in['password'] ?? '');
            $errs = [];
            if ($err = password_error($pw)) $errs['password'] = $err;
            elseif ($pw !== (string) ($in['password2'] ?? $pw)) $errs['password2'] = 'Hasła nie są takie same.';
            if ($errs) fail('Błędy walidacji.', 422, $errs);

            $row = false;
            if (preg_match('/^[0-9a-f]{64}$/', $token)) {
                $st = $pdo->prepare('SELECT id, user_id FROM password_resets WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?');
                $st->execute([hash('sha256', $token), time()]);
                $row = $st->fetch();
            }
            if (!$row) {
                throttle_hit($pdo, 'reset:ip:' . $ip);
                fail('Link jest nieprawidłowy lub wygasł. Poproś o nowy.', 400);
            }
            $pdo->exec('BEGIN');
            try {
                $pdo->prepare('UPDATE users SET password_hash = ? WHERE id = ?')->execute([password_hash($pw, PASSWORD_DEFAULT), $row['user_id']]);
                $pdo->prepare('DELETE FROM password_resets WHERE user_id = ?')->execute([$row['user_id']]);
                $pdo->exec('COMMIT');
            } catch (Throwable $e) {
                if ($pdo->inTransaction()) $pdo->exec('ROLLBACK');
                throw $e;
            }
            respond(['ok' => true]);
        }

        if ($action === 'logout' && $method === 'POST') {
            $_SESSION = [];
            session_destroy();
            respond(['ok' => true]);
        }

        if ($action === 'profile' && in_array($method, ['GET', 'PUT'], true)) {
            $u = current_user($pdo);
            if (!$u) fail('Zaloguj się, aby kontynuować.', 401);
            $cust = null;
            if ($u['customer_id']) {
                $st = $pdo->prepare('SELECT * FROM customers WHERE id = ?');
                $st->execute([$u['customer_id']]);
                $cust = $st->fetch() ?: null;
            }
            if ($method === 'GET') {
                respond(['email' => $u['email'], 'has_customer' => $cust !== null, 'phone' => $cust['phone'] ?? null, 'license_number' => $cust['license_number'] ?? null]);
            }
            $errs = [];
            $email = strtolower(trim((string) ($in['email'] ?? '')));
            if ($email === '') $errs['email'] = 'E-mail jest wymagany.';
            elseif (mb_strlen($email) > 150) $errs['email'] = 'E-mail jest za długi (max 150 znaków).';
            elseif (!filter_var($email, FILTER_VALIDATE_EMAIL)) $errs['email'] = 'Nieprawidłowy adres e-mail.';
            $phone = $license = null;
            if ($cust) {
                $phone = str_field($in, 'phone', 'Telefon', $errs, 30);
                $license = str_field($in, 'license_number', 'Numer prawa jazdy', $errs, 30);
                if (!isset($errs['phone']) && !preg_match('/^[0-9+\-\s()]{6,30}$/', $phone)) $errs['phone'] = 'Nieprawidłowy numer telefonu.';
            }
            // zmiana loginu (e-maila) wymaga potwierdzenia hasłem
            $emailChanged = !isset($errs['email']) && $email !== $u['email'];
            if ($emailChanged) {
                $st = $pdo->prepare('SELECT password_hash FROM users WHERE id = ?');
                $st->execute([$u['id']]);
                if (!password_verify((string) ($in['current_password'] ?? ''), (string) $st->fetchColumn())) {
                    $errs['current_password'] = 'Aby zmienić e-mail, podaj aktualne hasło.';
                }
            }
            if ($errs) fail('Błędy walidacji.', 422, $errs);
            try {
                $pdo->exec('BEGIN');
                if ($emailChanged) {
                    $pdo->prepare('UPDATE users SET email = ? WHERE id = ?')->execute([$email, $u['id']]);
                    if ($cust) $pdo->prepare('UPDATE customers SET email = ? WHERE id = ?')->execute([$email, $cust['id']]);
                }
                if ($cust) $pdo->prepare('UPDATE customers SET phone = ?, license_number = ? WHERE id = ?')->execute([$phone, $license, $cust['id']]);
                $pdo->exec('COMMIT');
            } catch (PDOException $ex) {
                if ($pdo->inTransaction()) $pdo->exec('ROLLBACK');
                if (unique_violation($ex)) fail('Ten adres e-mail jest już zajęty.', 409, ['email' => 'Ten adres e-mail jest już zajęty.']);
                throw $ex;
            }
            respond(['user' => user_payload($pdo, current_user($pdo))]);
        }

        if ($action === 'password' && $method === 'PUT') {
            $u = current_user($pdo);
            if (!$u) fail('Zaloguj się, aby kontynuować.', 401);
            $st = $pdo->prepare('SELECT password_hash FROM users WHERE id = ?');
            $st->execute([$u['id']]);
            if (!password_verify((string) ($in['current_password'] ?? ''), (string) $st->fetchColumn())) {
                fail('Błędy walidacji.', 422, ['current_password' => 'Aktualne hasło jest nieprawidłowe.']);
            }
            if ($err = password_error($in['new_password'] ?? '')) fail('Błędy walidacji.', 422, ['new_password' => $err]);
            $pdo->prepare('UPDATE users SET password_hash = ? WHERE id = ?')
                ->execute([password_hash((string) $in['new_password'], PASSWORD_DEFAULT), $u['id']]);
            $_SESSION['default_pw'] = false;
            respond(['ok' => true]);
        }
        fail('Nieznany endpoint.', 404);
    }

    // ===== wymagane logowanie + uprawnienia =====
    $user = current_user($pdo);
    // Przeglądanie floty i promocji jest publiczne (bez danych osobowych); reszta wymaga logowania.
    $publicRead = $method === 'GET' && in_array($resource, ['cars', 'promos'], true);
    if (!$user && !$publicRead) fail('Zaloguj się, aby kontynuować.', 401);
    $isAdmin = $user && $user['role'] === 'admin';
    $adminOnly = match (true) {
        in_array($resource, ['dashboard', 'customers', 'users'], true) => true,
        $resource === 'cars' && $method !== 'GET' => true,
        $resource === 'promos' && $method !== 'GET' => true,
        $resource === 'rentals' && $id !== null && !in_array($action, ['cancel', 'receipt', 'pay'], true) => true,   // zwrot auta
        default => false,
    };
    if ($adminOnly && !$isAdmin) fail($user ? 'Brak uprawnień do tej operacji.' : 'Zaloguj się, aby kontynuować.', $user ? 403 : 401);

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
            if ($method === 'GET' && $action === 'stats') {
                $agg = $pdo->query('SELECT COUNT(*) AS n, ROUND(AVG(rating), 1) AS avg, COALESCE(SUM(rating >= 4), 0) AS good FROM reviews')->fetch();
                $clients = (int) $pdo->query("SELECT COUNT(DISTINCT customer_id) FROM rentals WHERE status = 'returned'")->fetchColumn();
                $top = $pdo->query("SELECT v.rating, v.comment, v.created_at, c.brand, c.model, cu.first_name || ' ' || substr(cu.last_name, 1, 1) || '.' AS author
                    FROM reviews v JOIN cars c ON c.id = v.car_id JOIN customers cu ON cu.id = v.customer_id
                    WHERE v.rating = 5 AND v.comment IS NOT NULL AND length(v.comment) > 45
                    ORDER BY v.created_at DESC, v.id DESC LIMIT 6")->fetchAll();
                $n = (int) $agg['n'];
                respond(['clients' => $clients, 'reviews' => $n, 'avg' => $n ? (float) $agg['avg'] : null,
                         'good_pct' => $n ? (int) round($agg['good'] / $n * 100) : 0, 'top' => $top]);
            }
            if ($method === 'GET' && $action === 'availability') {
                $from = valid_date($_GET['from'] ?? null);
                $to = valid_date($_GET['to'] ?? null);
                if (!$from || !$to) fail('Podaj daty from i to w formacie RRRR-MM-DD.', 422);
                if ($to <= $from) fail('Data końca musi być późniejsza niż data początku.', 422);
                $cars = $pdo->query("SELECT c.*, " . CAR_RATING_COLS . " FROM cars c WHERE c.status='available' ORDER BY c.brand, c.model")->fetchAll();
                $free = array_values(array_filter($cars, fn($c) => car_is_free($pdo, (int) $c['id'], $from->format('Y-m-d'), $to->format('Y-m-d'))));
                respond($free);
            }
            // --- zdjęcie auta (tylko admin; patrz $adminOnly) ---
            if ($id !== null && $action === 'photo' && $method === 'POST') {
                $st = $pdo->prepare('SELECT photo FROM cars WHERE id=?');
                $st->execute([$id]);
                $row = $st->fetch();
                if (!$row) fail('Nie znaleziono auta.', 404);
                $new = save_car_photo($_FILES['photo'] ?? null, $id);
                $pdo->prepare('UPDATE cars SET photo=? WHERE id=?')->execute([$new, $id]);
                delete_photo_file($row['photo']);
                respond(['id' => $id, 'photo' => $new]);
            }
            if ($id !== null && $action === 'photo' && $method === 'DELETE') {
                $st = $pdo->prepare('SELECT photo FROM cars WHERE id=?');
                $st->execute([$id]);
                $row = $st->fetch();
                if (!$row) fail('Nie znaleziono auta.', 404);
                $pdo->prepare('UPDATE cars SET photo=NULL WHERE id=?')->execute([$id]);
                delete_photo_file($row['photo']);
                respond(['id' => $id, 'photo' => null]);
            }
            // --- zajęte terminy auta (publiczne, bez danych osobowych) ---
            if ($id !== null && $action === 'bookings' && $method === 'GET') {
                $ex = $pdo->prepare('SELECT 1 FROM cars WHERE id=?');
                $ex->execute([$id]);
                if (!$ex->fetch()) fail('Nie znaleziono auta.', 404);
                $st = $pdo->prepare("SELECT start_date, end_date FROM rentals WHERE car_id=? AND status='active' AND end_date >= ? ORDER BY start_date");
                $st->execute([$id, date('Y-m-d')]);
                respond($st->fetchAll());
            }
            if ($id !== null && $action === 'reviews' && $method === 'GET') {
                $ex = $pdo->prepare('SELECT 1 FROM cars WHERE id=?');
                $ex->execute([$id]);
                if (!$ex->fetch()) fail('Nie znaleziono auta.', 404);
                $st = $pdo->prepare("SELECT v.id, v.rating, v.comment, v.created_at, cu.first_name || ' ' || substr(cu.last_name, 1, 1) || '.' AS author
                    FROM reviews v JOIN customers cu ON cu.id = v.customer_id WHERE v.car_id = ? ORDER BY v.created_at DESC, v.id DESC");
                $st->execute([$id]);
                $items = $st->fetchAll();
                $n = count($items);
                respond(['avg' => $n ? round(array_sum(array_column($items, 'rating')) / $n, 1) : null, 'count' => $n, 'items' => $items]);
            }
            if ($id !== null && $action === null && $method === 'GET') {
                $st = $pdo->prepare('SELECT c.*, ' . CAR_RATING_COLS . ' FROM cars c WHERE c.id=?');
                $st->execute([$id]);
                $row = $st->fetch();
                if (!$row) fail('Nie znaleziono auta.', 404);
                respond($row);
            }
            if ($method === 'GET' && $id === null) {
                respond($pdo->query('SELECT c.*, ' . CAR_RATING_COLS . ' FROM cars c ORDER BY c.brand, c.model')->fetchAll());
            }
            if ($method === 'POST' && $id === null) {
                $c = validate_car(body());
                try {
                    $pdo->prepare('INSERT INTO cars (brand, model, plate, year, daily_rate, status, description) VALUES (:brand,:model,:plate,:year,:daily_rate,:status,:description)')->execute($c);
                } catch (PDOException $e) {
                    if (unique_violation($e)) fail('Auto o takim numerze rejestracyjnym już istnieje.', 409);
                    throw $e;
                }
                respond(['id' => (int) $pdo->lastInsertId()] + $c, 201);
            }
            if ($id !== null && $method === 'PUT') {
                $c = validate_car(body());
                try {
                    $st = $pdo->prepare('UPDATE cars SET brand=:brand, model=:model, plate=:plate, year=:year, daily_rate=:daily_rate, status=:status, description=:description WHERE id=:id');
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
                $ph = $pdo->prepare('SELECT photo FROM cars WHERE id=?');
                $ph->execute([$id]);
                $photo = $ph->fetchColumn();
                $st = $pdo->prepare('DELETE FROM cars WHERE id=?');
                $st->execute([$id]);
                if ($st->rowCount() === 0) fail('Nie znaleziono auta.', 404);
                delete_photo_file($photo ?: null);
                respond(['deleted' => $id]);
            }
            fail('Nieznany endpoint.', 404);

        // ===== favorites (każdy zalogowany widzi tylko własne) =====
        case 'favorites':
            if ($method === 'GET' && $id === null) {
                $st = $pdo->prepare('SELECT c.*, ' . CAR_RATING_COLS . ' FROM favorites f JOIN cars c ON c.id = f.car_id WHERE f.user_id = ? ORDER BY f.created_at DESC, c.brand, c.model');
                $st->execute([$user['id']]);
                respond($st->fetchAll());
            }
            if ($id !== null && $method === 'PUT') {
                $ex = $pdo->prepare('SELECT 1 FROM cars WHERE id=?');
                $ex->execute([$id]);
                if (!$ex->fetch()) fail('Nie znaleziono auta.', 404);
                $pdo->prepare('INSERT OR IGNORE INTO favorites (user_id, car_id) VALUES (?,?)')->execute([$user['id'], $id]);
                respond(['car_id' => $id, 'favorite' => true]);
            }
            if ($id !== null && $method === 'DELETE') {
                $pdo->prepare('DELETE FROM favorites WHERE user_id=? AND car_id=?')->execute([$user['id'], $id]);
                respond(['car_id' => $id, 'favorite' => false]);
            }
            fail('Nieznany endpoint.', 404);

        // ===== reviews (opinie po zakończonym wypożyczeniu) =====
        case 'reviews':
            if ($method === 'POST' && $id === null) {
                if (!$user['customer_id']) fail('Opinie mogą wystawiać tylko klienci.', 403);
                $in = body();
                $rid = filter_var($in['rental_id'] ?? null, FILTER_VALIDATE_INT);
                if ($rid === false) fail('Błędy walidacji.', 422, ['rental_id' => 'Wybierz wypożyczenie.']);
                $rev = validate_review($in);
                $st = $pdo->prepare('SELECT * FROM rentals WHERE id=?');
                $st->execute([$rid]);
                $r = $st->fetch();
                if (!$r || (int) $r['customer_id'] !== (int) $user['customer_id']) fail('Nie znaleziono wypożyczenia.', 404);
                if ($r['status'] !== 'returned') fail('Opinię można dodać dopiero po zakończeniu wypożyczenia.', 409);
                try {
                    $pdo->prepare('INSERT INTO reviews (rental_id, car_id, customer_id, rating, comment) VALUES (?,?,?,?,?)')
                        ->execute([$rid, $r['car_id'], $r['customer_id'], $rev['rating'], $rev['comment']]);
                } catch (PDOException $e) {
                    if (unique_violation($e)) fail('Do tego wypożyczenia dodano już opinię.', 409);
                    throw $e;
                }
                respond(['id' => (int) $pdo->lastInsertId()] + $rev, 201);
            }
            if ($id !== null && in_array($method, ['PUT', 'DELETE'], true)) {
                $st = $pdo->prepare('SELECT * FROM reviews WHERE id=?');
                $st->execute([$id]);
                $rv = $st->fetch();
                $own = $rv && (int) $rv['customer_id'] === (int) $user['customer_id'];
                if (!$rv || !($own || ($isAdmin && $method === 'DELETE'))) fail('Nie znaleziono opinii.', 404);
                if ($method === 'PUT') {
                    $rev = validate_review(body());
                    $pdo->prepare('UPDATE reviews SET rating=?, comment=? WHERE id=?')->execute([$rev['rating'], $rev['comment'], $id]);
                    respond(['id' => $id] + $rev);
                }
                $pdo->prepare('DELETE FROM reviews WHERE id=?')->execute([$id]);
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
                $s = $pdo->prepare('SELECT COUNT(*) FROM users WHERE customer_id=?');
                $s->execute([$id]);
                if ((int) $s->fetchColumn() > 0) fail('Nie można usunąć klienta powiązanego z kontem użytkownika. Usuń najpierw konto w panelu administratora.', 409);
                $st = $pdo->prepare('DELETE FROM customers WHERE id=?');
                $st->execute([$id]);
                if ($st->rowCount() === 0) fail('Nie znaleziono klienta.', 404);
                respond(['deleted' => $id]);
            }
            fail('Nieznany endpoint.', 404);

        // ===== users (panel admina) =====
        case 'users':
            if ($method === 'GET' && $id === null) {
                respond($pdo->query("
                    SELECT u.id, u.email, u.role, u.created_at,
                           c.first_name || ' ' || c.last_name AS name,
                           (SELECT COUNT(*) FROM rentals r WHERE r.customer_id = u.customer_id) AS rentals_count
                    FROM users u LEFT JOIN customers c ON c.id = u.customer_id
                    ORDER BY (u.role = 'admin') DESC, u.created_at DESC, u.id DESC
                ")->fetchAll());
            }
            if ($id !== null && $method === 'PUT') {
                $in = body();
                $exists = $pdo->prepare('SELECT 1 FROM users WHERE id = ?');
                $exists->execute([$id]);
                if (!$exists->fetch()) fail('Nie znaleziono użytkownika.', 404);
                if (array_key_exists('role', $in)) {
                    if (!in_array($in['role'], ['admin', 'user'], true)) fail('Nieprawidłowa rola.', 422);
                    if ($id === (int) $user['id']) fail('Nie możesz zmienić własnej roli.', 409);
                    $pdo->prepare('UPDATE users SET role = ? WHERE id = ?')->execute([$in['role'], $id]);
                }
                if (array_key_exists('password', $in)) {
                    if ($err = password_error($in['password'])) fail('Błędy walidacji.', 422, ['password' => $err]);
                    $pdo->prepare('UPDATE users SET password_hash = ? WHERE id = ?')
                        ->execute([password_hash((string) $in['password'], PASSWORD_DEFAULT), $id]);
                }
                respond(['id' => $id]);
            }
            if ($id !== null && $method === 'DELETE') {
                if ($id === (int) $user['id']) fail('Nie możesz usunąć własnego konta.', 409);
                $st = $pdo->prepare('DELETE FROM users WHERE id = ?');
                $st->execute([$id]);
                if ($st->rowCount() === 0) fail('Nie znaleziono użytkownika.', 404);
                respond(['deleted' => $id]);
            }
            fail('Nieznany endpoint.', 404);

        // ===== promos =====
        case 'promos':
            if ($method === 'GET' && $id === null) {
                respond($pdo->query('SELECT * FROM promos ' . ($isAdmin ? '' : 'WHERE active = 1 ') . 'ORDER BY active DESC, discount_percent DESC, code')->fetchAll());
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

        // ===== support (pomoc techniczna: zgłoszenia i wątek wiadomości) =====
        case 'support':
            // lista: klient widzi tylko swoje zgłoszenia, administrator wszystkie
            if ($method === 'GET' && $id === null) {
                $st = $pdo->prepare(SUPPORT_SELECT . ($isAdmin ? '' : ' WHERE t.user_id = ?')
                    . " ORDER BY CASE t.status WHEN 'open' THEN 0 WHEN 'answered' THEN 1 ELSE 2 END, t.updated_at DESC, t.id DESC");
                $st->execute($isAdmin ? [] : [$user['id']]);
                respond($st->fetchAll());
            }

            // nowe zgłoszenie
            if ($method === 'POST' && $id === null) {
                $in = body();
                $errs = [];
                $cat = (string) ($in['category'] ?? '');
                if (!array_key_exists($cat, SUPPORT_CATEGORIES)) $errs['category'] = 'Wybierz kategorię.';
                $subject = str_field($in, 'subject', 'Temat', $errs, 120);
                $msg = str_field($in, 'message', 'Opis problemu', $errs, 4000);
                $rid = null;
                if (isset($in['rental_id']) && $in['rental_id'] !== '' && $in['rental_id'] !== null) {
                    $rid = filter_var($in['rental_id'], FILTER_VALIDATE_INT);
                    if ($rid === false) {
                        $errs['rental_id'] = 'Nieprawidłowe wypożyczenie.';
                        $rid = null;
                    } else {
                        $q = $pdo->prepare('SELECT customer_id FROM rentals WHERE id = ?');
                        $q->execute([$rid]);
                        $own = $q->fetch();
                        if (!$own || (!$isAdmin && (int) $own['customer_id'] !== (int) $user['customer_id'])) {
                            $errs['rental_id'] = 'Nie znaleziono wypożyczenia.';
                            $rid = null;
                        }
                    }
                }
                if ($errs) fail('Błędy walidacji.', 422, $errs);

                $bucket = 'support:' . $user['id'];
                if (throttle_count($pdo, $bucket, 3600) >= 5) {
                    fail('Wysłano już kilka zgłoszeń w ostatniej godzinie. Dopisz się do istniejącego zgłoszenia albo spróbuj później.', 429);
                }
                throttle_hit($pdo, $bucket);

                $pdo->beginTransaction();
                try {
                    $pdo->prepare('INSERT INTO support_tickets (user_id, rental_id, category, subject) VALUES (?,?,?,?)')
                        ->execute([$user['id'], $rid, $cat, $subject]);
                    $tid = (int) $pdo->lastInsertId();
                    $pdo->prepare('INSERT INTO support_messages (ticket_id, user_id, is_staff, body) VALUES (?,?,?,?)')
                        ->execute([$tid, $user['id'], $isAdmin ? 1 : 0, $msg]);
                    $pdo->commit();
                } catch (Throwable $e) {
                    if ($pdo->inTransaction()) $pdo->rollBack();
                    throw $e;
                }
                if (!$isAdmin) {
                    $t = support_ticket($pdo, $tid, $user);
                    support_notify(support_admin_emails($pdo), 'Nowe zgłoszenie ' . support_number($tid) . ': ' . $subject,
                        support_mail_text($t, 'Klient ' . $t['customer_name'] . ' (' . $t['user_email'] . ') wysłał nowe zgłoszenie.', $msg));
                }
                respond(['id' => $tid, 'number' => support_number($tid)], 201);
            }

            // szczegóły zgłoszenia z wątkiem wiadomości
            if ($id !== null && $method === 'GET' && $action === null) {
                $t = support_ticket($pdo, $id, $user);
                $m = $pdo->prepare("SELECT m.id, m.is_staff, m.body, m.created_at,
                        CASE WHEN m.is_staff = 1 THEN 'Obsługa DriveDesk' ELSE COALESCE(c.first_name || ' ' || c.last_name, u.email, 'Klient') END AS author
                    FROM support_messages m
                    LEFT JOIN users u ON u.id = m.user_id
                    LEFT JOIN customers c ON c.id = u.customer_id
                    WHERE m.ticket_id = ? ORDER BY m.id");
                $m->execute([$id]);
                respond(['ticket' => $t, 'messages' => $m->fetchAll()]);
            }

            // odpowiedź w zgłoszeniu (klient wznawia zamknięte, administrator nie pisze do zamkniętych)
            if ($id !== null && $method === 'POST' && $action === 'messages') {
                $t = support_ticket($pdo, $id, $user);
                $errs = [];
                $msg = str_field(body(), 'message', 'Wiadomość', $errs, 4000);
                if ($errs) fail('Błędy walidacji.', 422, $errs);
                if ($t['status'] === 'closed' && $isAdmin) fail('Zgłoszenie jest zamknięte. Otwórz je ponownie, aby odpowiedzieć.', 409);

                $bucket = 'support-msg:' . $user['id'];
                if (throttle_count($pdo, $bucket, 3600) >= 20) fail('Zbyt wiele wiadomości w ostatniej godzinie. Spróbuj ponownie później.', 429);
                throttle_hit($pdo, $bucket);

                $new = $isAdmin ? 'answered' : 'open';
                $pdo->beginTransaction();
                try {
                    $pdo->prepare('INSERT INTO support_messages (ticket_id, user_id, is_staff, body) VALUES (?,?,?,?)')
                        ->execute([$id, $user['id'], $isAdmin ? 1 : 0, $msg]);
                    $pdo->prepare('UPDATE support_tickets SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')->execute([$new, $id]);
                    $pdo->commit();
                } catch (Throwable $e) {
                    if ($pdo->inTransaction()) $pdo->rollBack();
                    throw $e;
                }
                $num = support_number($id);
                if ($isAdmin) {
                    if (strcasecmp((string) $t['user_email'], (string) $user['email']) !== 0) {
                        support_notify([$t['user_email']], "Odpowiedź w zgłoszeniu $num",
                            support_mail_text($t, 'Obsługa DriveDesk odpowiedziała na Twoje zgłoszenie.', $msg));
                    }
                } else {
                    support_notify(support_admin_emails($pdo), "Nowa wiadomość w zgłoszeniu $num",
                        support_mail_text($t, 'Klient ' . $t['customer_name'] . ' dopisał wiadomość w zgłoszeniu.', $msg));
                }
                respond(['id' => $id, 'status' => $new], 201);
            }

            // zamknięcie / ponowne otwarcie (właściciel lub administrator)
            if ($id !== null && $method === 'PUT' && $action === 'status') {
                $t = support_ticket($pdo, $id, $user);
                $s = (string) (body()['status'] ?? '');
                if (!in_array($s, ['open', 'closed'], true)) fail('Błędy walidacji.', 422, ['status' => 'Nieprawidłowy status.']);
                if ($t['status'] !== $s) {
                    $pdo->prepare('UPDATE support_tickets SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')->execute([$s, $id]);
                }
                respond(['id' => $id, 'status' => $s]);
            }
            fail('Nieznany endpoint.', 404);

        // ===== rentals =====
        case 'rentals':
            if ($method === 'GET' && $id === null) {
                $where = $isAdmin ? '' : 'WHERE r.customer_id = ' . (int) $user['customer_id'];
                respond($pdo->query("
                    SELECT r.*, c.brand, c.model, c.plate,
                           cu.first_name || ' ' || cu.last_name AS customer_name,
                           (SELECT v.id FROM reviews v WHERE v.rental_id = r.id) AS review_id,
                           (SELECT v.rating FROM reviews v WHERE v.rental_id = r.id) AS review_rating,
                           (SELECT v.comment FROM reviews v WHERE v.rental_id = r.id) AS review_comment,
                           (SELECT COALESCE(SUM(p.amount), 0) FROM payments p WHERE p.rental_id = r.id) AS paid_amount
                    FROM rentals r
                    JOIN cars c ON c.id = r.car_id
                    JOIN customers cu ON cu.id = r.customer_id
                    {$where}
                    ORDER BY (r.status = 'active') DESC, r.start_date DESC, r.id DESC
                ")->fetchAll());
            }
            if ($method === 'POST' && $id === null) {
                $in = body();
                $e = [];
                $carId = filter_var($in['car_id'] ?? null, FILTER_VALIDATE_INT);
                $custId = $isAdmin ? filter_var($in['customer_id'] ?? null, FILTER_VALIDATE_INT) : (int) $user['customer_id'];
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
            if ($id !== null && $action === 'cancel' && $method === 'PUT') {
                $st = $pdo->prepare('SELECT * FROM rentals WHERE id=?');
                $st->execute([$id]);
                $r = $st->fetch();
                if (!$r || (!$isAdmin && (int) $r['customer_id'] !== (int) $user['customer_id'])) fail('Nie znaleziono wypożyczenia.', 404);
                if ($r['status'] === 'cancelled') fail('To wypożyczenie zostało już anulowane.', 409);
                if ($r['status'] !== 'active') fail('Można anulować tylko aktywne wypożyczenie.', 409);
                if ($r['start_date'] <= date('Y-m-d')) fail('Wypożyczenie już się rozpoczęło — nie można go anulować.', 409);
                $pdo->exec('BEGIN IMMEDIATE');
                $pdo->prepare("UPDATE rentals SET status='cancelled', cancelled_at=? WHERE id=? AND status='active'")->execute([date('Y-m-d H:i:s'), $id]);
                // anulowanie jest bezpłatne: jeśli rezerwacja była opłacona, odnotowujemy zwrot całej wpłaty
                $paid = round((float) $pdo->query('SELECT COALESCE(SUM(amount), 0) FROM payments WHERE rental_id = ' . (int) $id)->fetchColumn(), 2);
                if ($paid > 0) {
                    $pdo->prepare("INSERT INTO payments (rental_id, amount, method, reference, created_by) VALUES (?,?, 'refund', ?, ?)")
                        ->execute([$id, -$paid, 'REF-' . strtoupper(bin2hex(random_bytes(4))), $user['id']]);
                }
                $pdo->exec('COMMIT');
                respond(['id' => $id, 'status' => 'cancelled', 'refunded' => $paid]);
            }
            if ($id !== null && $action === 'pay' && $method === 'POST') {
                $in = body();
                $m = (string) ($in['method'] ?? '');
                $allowed = $isAdmin ? ['card', 'blik', 'transfer', 'cash'] : ['card', 'blik', 'transfer'];
                if (!in_array($m, $allowed, true)) fail('Błędy walidacji.', 422, ['method' => 'Wybierz dostępną metodę płatności.']);
                $last4 = null;
                if ($m === 'card') {
                    $digits = preg_replace('/\D/', '', (string) ($in['card_last4'] ?? ''));
                    $last4 = strlen($digits) === 4 ? $digits : null;
                }
                // Bramka testowa: dane karty nie trafiają na serwer, zapisujemy tylko metodę i ostatnie 4 cyfry.
                $pdo->exec('BEGIN IMMEDIATE');
                $st = $pdo->prepare('SELECT * FROM rentals WHERE id=?');
                $st->execute([$id]);
                $r = $st->fetch();
                if (!$r || (!$isAdmin && (int) $r['customer_id'] !== (int) $user['customer_id'])) {
                    $pdo->exec('ROLLBACK');
                    fail('Nie znaleziono wypożyczenia.', 404);
                }
                if ($r['status'] === 'cancelled') {
                    $pdo->exec('ROLLBACK');
                    fail('Ta rezerwacja została anulowana.', 409);
                }
                $paid = (float) $pdo->query('SELECT COALESCE(SUM(amount), 0) FROM payments WHERE rental_id = ' . (int) $id)->fetchColumn();
                $due = round((float) $r['total_cost'] - $paid, 2);
                if ($due <= 0) {
                    $pdo->exec('ROLLBACK');
                    fail('To wypożyczenie jest już opłacone.', 409);
                }
                $ref = 'PAY-' . strtoupper(bin2hex(random_bytes(4)));
                $pdo->prepare('INSERT INTO payments (rental_id, amount, method, reference, card_last4, created_by) VALUES (?,?,?,?,?,?)')
                    ->execute([$id, $due, $m, $ref, $last4, $user['id']]);
                $pdo->exec('COMMIT');
                respond(['id' => $id, 'amount' => $due, 'method' => $m, 'reference' => $ref]);
            }
            if ($id !== null && $action === 'receipt' && $method === 'GET') {
                $st = $pdo->prepare('SELECT r.*, c.brand, c.model, c.plate, c.year, cu.first_name, cu.last_name
                    FROM rentals r JOIN cars c ON c.id = r.car_id JOIN customers cu ON cu.id = r.customer_id WHERE r.id = ?');
                $st->execute([$id]);
                $r = $st->fetch();
                if (!$r || (!$isAdmin && (int) $r['customer_id'] !== (int) $user['customer_id'])) fail('Nie znaleziono wypożyczenia.', 404);
                $start = new DateTimeImmutable($r['start_date']);
                $planned = days_between($start, new DateTimeImmutable($r['end_date']));
                $days = $planned;
                if ($r['status'] === 'returned' && $r['return_date']) {
                    $days = max($planned, days_between($start, new DateTimeImmutable($r['return_date'])));
                }
                respond([
                    'id' => (int) $r['id'],
                    'number' => rental_number((int) $r['id']),
                    'status' => $r['status'],
                    'issued_at' => date('Y-m-d'),
                    'customer_name' => $r['first_name'] . ' ' . $r['last_name'],
                    'car' => ['brand' => $r['brand'], 'model' => $r['model'], 'plate' => $r['plate'], 'year' => (int) $r['year']],
                    'start_date' => $r['start_date'],
                    'end_date' => $r['end_date'],
                    'return_date' => $r['return_date'],
                    'cancelled_at' => $r['cancelled_at'],
                    'days' => $days,
                    'daily_rate' => (float) $r['daily_rate'],
                    'gross' => round($days * (float) $r['daily_rate'], 2),
                    'promo_code' => $r['promo_code'],
                    'promo_percent' => (int) $r['promo_percent'],
                    'discount' => (float) $r['discount'],
                    'total_cost' => (float) $r['total_cost'],
                    'payable' => $r['status'] === 'cancelled' ? 0.0 : (float) $r['total_cost'],
                    'paid_amount' => (float) $pdo->query('SELECT COALESCE(SUM(amount), 0) FROM payments WHERE rental_id = ' . (int) $r['id'])->fetchColumn(),
                ]);
            }
            if ($id !== null && $action === 'return' && $method === 'PUT') {
                $st = $pdo->prepare('SELECT * FROM rentals WHERE id=?');
                $st->execute([$id]);
                $r = $st->fetch();
                if (!$r) fail('Nie znaleziono wypożyczenia.', 404);
                if ($r['status'] === 'returned') fail('To wypożyczenie zostało już zakończone.', 409);
                if ($r['status'] === 'cancelled') fail('To wypożyczenie zostało anulowane.', 409);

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
