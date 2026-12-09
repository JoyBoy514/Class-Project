const express = require("express")
const cors = require("cors")
const userRoutes = require("./routes/userRoutes")
const authRoutes=require("./routes/authRoutes")
const connectDB = require("./config/db")
const dotenv = require("dotenv")
dotenv.config()
connectDB()

const errormiddleware=require("./middleware/errorhandlingmiddleware")
const app = express()
const allowedorigins = [
    "http://localhost:5173",
    "https://class-project-nine.vercel.app"
]

app.use(cors())
app.use(express.json())
app.use("/api/auth",authRoutes);
app.use("/api/users", userRoutes);
app.use(errormiddleware)
app.get("/api/get",(req,res)=>{
    res.status(200).json({
        success:true,
        message:"ok success"
    })
})
app.listen(5001,()=>{
    console.log("Server is running on port 5001")
})