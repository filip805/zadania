```mermaid
erDiagram
  CAR ||--o{ RENTAL : "jest przedmiotem"
  CUSTOMER ||--o{ RENTAL : "zawiera umowę"
  CAR { int id PK string brand string model int year string plate string category float daily_rate string status }
  CUSTOMER { int id PK string first_name string last_name string email string phone string license_no }
  RENTAL { int id PK int car_id FK int customer_id FK date start_date date end_date float total_cost string status }
```
