import { useState } from "react"
import { useNavigate } from "react-router-dom";
import API from "../components/formschema/api";
import { jwtDecode } from "jwt-decode";

function Login() {
  const navigate = useNavigate();
  const [logindata, setLogindata] = useState({
    email: "",
    password: ""
  })

  function handlechange(e) {
    setLogindata({
      ...logindata,
      [e.target.name]: e.target.value
    })
  }

  const handleSubmit = async (Event) => {
    Event.preventDefault();
    try {
      const response = await API.post("/api/auth/login", logindata)
      console.log("Login response:", response.data);

      if (response.data.success === true) {
        localStorage.setItem("token", response.data.user.token)
        localStorage.setItem("user", JSON.stringify(response.data.user))
        const decode = jwtDecode(response.data.user.token)
        console.log(decode)

        alert("login success");
        if (decode.role === "admin") {
          navigate("/admin/dashboard", { state: response.data.user })
        } else {
          navigate("/dashboard", { state: response.data.user })
        }
      } else {
        alert(response.data.message || "Login failed")
      }
    } catch (error) {
      console.log(error.response?.data || error.message)
      alert(error.response?.data?.message || "Login failed")
    }
  }


  return (
    
    <>
    {/*
    <div className="text-blue-500">HI</div>
    <input type="email" required placeholder="Enter email address" value={email} onChange ={(e)=>setEmail(e.target.value)} />  
    <input type="password" required placeholder="Enter password" value={pass} onChange ={(e)=>setPassword(e.target.value)} />
    <button type="submit" onClick={console.log(email,pass)}>Submit</button>
    <button type="submit" onClick={()=>console.log(email,pass)}>Submit</button>
    */}
  
    <form onSubmit={handleSubmit}
        className="min-h-screen flex flex-col items-center justify-center gap-5 bg-cyan-100 p-6">

        <h1 className="text-2xl font-bold text-blue-600">Login</h1>

        <label>Email</label>
        <input
          type="email"
          required placeholder="Enter email address"
          name="email"
          value={logindata.email}
          onChange={handlechange}
          className="h-14 w-full max-w-md rounded-xl border-2 border-blue-200 bg-white px-5 text-lg text-slate-700 outline-none placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-200"
        />

        <label>Password</label>
        <input
          type="password"
          required placeholder="Enter password"
          name="password"
          value={logindata.password}
          onChange={handlechange}
          className="h-14 w-full max-w-md rounded-xl border-2 border-blue-200 bg-white px-5 text-lg text-slate-700 outline-none placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-200"
        />

        <button type="submit"
          className="h-14 w-full max-w-md rounded-xl bg-blue-600 text-lg font-bold text-white shadow-lg shadow-blue-300 hover:bg-blue-700"
        >Submit</button>

    </form> 
    </>
  )
}


export default Login;