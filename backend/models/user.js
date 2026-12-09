const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({
    name: {
        type:"String",
        required:true,
        trim:true,
        min:[3,"Name must cointain 3 or more characters"]
    },
    email: {
        type:"String",
        required:true,
        trim:true,
        lowercase:true,
        unique:true

    },
    password: {
        type :"String",
        required:true,
        min:[8,"Minimum of 8 characters required"]
    },
    age: {
        type:"Number",
        required:true,
        min:[18,"Age should be greater than or equal to 18"]
    },
    role: {
        type:String,
        default:"user",
    },
    profilePhotoKey: {
        type: String,
        default: ""
    }
    
})

module.exports = mongoose.model("User", userSchema);