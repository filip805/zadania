# Wymagania systemu DriveDesk

## Cel
Ułatwienie codziennej obsługi wypożyczalni samochodów przez centralną ewidencję floty, klientów i umów.

## Wymagania funkcjonalne
1. System prezentuje liczbę aut, dostępnych pojazdów, klientów i aktywnych wypożyczeń.
2. Pracownik może dodawać, przeglądać, edytować i usuwać samochody.
3. Pracownik może rejestrować, przeglądać, edytować i usuwać klientów.
4. Pracownik może utworzyć wypożyczenie dla klienta i samochodu.
5. System sprawdza kolizje terminów dla tego samego pojazdu.
6. System oblicza koszt jako liczba dni × stawka dobowa.
7. Pracownik może zakończyć wypożyczenie.
8. System blokuje usunięcie auta lub klienta powiązanego z aktywną umową.

## Wymagania niefunkcjonalne
- aplikacja działa w przeglądarce i na Node.js 18+;
- dane są przechowywane w SQLite;
- API zwraca JSON i kody HTTP;
- formularze są walidowane po stronie serwera;
- interfejs dopasowuje się do ekranów mobilnych.
