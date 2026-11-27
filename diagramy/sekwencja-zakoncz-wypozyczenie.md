# Diagram sekwencji — zakończenie wypożyczenia

```mermaid
sequenceDiagram
 actor Pracownik
 participant UI as Interfejs
 participant API as Express
 participant DB as SQLite
 Pracownik->>UI: Kliknij Zakończ
 UI->>API: PUT /api/rentals/:id/return
 API->>DB: UPDATE rentals SET status
 DB-->>API: Liczba zmienionych rekordów
 API-->>UI: 200 lub 404
 UI-->>Pracownik: Potwierdź zwrot
```