# Diagram sekwencji — Zakończenie wypożyczenia

```mermaid
sequenceDiagram
 actor Pracownik
 participant UI as Interfejs
 participant API as Express API
 participant DB as SQLite
 Pracownik->>UI: Pracownik klika Zakończ
 UI->>API: PUT /api/rentals/:id/return
 API->>DB: Zmień status umowy
 DB-->>API: Wynik operacji
 API-->>UI: Odpowiedź JSON
 UI-->>Pracownik: Potwierdź zwrot
```
