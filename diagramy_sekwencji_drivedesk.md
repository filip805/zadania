# Diagramy sekwencji – DriveDesk

## Diagram sekwencji: dodawanie auta do floty

```mermaid
sequenceDiagram
    actor A as Administrator
    participant S as System
    participant DB as Baza danych

    A->>S: Wybiera "Flota"
    S->>DB: Pobiera listę aut
    DB-->>S: Lista aut
    S-->>A: Wyświetla listę aut
    A->>S: Wybiera "+ Dodaj auto"
    S-->>A: Wyświetla formularz
    A->>S: Wprowadza dane auta
    S->>S: Sprawdza poprawność danych
    alt Dane poprawne
        S->>DB: Dodaje auto
        DB-->>S: Potwierdzenie zapisu
        S-->>A: Wyświetla "Auto dodane"
    else Dane niepoprawne lub numer rejestracyjny już istnieje
        S-->>A: Wyświetla komunikat o błędzie
        A->>S: Poprawia dane
        S->>S: Ponownie sprawdza dane
    end
```

## Diagram sekwencji: wynajem auta

```mermaid
sequenceDiagram
    actor K as Klient
    participant S as System
    participant DB as Baza danych

    K->>S: Wybiera auto
    S->>DB: Pobiera dane auta i zajęte terminy
    DB-->>S: Dane auta, zajęte terminy
    S-->>K: Wyświetla szczegóły auta i kalendarz zajętości
    K->>S: Wybiera termin (opcjonalnie wpisuje kod promocyjny)
    S-->>K: Wyświetla koszt za cały okres
    K->>S: Wybiera "Wynajmij"
    S->>S: Sprawdza poprawność danych (daty, kod promocyjny)
    alt Dane poprawne
        S->>DB: Sprawdza dostępność auta w terminie
        DB-->>S: Wynik sprawdzenia
        alt Auto dostępne
            S->>DB: Zapisuje wypożyczenie
            DB-->>S: Potwierdzenie zapisu
            S-->>K: Wyświetla "Rezerwacja utworzona"
        else Termin zajęty lub auto w serwisie
            S-->>K: Wyświetla komunikat o niedostępności auta
        end
    else Dane niepoprawne
        S-->>K: Wyświetla komunikat o błędzie
        K->>S: Poprawia dane
        S->>S: Ponownie sprawdza dane
    end
```
