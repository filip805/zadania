# Diagram aktywności — zakończenie wypożyczenia

```mermaid
flowchart TD
 A([Start]) --> B[Wybierz aktywną umowę]
 B --> C[PUT /api/rentals/:id/return]
 C --> D{Umowa aktywna?}
 D -- Tak --> E[Zmień status na Zakończone]
 E --> F[Pokaż potwierdzenie]
 D -- Nie --> G[Pokaż błąd 404]
 F --> H([Koniec])
 G --> H
```