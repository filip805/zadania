# Diagram sekwencji — sprawdzenie dostępności

```mermaid
sequenceDiagram
 participant UI as Interfejs
 participant API as Express
 participant DB as SQLite
 UI->>API: POST /api/rentals (auto, daty)
 API->>DB: SELECT aktywnych umów dla auta
 DB-->>API: Wynik kolizji
 alt Brak kolizji
 API-->>UI: Dostępny / kontynuuj
 else Kolizja
 API-->>UI: 409 Conflict
 end
```