```mermaid
flowchart TD
  A([Start]) --> B[Wybierz klienta i auto]
  B --> C[Podaj daty]
  C --> D{Daty poprawne?}
  D -- Nie --> E[Wyświetl błąd] --> C
  D -- Tak --> F{Auto wolne w terminie?}
  F -- Nie --> G[Wyświetl konflikt] --> B
  F -- Tak --> H[Oblicz koszt]
  H --> I[Zapisz wypożyczenie]
  I --> J[Potwierdź] --> K([Koniec])
```
