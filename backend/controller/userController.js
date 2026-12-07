const User =require("../models/user")
const getUserbyId = async(req,res) => {
    try{
        const users = await User.find().select("-password")
        res.status(200).json({
            success: true,
            message: "data fetched",
            data: users
        })
    } catch(error){
        res.status(500).json({
            success: false,
            message: error.message
        })
    }
    const updateduserprofile=aync(req,res,next)=>{
        try{
            const{name,email,age}=req.body
            const update={}
            if(name!==undefined ) update.newname=name;
            if(email!==undefined ) update.newemail=email;
            if(age!==undefined ) update.newage=age;

        }
    }
}
module.exports={getUserbyId}