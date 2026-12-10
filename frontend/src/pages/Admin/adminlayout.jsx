import { Link, Outlet } from "react-router-dom";

function Admin() {
    return ( 
        <div className="min-h-screen bg-cyan-50 p-6">
            <nav className="mb-6 flex flex-wrap items-center gap-4 rounded-xl bg-white p-4 shadow">
                <Link to="/admin/dashboard" className="font-semibold text-blue-600 hover:underline">Dashboard</Link>
                <Link to="/admin/settings" className="font-semibold text-blue-600 hover:underline">Settings</Link>
                <Link to="/admin/userdetails" className="font-semibold text-blue-600 hover:underline">User Details</Link>
        </nav> 
        <Outlet/> 
        </div>  
         
    )
}
export default Admin ;