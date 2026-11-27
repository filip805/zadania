# Diagram aktywności — Sprawdzenie dostępności

```mermaid
flowchart TD
 A([Start]) --> B[System analizuje zakres dat]
 B --> C[Zapytanie do rentals]
 C --> D{Operacja poprawna?}
 D -- Tak --> E[Sprawdź nakładanie terminów]
 E --> F[Zwróć dostępność lub konflikt]
 F --> G([Koniec])
 D -- Nie --> H[Wyświetl komunikat błędu]
 H --> G
```
