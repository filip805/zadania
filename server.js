const express = require("express");
const sqlite3 = require("sqlite3").verbose();
const path = require("path");
const app = express();
const db = new sqlite3.Database(path.join(__dirname, "database.db"));
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS cars (
    id INTEGER PRIMARY KEY AUTOINCREMENT, brand TEXT NOT NULL, model TEXT NOT NULL,
    year INTEGER NOT NULL, plate TEXT NOT NULL UNIQUE, category TEXT NOT NULL,
    daily_rate REAL NOT NULL, status TEXT NOT NULL DEFAULT 'Dostępny'
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS customers (
    id INTEGER PRIMARY KEY AUTOINCREMENT, first_name TEXT NOT NULL,
    last_name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, phone TEXT NOT NULL,
    license_no TEXT NOT NULL UNIQUE
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS rentals (
    id INTEGER PRIMARY KEY AUTOINCREMENT, car_id INTEGER NOT NULL,
    customer_id INTEGER NOT NULL, start_date TEXT NOT NULL, end_date TEXT NOT NULL,
    total_cost REAL NOT NULL, status TEXT NOT NULL DEFAULT 'Aktywne',
    FOREIGN KEY(car_id) REFERENCES cars(id), FOREIGN KEY(customer_id) REFERENCES customers(id)
  )`);
  db.get("SELECT COUNT(*) AS n FROM cars", (_, r) => {
    if (r && r.n === 0) {
      const stmt = db.prepare("INSERT INTO cars(brand,model,year,plate,category,daily_rate) VALUES(?,?,?,?,?,?)");
      [["Toyota","Corolla",2022,"WX 12345","Kompakt",150],["Skoda","Octavia",2021,"WA 45678","Sedan",180],["BMW","320i",2023,"KR 98765","Premium",320],["Kia","Sportage",2022,"PO 11223","SUV",230]].forEach(x=>stmt.run(x));
      stmt.finalize();
    }
  });
  db.get("SELECT COUNT(*) AS n FROM customers", (_, r) => {
    if (r && r.n === 0) {
      const stmt = db.prepare("INSERT INTO customers(first_name,last_name,email,phone,license_no) VALUES(?,?,?,?,?)");
      [["Jan","Kowalski","jan@example.com","500600700","ABC12345"],["Anna","Nowak","anna@example.com","600700800","XYZ98765"]].forEach(x=>stmt.run(x));
      stmt.finalize();
    }
  });
});

const all = (sql, params, res) => db.all(sql, params, (e, rows) => e ? res.status(500).json({error:e.message}) : res.json(rows));
const validDate = s => /^\\d{4}-\\d{2}-\\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
app.get("/api/dashboard", (req,res) => {
  db.get(`SELECT (SELECT COUNT(*) FROM cars) cars,
    (SELECT COUNT(*) FROM cars WHERE status='Dostępny') available,
    (SELECT COUNT(*) FROM customers) customers,
    (SELECT COUNT(*) FROM rentals WHERE status='Aktywne') activeRentals`, [], (e,row)=>e?res.status(500).json({error:e.message}):res.json(row));
});
app.get("/api/cars",(q,s)=>all("SELECT * FROM cars ORDER BY id DESC",[],s));
app.post("/api/cars",(q,s)=>{
  const {brand,model,year,plate,category,daily_rate}=q.body;
  if(!brand||!model||!year||!plate||!category||!(Number(daily_rate)>0)) return s.status(400).json({error:"Uzupełnij wszystkie pola; stawka musi być większa od zera."});
  db.run("INSERT INTO cars(brand,model,year,plate,category,daily_rate) VALUES(?,?,?,?,?,?)",[brand,model,year,plate,category,daily_rate],function(e){e?s.status(400).json({error:e.message}):s.status(201).json({id:this.lastID});});
});
app.put("/api/cars/:id",(q,s)=>{
  const {brand,model,year,plate,category,daily_rate}=q.body;
  db.run("UPDATE cars SET brand=?,model=?,year=?,plate=?,category=?,daily_rate=? WHERE id=?",[brand,model,year,plate,category,daily_rate,q.params.id],function(e){e?s.status(400).json({error:e.message}):s.json({updated:this.changes});});
});
app.delete("/api/cars/:id",(q,s)=>db.run("DELETE FROM cars WHERE id=? AND id NOT IN (SELECT car_id FROM rentals WHERE status='Aktywne')",[q.params.id],function(e){e?s.status(500).json({error:e.message}):this.changes?s.json({deleted:true}):s.status(409).json({error:"Nie można usunąć auta z aktywnym wypożyczeniem."});}));
app.get("/api/customers",(q,s)=>all("SELECT * FROM customers ORDER BY last_name",[],s));
app.post("/api/customers",(q,s)=>{
  const {first_name,last_name,email,phone,license_no}=q.body;
  if(!first_name||!last_name||!email||!phone||!license_no) return s.status(400).json({error:"Wypełnij wszystkie pola klienta."});
  db.run("INSERT INTO customers(first_name,last_name,email,phone,license_no) VALUES(?,?,?,?,?)",[first_name,last_name,email,phone,license_no],function(e){e?s.status(400).json({error:e.message}):s.status(201).json({id:this.lastID});});
});
app.put("/api/customers/:id",(q,s)=>{
  const {first_name,last_name,email,phone,license_no}=q.body;
  db.run("UPDATE customers SET first_name=?,last_name=?,email=?,phone=?,license_no=? WHERE id=?",[first_name,last_name,email,phone,license_no,q.params.id],function(e){e?s.status(400).json({error:e.message}):s.json({updated:this.changes});});
});
app.delete("/api/customers/:id",(q,s)=>db.run("DELETE FROM customers WHERE id=? AND id NOT IN (SELECT customer_id FROM rentals WHERE status='Aktywne')",[q.params.id],function(e){e?s.status(500).json({error:e.message}):this.changes?s.json({deleted:true}):s.status(409).json({error:"Nie można usunąć klienta z aktywnym wypożyczeniem."});}));
app.get("/api/rentals",(q,s)=>all(`SELECT r.*,c.brand||' '||c.model AS car_name,c.plate,
  u.first_name||' '||u.last_name AS customer_name FROM rentals r
  JOIN cars c ON c.id=r.car_id JOIN customers u ON u.id=r.customer_id ORDER BY r.id DESC`,[],s));
app.post("/api/rentals",(q,s)=>{
  const {car_id,customer_id,start_date,end_date}=q.body;
  if(!car_id||!customer_id||!validDate(start_date)||!validDate(end_date)||end_date<start_date) return s.status(400).json({error:"Wybierz auto, klienta i poprawny zakres dat."});
  db.get("SELECT * FROM cars WHERE id=?",[car_id],(e,car)=>{
    if(e||!car) return s.status(404).json({error:"Nie znaleziono samochodu."});
    db.get("SELECT id FROM rentals WHERE car_id=? AND status='Aktywne' AND NOT(end_date<? OR start_date>?)",[car_id,start_date,end_date],(err,conflict)=>{
      if(err) return s.status(500).json({error:err.message});
      if(conflict) return s.status(409).json({error:"Samochód jest już zarezerwowany w tym terminie."});
      const days=Math.max(1,Math.ceil((Date.parse(end_date)-Date.parse(start_date))/86400000)+1);
      const cost=days*car.daily_rate;
      db.run("INSERT INTO rentals(car_id,customer_id,start_date,end_date,total_cost) VALUES(?,?,?,?,?)",[car_id,customer_id,start_date,end_date,cost],function(x){
        x?s.status(500).json({error:x.message}):s.status(201).json({id:this.lastID,total_cost:cost,days});
      });
    });
  });
});
app.put("/api/rentals/:id/return",(q,s)=>db.run("UPDATE rentals SET status='Zakończone' WHERE id=? AND status='Aktywne'",[q.params.id],function(e){e?s.status(500).json({error:e.message}):this.changes?s.json({returned:true}):s.status(404).json({error:"Nie znaleziono aktywnego wypożyczenia."});}));
app.listen(PORT,()=>console.log(`DriveDesk działa: http://localhost:${PORT}`));
