```mermaid
classDiagram
  class Car { +int id +string brand +string model +int year +string plate +float dailyRate +isAvailable(start,end) }
  class Customer { +int id +string firstName +string lastName +string email +string phone }
  class Rental { +int id +Date startDate +Date endDate +float totalCost +string status +calculateCost() +finish() }
  Car "1" --> "0..*" Rental
  Customer "1" --> "0..*" Rental
```
