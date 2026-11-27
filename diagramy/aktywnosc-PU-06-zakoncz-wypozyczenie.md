# Diagram aktywności — Zakończenie wypożyczenia

```mermaid
flowchart TD
 A([Start]) --> B[Pracownik klika Zakończ]
 B --> C[PUT /api/rentals/:id/return]
 C --> D{Operacja poprawna?}
 D -- Tak --> E[Zmień status umowy]
 E --> F[Potwierdź zwrot]
 F --> G([Koniec])
 D -- Nie --> H[Wyświetl komunikat błędu]
 H --> G
```
