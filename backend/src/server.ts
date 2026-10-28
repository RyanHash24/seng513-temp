import express from "express";

const app = express();
const PORT = 3000;

app.use(express.json());

app.get("/", (req, res) => {
  res.send("FinClear Backend is Running!");
});

app.get("/api/health", (req, res) => {
  res.json({
    status: "OK",
    message: "FinClear backend is running!"
  });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});