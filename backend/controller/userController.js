const User=require("../models/user");
const bcrypt=require("bcrypt");
const registerUser=async(req,res)=>{
    try{
        const{name,email,password,age}=req.body
        // if(!name||!email||!password||!age){
        //     return res.status(400).json({
        //        succcess:false,
        //        message:"all field are required"
        //     })
        // }
        const existinguser=await User.findOne({email})
        console.log(existinguser)
        if(existinguser){
           return res.status(490).json({
            succcess:false,
            message:"User already exisits",
            data:email
            })
        }
        const hashedpassword=await bcrypt.hash(password,10)
        const data=new User({
            name,
            email,
            password:hashedpassword,
            age
        })
        await data.save()
         res.status(200).json({
            success: true,
            message: "Data stored successfully",
            data: data
        })

    }catch(error){
           if(error.message==="validation error"){
               res.status(490).json({
                    success:false,
                    message:"validation error"
               })
           }
           if(error.code===1100){
              res.status(490).json({
                   success:false,
                   message:"email exists"
              })
           }
                 res.status(500).json({
            success: false,
            message: "Registraiton failed",
            data: error
             })
    }

}
const loginUser=async(req,res)=>{
    try{
        const{email,password}=req.body;
        const user=await User.findOne({email})
        if(!user){
            return res.status(400).json({
                success:false,
                message:"user does not exists"
            })

        }
        const validpassword =await bcrypt.compare(
            password,user.password
        ) 
        if(!validpassword){
            return res.status(500).json({
                success:false,
                message:"password is incorrect"
            })
        }
        res.status(200).json({
            success:true,
            message:"login successfull",
            user:{
                id:user._id,
                name:user.name,
                email:user.email,
                age:user.age
            }
        })
    }catch(error){
        res.status(500).json({
            success:false,
            message:error
        })
    }
}
const getusers=async(req,res)=>{
    try{
        const user=await User.find().select("-password");
        res.status(200).json({
            success:true,
            message:"data fetched",
            data:user
        })
    }
    catch(error){
        res.status(500).json({
            success:false,
            message:error
        })
    }
}
module.exports={registerUser,loginUser,getusers}