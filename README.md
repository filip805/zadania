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

## Aktualizacje (lista zmian)

Zakładka **Aktualizacje** jest dostępna dla każdego (także gościa) i pokazuje, co zmieniło się na stronie. Wpisy są w tablicy `CHANGELOG` na początku sekcji „aktualizacje” w `assets/drivedesk.js`. Nowy wpis dodaj na górze, np. `{ date: '2026-12-10', title: 'Tytuł', items: [['new', 'Opis'], ['imp', 'Opis'], ['fix', 'Opis']] }` (`new` = nowość, `imp` = ulepszenie, `fix` = poprawka).

## Eksport CSV i kalendarz floty (administrator)

- **Eksport CSV** — przyciski w zakładkach *Wypożyczenia* i *Klienci* pobierają plik CSV (średnik, UTF-8 z BOM, otwiera się w Excelu). Działa po stronie przeglądarki, bez zmian w API.
- **Kalendarz floty** — zakładka pokazuje auta w wierszach i 21 dni w kolumnach: aktywne, spóźnione i zakończone wypożyczenia oraz auta w serwisie. Przyciski „Tydzień” przesuwają widok. Korzysta z istniejących endpointów `/cars` i `/rentals`.

## Wykresy na dashboardzie

Dashboard administratora pokazuje pod kafelkami **obłożenie floty z ostatnich 30 dni** (dla każdego auta i średnio) oraz **przychód miesięczny z 6 miesięcy** (zakończone w miesiącu zwrotu, aktywne w miesiącu rozpoczęcia). Wykresy są rysowane w SVG z danych `/cars` i `/rentals`, bez zewnętrznych bibliotek i bez zmian w API.

## Płatności online (bramka testowa) i tryb ciemny

- **Płatność** — w zakładce *Moje wypożyczenia* przy nieopłaconym wypożyczeniu jest przycisk **Zapłać online** (karta, BLIK, szybki przelew). To **bramka testowa**: nie pobiera prawdziwych pieniędzy, dane karty nie trafiają na serwer (zapisywane są tylko metoda, kwota, numer potwierdzenia `PAY-XXXXXXXX` i ostatnie 4 cyfry karty). Karta testowa `4242 4242 4242 4242` przechodzi, a `4000 0000 0000 0002` symuluje odrzucenie. Administrator może też zarejestrować wpłatę gotówką.
- Statusy w tabeli: **Opłacone**, **Do zapłaty**, **Dopłata** (np. po spóźnionym zwrocie). Potwierdzenie pokazuje wpłaconą kwotę i saldo. Anulowanie opłaconej rezerwacji odnotowuje zwrot całej wpłaty.
- Dane są w nowej tabeli `payments` (tworzy się automatycznie, dodatnie kwoty to wpłaty, ujemne to zwroty). Endpoint: `POST /rentals/{id}/pay` (`method`: `card`/`blik`/`transfer`, admin także `cash`).
- **Prawdziwe płatności** wymagają konta u operatora (np. Stripe lub Przelewy24) i kluczy API. Wtedy miejsce na integrację to endpoint `pay` w `api/index.php`: zamiast od razu zapisywać wpłatę, tworzy sesję płatności u operatora i zapisuje płatność dopiero po potwierdzeniu (webhook).
- **Tryb ciemny** — przycisk 🌙/☀️ w menu. Wybór zapamiętuje się w przeglądarce, a domyślnie używany jest motyw systemu. Wydruk potwierdzenia zawsze jest jasny.

## Reset hasła przez e-mail i limity logowania

- **Jak działa** — w oknie logowania jest link **„Nie pamiętasz hasła?”**. Po podaniu e-maila użytkownik dostaje wiadomość z jednorazowym linkiem (ważnym 60 minut) i ustawia nowe hasło. Aktywny jest zawsze tylko najnowszy link. W bazie zapisywany jest wyłącznie skrót tokenu, a odpowiedź serwera jest zawsze taka sama, niezależnie od tego, czy konto istnieje.
- **Wysyłka maili** — ustawienia są w `api/mail_config.php`:
  - `mode: 'log'` (domyślnie) — nic nie jest wysyłane, a treść maila (z linkiem) zapisuje się w `data/mail.log`. Najprostsze do testów w XAMPP: kliknij „Wyślij link”, otwórz plik i skopiuj link.
  - `mode: 'mail'` — funkcja PHP `mail()` (wymaga skonfigurowanego sendmaila).
  - `mode: 'smtp'` — własny serwer SMTP (host, port, `smtp_secure`: `tls`/`ssl`, login i hasło). Dla Gmaila użyj hasła aplikacji.
- **Na serwerze produkcyjnym ustaw `base_url`** (np. `https://twojadomena.pl/drivedesk`). Bez niego linki są generowane tylko dla localhost i sieci lokalnej — to zabezpieczenie przed podmianą nagłówka `Host`.
- **Limity** — logowanie: 5 błędnych prób na parę IP + e-mail i 20 na IP w 15 minut. Reset hasła: 3 prośby na e-mail i 10 na IP w godzinę. Liczniki są w tabeli `throttle` (czyszczona automatycznie), więc nie da się ich obejść usuwaniem ciasteczek.
- Nowe endpointy: `POST /auth/forgot` (`email`), `POST /auth/reset` (`token`, `password`, `password2`). Nowe tabele `password_resets` i `throttle` tworzą się automatycznie.

