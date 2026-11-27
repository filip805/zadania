# Diagram sekwencji — zarządzanie samochodami

```mermaid
sequenceDiagram
 actor Pracownik
 participant UI as Interfejs
 participant API as Express
 participant DB as SQLite
 Pracownik->>UI: Dodaj / usuń samochód
 UI->>API: POST albo DELETE /api/cars
 API->>DB: INSERT albo DELETE
 DB-->>API: Wynik i ograniczenia UNIQUE/FK
 API-->>UI: Odpowiedź JSON
 UI-->>Pracownik: Potwierdzenie lub błąd
```