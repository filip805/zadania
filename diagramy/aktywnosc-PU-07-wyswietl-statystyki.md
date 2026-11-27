# Diagram aktywności — Wyświetlenie statystyk

```mermaid
flowchart TD
 A([Start]) --> B[Interfejs otwiera dashboard]
 B --> C[GET /api/dashboard]
 C --> D{Operacja poprawna?}
 D -- Tak --> E[Policz rekordy w SQLite]
 E --> F[Wyświetl podsumowanie]
 F --> G([Koniec])
 D -- Nie --> H[Wyświetl komunikat błędu]
 H --> G
```
