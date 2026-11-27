# Diagram sekwencji — Wyświetlenie floty

```mermaid
sequenceDiagram
 actor Pracownik
 participant UI as Interfejs
 participant API as Express API
 participant DB as SQLite
 Pracownik->>UI: Pracownik otwiera listę samochodów
 UI->>API: GET /api/cars
 API->>DB: System pobiera auta z SQLite
 DB-->>API: Wynik operacji
 API-->>UI: Odpowiedź JSON
 UI-->>Pracownik: Wyświetl listę pojazdów
```
