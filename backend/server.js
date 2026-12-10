const express = require("express")
const cors = require("cors")
const userRoutes = require("./routes/userRoutes")
const authRoutes=require("./routes/authRoutes")
const taskRoutes = require("./routes/taskRoutes")
const connectDB = require("./config/db")
const dotenv = require("dotenv")
dotenv.config()
connectDB()

const errormiddleware=require("./middleware/errorhandlingmiddleware")
const app = express()

const allowedorigins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "https://class-project-nine.vercel.app"
]

app.use(cors({
    origin: function (origin, callback) {
        if (!origin || allowedorigins.includes(origin)) {
            return callback(null, true)
        }
        return callback(new Error("Not allowed by CORS"))
    },
    credentials: true
}))
app.use(express.json())
app.use("/api/auth",authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/tasks", taskRoutes);

app.get("/api/get",(req,res)=>{
    res.status(200).json({
        success:true,
        message:"ok success"
    })
})

app.use(errormiddleware)

app.listen(5001,()=>{
    console.log("Server is running on port 5001")
})