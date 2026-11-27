# Aktorzy i przypadki użycia

## Aktor
**Pracownik wypożyczalni** — obsługuje flotę, klientów i umowy.

## Przypadki użycia
- PU-01: Przeglądaj flotę.
- PU-02: Dodaj / edytuj / usuń samochód.
- PU-03: Zarejestruj klienta.
- PU-04: Przeglądaj / edytuj / usuń klienta.
- PU-05: Utwórz wypożyczenie.
- PU-06: Sprawdź dostępność auta w terminie.
- PU-07: Zakończ wypożyczenie.
- PU-08: Wyświetl statystyki wypożyczalni.

## Scenariusz PU-05 — Utwórz wypożyczenie
1. Pracownik wybiera klienta i samochód.
2. Podaje datę rozpoczęcia i zakończenia.
3. System waliduje zakres dat.
4. System sprawdza kolizję z aktywnymi wypożyczeniami.
5. System pobiera stawkę dobową i oblicza koszt.
6. System zapisuje umowę i prezentuje potwierdzenie.

**Alternatywy:** brak klienta lub auta, niepoprawne daty, zajęty samochód — system wyświetla komunikat i nie zapisuje umowy.
