# PU-05 — Sprawdź dostępność samochodu

**Aktor:** Pracownik wypożyczalni. Sprawdzenie dostępności jest częścią procesu tworzenia wypożyczenia.

1. System otrzymuje identyfikator auta i zakres dat.
2. Wyszukuje aktywne umowy, których terminy nachodzą na wskazany zakres.
3. Jeśli istnieje konflikt, zwraca informację o zajętym terminie.
4. Jeśli konfliktu nie ma, pozwala kontynuować rezerwację.
