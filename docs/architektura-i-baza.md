# Architektura i model danych

Aplikacja ma architekturę klient-serwer. Przeglądarka komunikuje się z API REST Express przez JSON. Serwer waliduje dane i wykonuje zapytania do SQLite.

## Encje
- **Car** (id, brand, model, year, plate, category, daily_rate, status)
- **Customer** (id, first_name, last_name, email, phone, license_no)
- **Rental** (id, car_id, customer_id, start_date, end_date, total_cost, status)

## Relacje
- Car 1 — 0..N Rental
- Customer 1 — 0..N Rental
- Rental należy do dokładnie jednego Car i jednego Customer.

## Reguły
- numer rejestracyjny, e-mail i numer prawa jazdy są unikalne;
- wypożyczenie musi mieć poprawny zakres dat;
- aktywne umowy tego samego samochodu nie mogą nakładać się terminami;
- cena jest liczona na podstawie stawki zapisanej przy samochodzie w chwili tworzenia umowy.
