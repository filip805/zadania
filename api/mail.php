<?php
declare(strict_types=1);

function mail_config(): array
{
    static $cfg = null;
    if ($cfg === null) {
        $cfg = [];
        $file = __DIR__ . '/mail_config.php';
        if (is_file($file)) {
            $loaded = require $file;
            if (is_array($loaded)) $cfg = $loaded;
        }
    }
    return $cfg;
}

function mail_header_encode(string $s): string
{
    return preg_match('/^[\x20-\x7e]*$/', $s) ? $s : '=?UTF-8?B?' . base64_encode($s) . '?=';
}

/** Wysyła wiadomość tekstową. Zwraca true/false — nigdy nie rzuca wyjątku na zewnątrz. */
function send_mail(string $to, string $subject, string $text): bool
{
    $c = mail_config();
    $mode = $c['mode'] ?? 'log';
    $to = str_replace(["\r", "\n"], '', $to);
    $fromEmail = str_replace(["\r", "\n"], '', (string) ($c['from_email'] ?? 'no-reply@localhost'));
    $fromName = str_replace(["\r", "\n"], '', (string) ($c['from_name'] ?? 'DriveDesk'));
    $text = str_replace(["\r\n", "\r"], "\n", $text);

    try {
        if ($mode === 'log') {
            $line = str_repeat('=', 70) . "\n" . date('Y-m-d H:i:s') . "\nDo: $to\nTemat: $subject\n\n$text\n\n";
            return file_put_contents(__DIR__ . '/../data/mail.log', $line, FILE_APPEND | LOCK_EX) !== false;
        }

        $headers = [
            'From: ' . mail_header_encode($fromName) . " <$fromEmail>",
            'MIME-Version: 1.0',
            'Content-Type: text/plain; charset=UTF-8',
            'Content-Transfer-Encoding: base64',
        ];
        $body = chunk_split(base64_encode($text));

        if ($mode === 'mail') {
            return @mail($to, mail_header_encode($subject), $body, implode("\r\n", $headers));
        }

        if ($mode === 'smtp') {
            $msg = implode("\r\n", array_merge($headers, [
                "To: <$to>",
                'Subject: ' . mail_header_encode($subject),
                'Date: ' . date('r'),
                'Message-ID: <' . bin2hex(random_bytes(12)) . '@drivedesk>',
            ])) . "\r\n\r\n" . $body;
            smtp_deliver($c, $fromEmail, $to, $msg);
            return true;
        }
    } catch (Throwable $e) {
        error_log('DriveDesk mail: ' . $e->getMessage());
    }
    return false;
}

function smtp_deliver(array $c, string $from, string $to, string $message): void
{
    $secure = (string) ($c['smtp_secure'] ?? 'tls');
    $host = (string) ($c['smtp_host'] ?? '');
    $port = (int) ($c['smtp_port'] ?? 587);
    if ($host === '') throw new RuntimeException('Brak smtp_host w mail_config.php');

    $fp = @stream_socket_client(($secure === 'ssl' ? 'ssl://' : 'tcp://') . "$host:$port", $errno, $errstr, 10);
    if (!$fp) throw new RuntimeException("SMTP połączenie nieudane: $errstr");
    stream_set_timeout($fp, 10);

    $read = function () use ($fp): string {
        $out = '';
        while (($line = fgets($fp, 1024)) !== false) {
            $out .= $line;
            if (strlen($line) < 4 || $line[3] === ' ') break;
        }
        return $out;
    };
    $cmd = function (string $line, array $ok) use ($fp, $read): string {
        if ($line !== '') fwrite($fp, $line . "\r\n");
        $r = $read();
        if (!in_array((int) substr($r, 0, 3), $ok, true)) throw new RuntimeException('SMTP: ' . trim($r));
        return $r;
    };

    try {
        $cmd('', [220]);
        $cmd('EHLO drivedesk', [250]);
        if ($secure === 'tls') {
            $cmd('STARTTLS', [220]);
            if (!stream_socket_enable_crypto($fp, true, STREAM_CRYPTO_METHOD_TLS_CLIENT)) {
                throw new RuntimeException('SMTP: nie udało się uruchomić TLS');
            }
            $cmd('EHLO drivedesk', [250]);
        }
        if (($c['smtp_user'] ?? '') !== '') {
            $cmd('AUTH LOGIN', [334]);
            $cmd(base64_encode((string) $c['smtp_user']), [334]);
            $cmd(base64_encode((string) ($c['smtp_pass'] ?? '')), [235]);
        }
        $cmd("MAIL FROM:<$from>", [250]);
        $cmd("RCPT TO:<$to>", [250, 251]);
        $cmd('DATA', [354]);
        $data = preg_replace('/^\./m', '..', str_replace(["\r\n", "\r"], "\n", $message));
        fwrite($fp, str_replace("\n", "\r\n", $data) . "\r\n.\r\n");
        $r = $read();
        if ((int) substr($r, 0, 3) !== 250) throw new RuntimeException('SMTP: ' . trim($r));
        @fwrite($fp, "QUIT\r\n");
    } finally {
        fclose($fp);
    }
}
