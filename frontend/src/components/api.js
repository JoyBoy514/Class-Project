import axios from "axios"

const API = axios.create({
    baseURL:"https://class-project-w23v.vercel.app"
})

export default API;