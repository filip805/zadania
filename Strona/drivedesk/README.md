# DriveDesk (PHP) — system zarządzania wypożyczalnią samochodów

Wersja PHP + SQLite, gotowa do uruchomienia w XAMPP.

## Uruchomienie w XAMPP

1. Skopiuj folder `drivedesk` do `C:\xampp\htdocs\`.
2. Uruchom **Apache** w XAMPP Control Panel.
3. Otwórz http://localhost/drivedesk/

Baza SQLite (`data/database.db`) tworzy się automatycznie przy pierwszym uruchomieniu i wypełnia danymi przykładowymi.

Wymagania: PHP 8.1+ z rozszerzeniem `pdo_sqlite` (w XAMPP włączone domyślnie). Jeśli widzisz błąd bazy danych,
w `C:\xampp\php\php.ini` odkomentuj `extension=pdo_sqlite` i zrestartuj Apache.

## Logowanie i role

Po pierwszym uruchomieniu jest jedno konto administratora:

- e-mail: `admin@drivedesk.pl`
- hasło: `Admin123!` (po zalogowaniu zmień je przyciskiem „Zmień hasło”)

Nowe osoby zakładają konto przez zakładkę **Rejestracja** i dostają rolę **Klient**.

| Rola | Uprawnienia |
|---|---|
| Klient | przegląda auta i promocje, wynajmuje auta dla siebie, widzi własne wypożyczenia |
| Administrator | pełne zarządzanie: dashboard, auta, klienci, wypożyczenia i zwroty, promocje, panel kont |

Panel admina pozwala nadawać i odbierać rolę administratora, resetować hasła i usuwać konta.

## Struktura

- `index.html`, `assets/` — interfejs użytkownika (`drivedesk.css`, `drivedesk.js`, `logo.svg`)
- `api/index.php` — REST API, `api/db.php` — połączenie i schemat bazy
- `data/` — plik bazy danych (zablokowany przez `.htaccess`)

## Endpointy API (`/api/index.php/...`)

| Metoda | Endpoint | Opis |
|---|---|---|
| GET | `/dashboard` | statystyki |
| POST | `/auth/register`, `/auth/login`, `/auth/logout` | rejestracja, logowanie, wylogowanie |
| GET | `/auth/me` | dane zalogowanego użytkownika |
| PUT | `/auth/password` | zmiana własnego hasła |
| GET/PUT/DELETE | `/users`, `/users/{id}` | panel admina: konta, role, reset hasła |
| GET/POST/PUT/DELETE | `/promos` | kody promocyjne |
| GET/POST | `/cars` | lista / dodanie auta |
| PUT/DELETE | `/cars/{id}` | edycja / usunięcie auta |
| GET | `/cars/availability?from=&to=` | auta dostępne w terminie |
| GET/POST | `/customers` | lista / dodanie klienta |
| PUT/DELETE | `/customers/{id}` | edycja / usunięcie klienta |
| GET/POST | `/rentals` | lista / utworzenie wypożyczenia |
| PUT | `/rentals/{id}/return` | zwrot auta |

Koszt = liczba dni × stawka dobowa; spóźniony zwrot dolicza dodatkowe dni.
