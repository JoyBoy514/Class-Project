const express = require("express")
const cors = require("cors")
const userRoutes = require("./routes/userRoutes")
const authRoutes=require("./routes/authRoutes")
const connectDB = require("./config/db")
const dotenv = require("dotenv")
dotenv.config()
connectDB()

const errormiddleware=require("./middleware/errormiddleware")
const limiter=require("./middleware/ratelimitermiddleware")

const app = express()
const allowedorigins=[
    " http://localhost:5173",
];
const corsOptions={origin: function(origin,callback){
        if(!origin){
            return callback(null,true)
        }
        if(allowedorigins.includes(origin)){
            callback(null.true)
        }
        else{
            callback(new Error("Not allowed bt CORS"))
        }
    },
methods :["GET","POST","PUT","PATCH","DELETE"],
allowedHeaders:["Content-type","Authorization"]
};
app.use(cors(corsOptions))
app.use(express.json())
app.use(limiter)
app.use("/api/auth",limiter ,authRoutes);
app.use("/api/users", limiter,userRoutes);

app.get("/api/get",(req,res)=>{
    res.status(200).json({
        success:true,
        message:"ok success"
    })
})
app.use(errormiddleware)

app.listen(5000,()=>{
    console.log("Server is running on port 5000")
})
