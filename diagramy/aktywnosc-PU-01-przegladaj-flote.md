# Diagram aktywności — Wyświetlenie floty

```mermaid
flowchart TD
 A([Start]) --> B[Pracownik otwiera listę samochodów]
 B --> C[GET /api/cars]
 C --> D{Operacja poprawna?}
 D -- Tak --> E[System pobiera auta z SQLite]
 E --> F[Wyświetl listę pojazdów]
 F --> G([Koniec])
 D -- Nie --> H[Wyświetl komunikat błędu]
 H --> G
```
