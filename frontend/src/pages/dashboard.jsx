import { useEffect,useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import API from "../components/formschema/api";

function Dashboard() {
    const location = useLocation();
    const [userdata,setUserdata]=useState("");
    const navigate = useNavigate();
    //  function displaydata(){
    //    setUserdata(location.state);
    //    console.log(userdata) }
    
        const[check,setCheck]=useState(0);
    useEffect(() => {
        const token = localStorage.getItem("token");
        if (!token) {
            navigate("/", { replace: true });
        }
    }, [navigate]);

    const checkpoint = async () => {
        try {
            const response = await API.get("/api/get");
            console.log(response.data);
            alert(response.data.message);
        } catch (error) {
            console.log(error.response?.data || error.message);
        }
    }
    return (
        <div className="min-h-screen bg-cyan-50 p-6">
            <nav className="mb-6 flex flex-wrap items-center gap-4 rounded-xl bg-white p-4 shadow">
                <Link to="/dashboard" className="font-semibold text-blue-600">Dashboard</Link>
                <Link to="/project" className="text-slate-700 hover:text-blue-600">Project</Link>
                <Link to="/task" className="text-slate-700 hover:text-blue-600">Task</Link>
                <Link to="/client" className="text-slate-700 hover:text-blue-600">Client</Link>
                <Link to="/calendar" className="text-slate-700 hover:text-blue-600">Calendar</Link>
                <Link to="/team" className="text-slate-700 hover:text-blue-600">Team</Link>
                <Link to="/settings" className="text-slate-700 hover:text-blue-600">Settings</Link>
            </nav>
                <button
                    onClick={checkpoint}
                    className="rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700"
                >
                    BUTTON
                </button>
        </div>

    )
}
export default Dashboard;
