# Diagram sekwencji — Zarządzanie samochodami

```mermaid
sequenceDiagram
 actor Pracownik
 participant UI as Interfejs
 participant API as Express API
 participant DB as SQLite
 Pracownik->>UI: Pracownik podaje dane auta
 UI->>API: POST /api/cars
 API->>DB: Walidacja i zapis samochodu
 DB-->>API: Wynik operacji
 API-->>UI: Odpowiedź JSON
 UI-->>Pracownik: Potwierdź dodanie auta
```
