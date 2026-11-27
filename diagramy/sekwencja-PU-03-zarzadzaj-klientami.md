# Diagram sekwencji — Zarządzanie klientami

```mermaid
sequenceDiagram
 actor Pracownik
 participant UI as Interfejs
 participant API as Express API
 participant DB as SQLite
 Pracownik->>UI: Pracownik podaje dane klienta
 UI->>API: POST /api/customers
 API->>DB: Walidacja i zapis klienta
 DB-->>API: Wynik operacji
 API-->>UI: Odpowiedź JSON
 UI-->>Pracownik: Potwierdź dodanie klienta
```
