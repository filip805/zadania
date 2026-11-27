# PU-06 — Zakończ wypożyczenie

**Aktor:** Pracownik wypożyczalni.

1. Pracownik wybiera aktywną umowę.
2. Klika przycisk Zakończ.
3. Interfejs wysyła PUT /api/rentals/:id/return.
4. System zmienia status umowy na Zakończone.
5. Interfejs odświeża listę.

**Alternatywa:** umowa nie istnieje lub jest już zakończona — system zwraca 404.
