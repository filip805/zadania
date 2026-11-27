# Diagram aktywności — zarządzanie klientami

```mermaid
flowchart TD
 A([Start]) --> B[Wpisz dane klienta]
 B --> C[POST /api/customers]
 C --> D{Dane poprawne i unikalne?}
 D -- Tak --> E[Zapisz klienta w SQLite]
 E --> F[Potwierdź dodanie]
 D -- Nie --> G[Wyświetl błąd walidacji]
 F --> H([Koniec])
 G --> H
```