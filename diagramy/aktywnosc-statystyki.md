# Diagram aktywności — wyświetlenie statystyk

```mermaid
flowchart TD
 A([Start]) --> B[Otwórz dashboard]
 B --> C[GET /api/dashboard]
 C --> D[Policz auta, klientów i umowy]
 D --> E{Dane pobrane?}
 E -- Tak --> F[Wyświetl kafelki statystyk]
 E -- Nie --> G[Wyświetl błąd]
 F --> H([Koniec])
 G --> H
```