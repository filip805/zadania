# Architektura systemu

System wykorzystuje architekturę trójwarstwową:
- **Warstwa prezentacji:** HTML, CSS i JavaScript w katalogu public.
- **Warstwa logiki:** Node.js i Express, walidacja żądań i reguły biznesowe.
- **Warstwa danych:** SQLite, relacyjne tabele cars, customers i rentals.

Komunikacja przeglądarki z serwerem odbywa się przez REST API i format JSON. Baza danych jest inicjalizowana automatycznie.
