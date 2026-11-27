# PU-01 — Przeglądaj flotę

**Aktor:** Pracownik wypożyczalni. **Warunek:** aplikacja działa.

1. Pracownik otwiera zakładkę Samochody.
2. Interfejs wysyła GET /api/cars.
3. System pobiera listę pojazdów z SQLite.
4. Interfejs prezentuje dane auta i stawkę dobową.

**Alternatywa:** błąd bazy — system prezentuje komunikat o błędzie.
