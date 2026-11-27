```mermaid
flowchart LR
  P[Pracownik wypożyczalni] --> A((Zarządzaj flotą))
  P --> B((Zarządzaj klientami))
  P --> C((Utwórz wypożyczenie))
  P --> D((Zakończ wypożyczenie))
  P --> E((Wyświetl statystyki))
  C --> F((Sprawdź dostępność))
  C --> G((Oblicz koszt))
```
