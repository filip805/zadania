# Diagram sekwencji — wyświetlenie statystyk

```mermaid
sequenceDiagram
 participant UI as Interfejs
 participant API as Express
 participant DB as SQLite
 UI->>API: GET /api/dashboard
 API->>DB: SELECT COUNT dla tabel
 DB-->>API: Statystyki
 API-->>UI: JSON 200
 UI-->>UI: Renderuj kafelki
```