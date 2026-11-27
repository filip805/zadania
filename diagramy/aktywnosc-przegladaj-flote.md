# Diagram aktywności — przeglądanie floty

```mermaid
flowchart TD
 A([Start]) --> B[Otwórz zakładkę Samochody]
 B --> C[GET /api/cars]
 C --> D{Odpowiedź poprawna?}
 D -- Tak --> E[Wyświetl listę aut]
 D -- Nie --> F[Wyświetl komunikat błędu]
 E --> G([Koniec])
 F --> G
```