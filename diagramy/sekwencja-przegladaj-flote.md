# Diagram sekwencji — przeglądanie floty

```mermaid
sequenceDiagram
 actor Pracownik
 participant UI as Interfejs
 participant API as Express
 participant DB as SQLite
 Pracownik->>UI: Otwiera listę samochodów
 UI->>API: GET /api/cars
 API->>DB: SELECT * FROM cars
 DB-->>API: Lista aut
 API-->>UI: JSON 200
 UI-->>Pracownik: Wyświetla flotę
```