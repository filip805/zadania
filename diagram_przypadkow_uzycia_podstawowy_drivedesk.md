# Diagram przypadków użycia

## System wypożyczalni samochodów DriveDesk

```mermaid
flowchart LR
    Klient["Klient"]
    Admin["Administrator"]

    subgraph SYS["SYSTEM WYPOŻYCZALNI SAMOCHODÓW DRIVEDESK"]
        direction TB
        UC1(("Przeglądaj flotę"))
        UC2(("Szukaj aut w terminie i filtruj"))
        UC3(("Zobacz szczegóły auta"))
        UC4(("Przeglądaj promocje"))
        UC5(("Wynajmij auto"))
        UC6(("Przeglądaj swoje wypożyczenia"))
        UC7(("Anuluj rezerwację"))
        UC8(("Zapłać online"))
        UC9(("Pobierz potwierdzenie"))
        UC10(("Dodaj opinię"))
        UC11(("Zarządzaj ulubionymi"))
        UC12(("Edytuj profil"))

        UC13(("Dodaj auto"))
        UC14(("Edytuj auto"))
        UC15(("Usuń auto"))
        UC16(("Dodaj klienta"))
        UC17(("Edytuj klienta"))
        UC18(("Usuń klienta"))
        UC19(("Przyjmij zwrot auta"))
        UC20(("Dodaj promocję"))
        UC21(("Edytuj promocję"))
        UC22(("Usuń promocję"))
        UC23(("Zarządzaj kontami i rolami"))
        UC24(("Przeglądaj dashboard"))
        UC25(("Przeglądaj kalendarz floty"))
        UC26(("Eksportuj dane do CSV"))
    end

    Klient --- UC1
    Klient --- UC2
    Klient --- UC3
    Klient --- UC4
    Klient --- UC5
    Klient --- UC6
    Klient --- UC7
    Klient --- UC8
    Klient --- UC9
    Klient --- UC10
    Klient --- UC11
    Klient --- UC12

    Admin --- UC1
    Admin --- UC2
    Admin --- UC3
    Admin --- UC4
    Admin --- UC5
    Admin --- UC6
    Admin --- UC7
    Admin --- UC13
    Admin --- UC14
    Admin --- UC15
    Admin --- UC16
    Admin --- UC17
    Admin --- UC18
    Admin --- UC19
    Admin --- UC20
    Admin --- UC21
    Admin --- UC22
    Admin --- UC23
    Admin --- UC24
    Admin --- UC25
    Admin --- UC26
```

## Aktorzy

### Klient

Może:
- przeglądać flotę, filtrować auta i szukać aut dostępnych w wybranym terminie,
- oglądać szczegóły auta z kalendarzem zajętości,
- przeglądać promocje,
- wynajmować auta (także z kodem promocyjnym),
- przeglądać swoje wypożyczenia, anulować rezerwacje, płacić online i pobierać potwierdzenia,
- dodawać opinie po zakończonym wypożyczeniu,
- zarządzać ulubionymi autami i edytować swój profil.

Gość (bez konta) może tylko przeglądać flotę i promocje; wynajem wymaga zalogowania.

### Administrator

Może dodatkowo:
- dodawać, edytować i usuwać auta,
- dodawać, edytować i usuwać klientów,
- przyjmować zwroty aut,
- dodawać, edytować i usuwać promocje,
- zarządzać kontami i rolami użytkowników,
- przeglądać dashboard i kalendarz floty,
- eksportować dane do CSV,
- wynajmować auta i anulować rezerwacje w imieniu klientów.
