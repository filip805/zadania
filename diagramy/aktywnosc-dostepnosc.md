# Diagram aktywności — sprawdzenie dostępności

```mermaid
flowchart TD
 A([Start]) --> B[Podaj auto i zakres dat]
 B --> C[Wyszukaj aktywne wypożyczenia]
 C --> D{Terminy się nakładają?}
 D -- Nie --> E[Samochód dostępny]
 D -- Tak --> F[Samochód zajęty]
 E --> G([Koniec])
 F --> G
```