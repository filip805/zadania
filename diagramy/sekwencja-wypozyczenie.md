```mermaid
sequenceDiagram
  actor Pracownik
  participant UI as Interfejs
  participant API as Express API
  participant DB as SQLite
  Pracownik->>UI: Wprowadza dane wypożyczenia
  UI->>API: POST /api/rentals
  API->>API: Walidacja dat
  API->>DB: Sprawdź kolizje terminów
  DB-->>API: Wynik dostępności
  alt Auto dostępne
    API->>DB: Zapisz umowę i koszt
    DB-->>API: ID umowy
    API-->>UI: 201 Created
  else Auto zajęte
    API-->>UI: 409 Conflict
  end
  UI-->>Pracownik: Pokaż wynik
```
