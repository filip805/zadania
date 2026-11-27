# DriveDesk — system zarządzania wypożyczalnią samochodów

Aplikacja webowa do obsługi floty, klientów i wypożyczeń. Projekt edukacyjny wykonany w Node.js, Express i SQLite.

## Uruchomienie
Wymagany Node.js 18+.
```bash
npm install
npm start
```
Otwórz http://localhost:3000. Baza SQLite tworzy się automatycznie w pliku `database.db`.

## Funkcje
- dashboard z podsumowaniem floty i aktywnych wypożyczeń;
- dodawanie, edycja i usuwanie samochodów;
- rejestracja i obsługa klientów;
- tworzenie i kończenie wypożyczeń;
- sprawdzanie dostępności pojazdu w zadanym terminie;
- automatyczne wyliczanie kosztu na podstawie liczby dni i stawki dobowej;
- walidacja danych po stronie API.

## Technologie
Node.js 18+, Express, SQLite, HTML, CSS, JavaScript.

## Struktura
- `server.js` — serwer i REST API;
- `public/` — interfejs użytkownika;
- `docs/` — dokumentacja, wymagania i przypadki użycia;
- `diagramy/` — diagramy UML w Mermaid.

## Endpointy API
| Metoda | Endpoint | Opis |
|---|---|---|
| GET | /api/dashboard | statystyki |
| GET/POST | /api/cars | lista / dodanie auta |
| PUT/DELETE | /api/cars/:id | edycja / usunięcie auta |
| GET/POST | /api/customers | lista / dodanie klienta |
| PUT/DELETE | /api/customers/:id | edycja / usunięcie klienta |
| GET/POST | /api/rentals | lista / utworzenie wypożyczenia |
| PUT | /api/rentals/:id/return | zwrot auta |

Dane przykładowe są dodawane przy pierwszym uruchomieniu pustej bazy. Nie dodawaj do repozytorium `node_modules/` ani `database.db`.
