# Diagram aktywności — Zarządzanie klientami

```mermaid
flowchart TD
 A([Start]) --> B[Pracownik podaje dane klienta]
 B --> C[POST /api/customers]
 C --> D{Operacja poprawna?}
 D -- Tak --> E[Walidacja i zapis klienta]
 E --> F[Potwierdź dodanie klienta]
 F --> G([Koniec])
 D -- Nie --> H[Wyświetl komunikat błędu]
 H --> G
```