## Instalacja jako aplikacja (PWA)

- W menu na górze pojawia się przycisk **„⬇ Zainstaluj aplikację”** (Chrome, Edge, Android, komputer). Na iPhonie/iPadzie: Safari → Udostępnij → **„Do ekranu początkowego”**. Po instalacji DriveDesk ma własną ikonę i otwiera się w osobnym oknie.
- Pliki: `manifest.webmanifest` (nazwa, kolory, ikony), `sw.js` (service worker), `assets/icon-*.png` i `assets/apple-touch-icon.png` (ikony).
- Bez internetu otworzy się sam interfejs, ale dane (auta, rezerwacje) wymagają połączenia — API nigdy nie jest zapisywane w pamięci podręcznej. Pliki interfejsu ładują się najpierw z sieci, więc po aktualizacji od razu widać nową wersję.
- **Ważne:** przeglądarki pozwalają zainstalować aplikację tylko przez **HTTPS** albo na `localhost`. Pod adresem `http://192.168...` w sieci lokalnej instalacja nie będzie dostępna — na prawdziwym serwerze włącz HTTPS.

## Pomoc techniczna (zgłoszenia)

- **Klient** — zakładka **Pomoc techniczna** pokazuje dane kontaktowe (telefon przy awarii lub wypadku, e-mail) oraz listę własnych zgłoszeń. Przycisk **+ Nowe zgłoszenie** otwiera formularz: kategoria (awaria lub wypadek, problem z autem, rezerwacja, płatność, konto, błąd strony, inne), opcjonalne wypożyczenie, temat i opis. Przy kategorii *Awaria lub wypadek* formularz przypomina, żeby zadzwonić pod numer alarmowy. W zakładce *Moje wypożyczenia* jest też skrót **Zgłoś problem**, który od razu podpina zgłoszenie do danego wynajmu.
- **Wątek** — po otwarciu zgłoszenia widać rozmowę klienta z obsługą. Klient może dopisywać wiadomości, zamknąć zgłoszenie i wznowić je (zamknięte wznawia się też samą odpowiedzią).
- **Administrator** — widzi zgłoszenia wszystkich klientów (najpierw otwarte, pilne awarie oznaczone), filtruje po statusie, odpowiada, zamyka i otwiera ponownie. Do zamkniętego zgłoszenia administrator nie pisze, dopóki go nie otworzy.
- **Statusy** — *Otwarte* (czeka na obsługę), *Odpowiedziano* (ostatnia wiadomość od obsługi), *Zamknięte*. Przechodzą automatycznie po odpowiedzi.
- **Powiadomienia e-mail** — administratorzy dostają maila o nowym zgłoszeniu i o odpowiedzi klienta, a klient o odpowiedzi obsługi. Korzysta to z tej samej konfiguracji co reset hasła (`api/mail_config.php`); w trybie `log` treść maili trafia do `data/mail.log`. Błąd wysyłki nie przerywa zapisu zgłoszenia.
- **Gość** — widzi tylko dane kontaktowe i zaproszenie do zalogowania.
- **Zabezpieczenia** — klient widzi wyłącznie własne zgłoszenia (cudze zwracają 404), do zgłoszenia można podpiąć tylko własne wypożyczenie, treść jest zawsze wyświetlana jako tekst, a limity to 5 nowych zgłoszeń i 20 wiadomości na godzinę na konto.
- **Dane kontaktowe zmienisz** w stałej `SUPPORT_CONTACT` w `assets/drivedesk.js` (sekcja „pomoc techniczna”). Domyślnie jest tam numer zastępczy `+48 000 000 000` i adres `pomoc@drivedesk.pl` — przed wdrożeniem wpisz prawdziwe.
- Nowe tabele `support_tickets` i `support_messages` tworzą się automatycznie przy pierwszym uruchomieniu, istniejące dane zostają bez zmian.
- Endpointy: `GET/POST /support`, `GET /support/{id}`, `POST /support/{id}/messages` (`message`), `PUT /support/{id}/status` (`status`: `open` lub `closed`).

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
| POST | `/rentals/{id}/pay` | płatność za wypożyczenie (właściciel lub admin) |
| PUT | `/rentals/{id}/cancel` | anulowanie niezaczętej rezerwacji (właściciel lub admin) |
| GET | `/rentals/{id}/receipt` | dane potwierdzenia (właściciel lub admin) |
| GET | `/cars/{id}/reviews` | opinie i średnia auta (publiczne) |
| POST | `/reviews` | nowa opinia po zakończonym wypożyczeniu |
| PUT/DELETE | `/reviews/{id}` | edycja / usunięcie własnej opinii (admin może usuwać każdą) |
| GET/PUT | `/auth/profile` | dane profilu: e-mail, telefon, prawo jazdy |
| GET/POST | `/support` | lista zgłoszeń (własne / wszystkie dla admina) / nowe zgłoszenie |
| GET | `/support/{id}` | zgłoszenie z wątkiem wiadomości (właściciel lub admin) |
| POST | `/support/{id}/messages` | odpowiedź w zgłoszeniu |
| PUT | `/support/{id}/status` | zamknięcie / ponowne otwarcie zgłoszenia |

Koszt = liczba dni × stawka dobowa; spóźniony zwrot dolicza dodatkowe dni.
