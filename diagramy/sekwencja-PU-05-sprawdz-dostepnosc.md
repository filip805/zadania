# Diagram sekwencji — Sprawdzenie dostępności

```mermaid
sequenceDiagram
 actor Pracownik
 participant UI as Interfejs
 participant API as Express API
 participant DB as SQLite
 Pracownik->>UI: System analizuje zakres dat
 UI->>API: Zapytanie do rentals
 API->>DB: Sprawdź nakładanie terminów
 DB-->>API: Wynik operacji
 API-->>UI: Odpowiedź JSON
 UI-->>Pracownik: Zwróć dostępność lub konflikt
```
