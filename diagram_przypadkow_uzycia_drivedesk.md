# Rozszerzony diagram przypadków użycia

## System wypożyczalni samochodów DriveDesk

```mermaid
flowchart LR
    Gosc["Gość"]
    Klient["Klient"]
    Admin["Administrator"]

    subgraph SYS["SYSTEM WYPOŻYCZALNI SAMOCHODÓW DRIVEDESK"]
        direction LR

        %% --- Gość ---
        UC_Flota(("Przeglądaj flotę"))
        UC_Filtr(("Filtruj i szukaj w terminie"))
        UC_Szcz(("Zobacz szczegóły auta"))
        UC_Promo(("Przeglądaj promocje"))
        UC_Rej(("Zarejestruj konto"))

        %% --- Logowanie ---
        UC_Log(("Zaloguj się"))
        UC_Reset(("Zresetuj hasło"))

        %% --- Klient ---
        UC_Wynajem(("Wynajmij auto"))
        UC_Kod(("Użyj kodu promocyjnego"))
        UC_Moje(("Moje wypożyczenia"))
        UC_Anuluj(("Anuluj rezerwację"))
        UC_Plac(("Zapłać online"))
        UC_Potw(("Pobierz potwierdzenie"))
        UC_Opinia(("Dodaj opinię"))
        UC_Ulub(("Zarządzaj ulubionymi"))
        UC_Profil(("Edytuj profil"))

        %% --- Administrator ---
        UC_ZFlota(("Zarządzaj flotą"))
        UC_DodajAuto(("Dodaj auto"))
        UC_EdytujAuto(("Edytuj auto"))
        UC_UsunAuto(("Usuń auto"))
        UC_ZKlienci(("Zarządzaj klientami"))
        UC_ZWyp(("Zarządzaj wypożyczeniami"))
        UC_Zwrot(("Przyjmij zwrot auta"))
        UC_Gotowka(("Zarejestruj wpłatę gotówką"))
        UC_CSV(("Eksportuj do CSV"))
        UC_ZPromo(("Zarządzaj promocjami"))
        UC_ZKonta(("Zarządzaj kontami i rolami"))
        UC_Dash(("Przeglądaj dashboard"))
        UC_Kal(("Przeglądaj kalendarz floty"))

        %% --- Wspólne ---
        UC_Dostep(("Sprawdź dostępność terminu"))
        UC_Walid(("Walidacja danych"))
        UC_Zapis(("Zapis danych"))
        UC_Pobierz(("Pobieranie danych"))
    end

    %% Aktorzy
    Klient -.->|"rozszerza rolę"| Gosc
    Gosc --- UC_Flota
    Gosc --- UC_Promo
    Gosc --- UC_Rej
    Gosc --- UC_Log

    Klient --- UC_Flota
    Klient --- UC_Wynajem
    Klient --- UC_Moje
    Klient --- UC_Ulub
    Klient --- UC_Profil

    Admin --- UC_Log
    Admin --- UC_Flota
    Admin --- UC_ZFlota
    Admin --- UC_ZKlienci
    Admin --- UC_ZWyp
    Admin --- UC_ZPromo
    Admin --- UC_ZKonta
    Admin --- UC_Dash
    Admin --- UC_Kal

    %% extend
    UC_Filtr -.->|"«extend»"| UC_Flota
    UC_Szcz -.->|"«extend»"| UC_Flota
    UC_Reset -.->|"«extend»"| UC_Log
    UC_Kod -.->|"«extend»"| UC_Wynajem
    UC_Anuluj -.->|"«extend»"| UC_Moje
    UC_Plac -.->|"«extend»"| UC_Moje
    UC_Potw -.->|"«extend»"| UC_Moje
    UC_Opinia -.->|"«extend»"| UC_Moje
    UC_DodajAuto -.->|"«extend»"| UC_ZFlota
    UC_EdytujAuto -.->|"«extend»"| UC_ZFlota
    UC_UsunAuto -.->|"«extend»"| UC_ZFlota
    UC_Zwrot -.->|"«extend»"| UC_ZWyp
    UC_Gotowka -.->|"«extend»"| UC_ZWyp
    UC_CSV -.->|"«extend»"| UC_ZWyp

    %% include
    UC_Wynajem -.->|"«include»"| UC_Log
    UC_Wynajem -.->|"«include»"| UC_Dostep
    UC_Wynajem -.->|"«include»"| UC_Walid
    UC_Wynajem -.->|"«include»"| UC_Zapis
    UC_Rej -.->|"«include»"| UC_Walid
    UC_Rej -.->|"«include»"| UC_Zapis
    UC_Profil -.->|"«include»"| UC_Walid
    UC_Profil -.->|"«include»"| UC_Zapis
    UC_DodajAuto -.->|"«include»"| UC_Walid
    UC_DodajAuto -.->|"«include»"| UC_Zapis
    UC_EdytujAuto -.->|"«include»"| UC_Walid
    UC_EdytujAuto -.->|"«include»"| UC_Zapis
    UC_UsunAuto -.->|"«include»"| UC_Zapis
    UC_Plac -.->|"«include»"| UC_Zapis
    UC_Zwrot -.->|"«include»"| UC_Zapis
    UC_Flota -.->|"«include»"| UC_Pobierz
    UC_Moje -.->|"«include»"| UC_Pobierz
    UC_Dash -.->|"«include»"| UC_Pobierz
    UC_Kal -.->|"«include»"| UC_Pobierz
```

## Opis relacji

### Zarządzaj flotą
Przypadek użycia obejmuje:
- dodawanie auta (marka, model, numer rejestracyjny, rok, stawka dobowa, status, opis, zdjęcie),
- edytowanie auta,
- usuwanie auta.

### Zarządzaj wypożyczeniami
Przypadek użycia obejmuje:
- przyjmowanie zwrotu auta (spóźniony zwrot dolicza dodatkowe dni),
- rejestrowanie wpłaty gotówką,
- eksport listy wypożyczeń do pliku CSV.

### Moje wypożyczenia
Klient może z tego miejsca:
- anulować rezerwację, która jeszcze się nie zaczęła,
- zapłacić online (bramka testowa),
- pobrać potwierdzenie (wydruk / PDF),
- dodać opinię po zakończonym wypożyczeniu.

### Wynajmij auto
Przypadek wymaga zalogowania (relacja include z „Zaloguj się”). System sprawdza poprawność dat i kodu promocyjnego, następnie dostępność auta w wybranym terminie i dopiero wtedy zapisuje wypożyczenie. Kod promocyjny jest opcjonalny (relacja extend).

### Walidacja danych
Podczas dodawania lub edycji auta, rejestracji, edycji profilu i wynajmu system sprawdza, czy wprowadzone dane są poprawne. Przy błędach użytkownik dostaje komunikat i może poprawić dane.

### Zapis danych
Po poprawnej walidacji dane zostają zapisane w bazie danych (SQLite).

### Pobieranie danych
Wyświetlanie floty, wypożyczeń, dashboardu i kalendarza floty wymaga pobrania odpowiednich danych z bazy.

### Role
Klient ma wszystkie uprawnienia Gościa oraz dodatkowe (relacja „rozszerza rolę”). Administrator zarządza całym systemem i może też przeglądać flotę.
