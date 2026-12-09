const User = require("../models/user")
const bcrypt = require("bcrypt")
const jwt = require("jsonwebtoken")
const dotenv = require("dotenv")
dotenv.config()

const registerUser = async (req, res) => {
    try {
        const { name, email, password, age } = req.body
        if (!name || !email || !password || !age) {
            return res.status(400).json({
                success: false,
                message: "All fields are required"
            })
        }
        const existinguser = await User.findOne({ email: email.toLowerCase().trim() })
        console.log(existinguser)
        if (existinguser) {
            return res.status(409).json({
                success: false,
                message: "User already exists",
                data: email
            })
        }
        const hashedpassword = await bcrypt.hash(password, 10);
        const data = new User({
            name,
            email,
            password: hashedpassword,
            age
        })
        console.log(data)
        await data.save()
        console.log("after save")

        res.status(200).json({
            success: true,
            message: "Data stored successfully",
            data: data
        })

    } catch (error) {

        if (error.name === "ValidationError") {
            return res.status(400).json({
                success: false,
                message: error.message
            })
        }

        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "Email already exists"
            })
        }

        res.status(500).json({
            success: false,
            message: "Registration failed",
            data: error.message
        })
    }
}


const loginUser = async (req, res, next) => {
    try {
        const { email, password } = req.body;
        if (!email || !password) {
            return res.status(400).json({
                success: false,
                message: "Email and password are required"
            })
        }
        const user = await User.findOne({ email: email.toLowerCase().trim() })
        if (!user) {
            return res.status(400).json({
                success: false,
                message: "No user found with this email"
            })
        }

        const validpassword = await bcrypt.compare(
            password, user.password
        )

        if (!validpassword) {
            return res.status(400).json({
                success: false,
                message: "Password is wrong"
            })
        }
        const token = jwt.sign(
            {
                id: user._id,
                role: user.role
            },
            process.env.JWT_SECRET, {
                expiresIn: process.env.JWT_EXPIRES || "1d"
            }
        )
        console.log(token)

        res.status(200).json({
            success: true,
            message: "Login success",
            token: token,
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                role: user.role,
                token: token,
                age: user.age
            }
        })
    } catch (error) {
        next(error)
    }
}

const getusers = async (req, res, next) => {
    try {
        const users = await User.find().select("-password")
        res.status(200).json({
            success: true,
            message: "Data fetched",
            data: users
        })
    } catch (error) {
        next(error)
    }
}

module.exports = { registerUser, loginUser, getusers }
