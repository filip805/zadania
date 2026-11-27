# Diagram aktywności — Zarządzanie samochodami

```mermaid
flowchart TD
 A([Start]) --> B[Pracownik podaje dane auta]
 B --> C[POST /api/cars]
 C --> D{Operacja poprawna?}
 D -- Tak --> E[Walidacja i zapis samochodu]
 E --> F[Potwierdź dodanie auta]
 F --> G([Koniec])
 D -- Nie --> H[Wyświetl komunikat błędu]
 H --> G
```
