# Plan testów

| ID | Przypadek | Oczekiwany rezultat |
|---|---|---|
| T01 | GET /api/cars | Lista samochodów i kod 200 |
| T02 | POST /api/cars z poprawnymi danymi | Dodanie auta i kod 201 |
| T03 | POST /api/cars bez marki | Kod 400 i komunikat walidacji |
| T04 | POST /api/customers z powtórzonym e-mailem | Błąd unikalności |
| T05 | Utworzenie wypożyczenia z datą końca przed początkiem | Kod 400 |
| T06 | Dwa aktywne wypożyczenia tego samego auta w tym samym terminie | Drugie żądanie: kod 409 |
| T07 | Zwrot aktywnego auta | Status umowy „Zakończone” |
| T08 | Usunięcie auta z aktywną umową | Kod 409 |

Testy manualne wykonuje się po uruchomieniu serwera, korzystając z interfejsu lub klienta HTTP (np. curl).
