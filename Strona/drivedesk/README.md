# DriveDesk (PHP) — system zarządzania wypożyczalnią samochodów

Wersja PHP + SQLite, gotowa do uruchomienia w XAMPP.

## Uruchomienie w XAMPP

1. Skopiuj folder `drivedesk` do `C:\xampp\htdocs\`.
2. Uruchom **Apache** w XAMPP Control Panel.
3. Otwórz http://localhost/drivedesk/

Baza SQLite (`data/database.db`) tworzy się automatycznie przy pierwszym uruchomieniu i wypełnia danymi przykładowymi.

Wymagania: PHP 8.1+ z rozszerzeniem `pdo_sqlite` (w XAMPP włączone domyślnie). Jeśli widzisz błąd bazy danych,
w `C:\xampp\php\php.ini` odkomentuj `extension=pdo_sqlite` i zrestartuj Apache.

## Wygląd i działanie

Strona główna ma wyszukiwarkę terminów (odbiór, zwrot, kod promocyjny) i karty aut z ceną za cały okres. Flotę i promocje może przeglądać każdy, a wynajem wymaga konta.

## Zdjęcia, filtry, ulubione, szczegóły auta

- **Zdjęcia aut** — w panelu admina (Flota → „+ Dodaj auto” / „Edytuj”) jest pole *Zdjęcie* (JPG, PNG lub WebP, do 5 MB) oraz pole *Opis*. Pliki trafiają do `uploads/cars/` (serwer sprawdza typ i rozmiar, nadaje losową nazwę, a `uploads/.htaccess` blokuje wykonywanie skryptów). Bez zdjęcia pokazuje się rysunek zastępczy.
- **Filtry na stronie głównej** — marka, cena za dobę od–do, rok produkcji od oraz sortowanie po cenie (rosnąco/malejąco). Działają razem z wyszukiwarką terminów.
- **Ulubione** — serduszko na karcie auta; po zalogowaniu zakładka **Ulubione** z listą. Gość po kliknięciu serduszka dostaje prośbę o zalogowanie.
- **Strona szczegółów auta** — kliknij zdjęcie lub nazwę auta: duże zdjęcie, opis, kalendarz zajętości (publiczny, bez danych osobowych), wybór terminu z sumą kosztu i przycisk **Wynajmij** (blokowany, gdy termin jest zajęty lub auto w serwisie).

Po aktualizacji istniejącej bazy kolumny `photo`, `description` i tabela `favorites` dodają się automatycznie przy pierwszym wejściu. Katalog `uploads/cars/` musi być zapisywalny (w XAMPP na Windows zwykle jest).

## Anulowanie, potwierdzenia, opinie, profil

- **Anulowanie rezerwacji** — w zakładce *Moje wypożyczenia* klient widzi przycisk **Anuluj rezerwację** przy wypożyczeniach, które jeszcze się nie zaczęły (data odbioru później niż dziś). Anulowanie jest bezpłatne, status zmienia się na *Anulowane*, a termin wraca do puli. Administrator może anulować dowolną niezaczętą rezerwację.
- **Potwierdzenie (wydruk / PDF)** — przycisk **Potwierdzenie** przy każdym wypożyczeniu otwiera dokument z numerem (`WYP-000123`), danymi auta, terminami, kosztem i rabatem. **Drukuj / zapisz jako PDF** otwiera okno drukowania przeglądarki — wybierz drukarkę albo „Zapisz jako PDF”. Menu, stopka i przyciski są przy wydruku ukryte.
- **Opinie i oceny** — po zakończonym wypożyczeniu klient może dać 1–5 gwiazdek i komentarz (jedna opinia na wypożyczenie, można ją edytować i usunąć). Średnia ocen i liczba opinii są na karcie auta, a pełna lista na stronie szczegółów. Administrator może usuwać opinie na stronie auta.
- **Edycja profilu** — menu konta → **Mój profil**: telefon, numer prawa jazdy i e-mail. E-mail jest też loginem, więc jego zmiana wymaga podania aktualnego hasła.

Po aktualizacji istniejącej bazy tabela `rentals` zostanie jednorazowo przebudowana (dodanie statusu `cancelled`), z zachowaniem wszystkich danych. Na wszelki wypadek zrób kopię `data/database.db` przed pierwszym uruchomieniem nowej wersji.

## Logowanie i role

Po pierwszym uruchomieniu jest jedno konto administratora:

- e-mail: `admin@drivedesk.pl`
- hasło: `Admin123!` (po zalogowaniu zmień je przyciskiem „Zmień hasło”)

Nowe osoby zakładają konto przez zakładkę **Rejestracja** i dostają rolę **Klient**.

| Rola | Uprawnienia |
|---|---|
| Gość | przegląda auta, ceny i promocje |
| Klient | jak gość, a dodatkowo wynajmuje auta dla siebie i widzi własne wypożyczenia |
| Administrator | pełne zarządzanie: dashboard, auta, klienci, wypożyczenia i zwroty, promocje, panel kont |

Panel admina pozwala nadawać i odbierać rolę administratora, resetować hasła i usuwać konta.

## Struktura

- `index.html`, `assets/` — interfejs użytkownika (`drivedesk.css`, `drivedesk.js`, `logo.svg`)
- `api/index.php` — REST API, `api/db.php` — połączenie i schemat bazy
- `data/` — plik bazy danych (zablokowany przez `.htaccess`)
- `uploads/cars/` — wgrane zdjęcia aut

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
| GET/PUT/DELETE | `/cars/{id}` | szczegóły / edycja / usunięcie auta |
| POST/DELETE | `/cars/{id}/photo` | wgranie (multipart, pole `photo`) / usunięcie zdjęcia (admin) |
| GET | `/cars/{id}/bookings` | zajęte terminy auta (publiczne) |
| GET | `/favorites` | ulubione auta zalogowanego użytkownika |
| PUT/DELETE | `/favorites/{carId}` | dodanie / usunięcie z ulubionych |
| GET | `/cars/availability?from=&to=` | auta dostępne w terminie |
| GET/POST | `/customers` | lista / dodanie klienta |
| PUT/DELETE | `/customers/{id}` | edycja / usunięcie klienta |
| GET/POST | `/rentals` | lista / utworzenie wypożyczenia |
| PUT | `/rentals/{id}/return` | zwrot auta (admin) |
| PUT | `/rentals/{id}/cancel` | anulowanie niezaczętej rezerwacji (właściciel lub admin) |
| GET | `/rentals/{id}/receipt` | dane potwierdzenia (właściciel lub admin) |
| GET | `/cars/{id}/reviews` | opinie i średnia auta (publiczne) |
| POST | `/reviews` | nowa opinia po zakończonym wypożyczeniu |
| PUT/DELETE | `/reviews/{id}` | edycja / usunięcie własnej opinii (admin może usuwać każdą) |
| GET/PUT | `/auth/profile` | dane profilu: e-mail, telefon, prawo jazdy |

Koszt = liczba dni × stawka dobowa; spóźniony zwrot dolicza dodatkowe dni.
