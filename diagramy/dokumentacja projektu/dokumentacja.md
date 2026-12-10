# Dokumentacja projektu DriveDesk

## Cel projektu
DriveDesk to aplikacja internetowa do zarządzania wypożyczalnią samochodów. Klienci mogą przeglądać flotę, wyszukiwać wolne auta w wybranym terminie, rezerwować je i płacić online, a administrator zarządza autami, klientami, wypożyczeniami, promocjami i zgłoszeniami.

## Technologie
- Frontend: HTML, CSS, JavaScript (`index.html`, `assets/drivedesk.js`, `assets/drivedesk.css`)
- Backend: PHP 8.1+ (REST API w `api/index.php`)
- Baza danych: SQLite (`data/database.db`, tworzona automatycznie)
- Środowisko: XAMPP (Apache), aplikacja instalowalna jako PWA

## Aktorzy
| Aktor | Uprawnienia |
|---|---|
| Gość | przeglądanie aut, cen i promocji, wyszukiwanie, rejestracja, logowanie |
| Klient | wynajem aut, płatność online, anulowanie rezerwacji, potwierdzenia, opinie, ulubione, profil, zgłoszenia pomocy |
| Administrator | dashboard ze statystykami, zarządzanie flotą, klientami, kontami, wypożyczeniami i zwrotami, promocjami, zgłoszeniami, eksport CSV |

## Najważniejsze funkcje
1. Lista aut ze zdjęciami, ceną i średnią ocen.
2. Wyszukiwanie wolnych aut w terminie z filtrami (marka, cena, rok, sortowanie).
3. Rezerwacja z kodem promocyjnym i automatycznym wyliczeniem kosztu (dni × stawka − rabat).
4. Płatność online (bramka testowa: karta, BLIK, przelew).
5. Anulowanie niezaczętej rezerwacji i potwierdzenie do druku / PDF.
6. Opinie 1–5 gwiazdek po zakończonym wypożyczeniu.
7. Reset hasła e-mailem i limity prób logowania.
8. Pomoc techniczna — zgłoszenia z wątkiem wiadomości.
9. Dashboard administratora: obłożenie floty (30 dni) i przychód (6 miesięcy).
10. Tryb ciemny i instalacja jako aplikacja (PWA).

## Diagramy
| Folder / plik | Zawartość |
|---|---|
| `dd_use_case.png` | diagram przypadków użycia |
| `diagram aktywnosci/` | lista aut, wyszukiwanie auta, statystyki, pełny proces wypożyczenia |
| `diagram sekwencji/` | lista aut, wyszukiwanie, statystyki, wynajem, płatność, reset hasła, zgłoszenie |
| `diagram erd/` | struktura bazy danych SQLite |
| `diagram klas/` | model klas systemu |

## Uruchomienie
1. Skopiuj folder projektu do `C:\xampp\htdocs\`.
2. Uruchom Apache w XAMPP.
3. Otwórz `http://localhost/<nazwa-folderu>/`.
4. Konto administratora: `admin@drivedesk.pl` / `Admin123!` (zmień po pierwszym logowaniu).

## Status projektu
Projekt ukończony w wersji podstawowej i rozwijany o kolejne funkcje (lista zmian w zakładce „Aktualizacje”).
