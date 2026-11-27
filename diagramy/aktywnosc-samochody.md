# Diagram aktywności — zarządzanie samochodami

```mermaid
flowchart TD
 A([Start]) --> B[Wybierz dodanie lub usunięcie]
 B --> C{Dodawanie?}
 C -- Tak --> D[Wypełnij dane auta]
 D --> E[POST /api/cars]
 C -- Nie --> F[Wybierz auto]
 F --> G[DELETE /api/cars/:id]
 E --> H[Zapisz lub pokaż błąd]
 G --> H
 H --> I([Koniec])
```