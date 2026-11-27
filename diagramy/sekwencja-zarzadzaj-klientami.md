# Diagram sekwencji — zarządzanie klientami

```mermaid
sequenceDiagram
 actor Pracownik
 participant UI as Interfejs
 participant API as Express
 participant DB as SQLite
 Pracownik->>UI: Wprowadza dane klienta
 UI->>API: POST /api/customers
 API->>DB: INSERT customer
 DB-->>API: ID klienta lub błąd UNIQUE
 API-->>UI: 201 albo 400
 UI-->>Pracownik: Potwierdzenie lub komunikat
```