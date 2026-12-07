<?php
// Konfiguracja wysyłki e-maili (reset hasła). Zmień 'mode' i uzupełnij dane poniżej.
//
//  'log'  — (domyślnie) NIC nie wysyła; treść maila ląduje w pliku data/mail.log.
//           Idealne na XAMPP/test: otwórz plik, skopiuj link resetujący.
//  'mail' — funkcja PHP mail() (działa na większości hostingów; w XAMPP wymaga sendmail).
//  'smtp' — własny serwer SMTP (np. Gmail, home.pl, OVH, Brevo, Mailgun).
//
// Przykład Gmail: smtp.gmail.com, port 587, 'tls', login = pełny adres, hasło = „hasło aplikacji”.
return [
    'mode'        => 'log',
    'from_email'  => 'no-reply@drivedesk.pl',
    'from_name'   => 'DriveDesk',

    // Publiczny adres aplikacji, np. 'https://twojadomena.pl/drivedesk'. Bez końcowego ukośnika.
    // Zostaw pusty tylko na localhost / w sieci lokalnej (adres zostanie wykryty sam).
    'base_url'    => '',

    // Ważność linku resetującego (minuty).
    'reset_ttl_min' => 60,

    // Tylko dla mode = 'smtp':
    'smtp_host'   => '',
    'smtp_port'   => 587,
    'smtp_secure' => 'tls',   // 'tls' (STARTTLS, port 587) | 'ssl' (port 465) | '' (bez szyfrowania)
    'smtp_user'   => '',
    'smtp_pass'   => '',
];
