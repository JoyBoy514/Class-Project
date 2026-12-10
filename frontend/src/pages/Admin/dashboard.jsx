import { useEffect, useState } from 'react';
import API from '../../components/formschema/api';

function AdminDashboard() {
    const [userData, setUserData] = useState([]);

    useEffect(() => {
        const getdata = async () => {
            try {
                const token = localStorage.getItem("token");
                const response = await API.get("/api/users/getusers", {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                });
                if (response.data.success === true) {
                    setUserData(response.data.data);
                } else {
                    console.log(response.data.message);
                }
            } catch (error) {
                console.error(error.response?.data || error.message);
            }
        }
        getdata();
    }, []);

    return (
        <div className="rounded-xl bg-white p-6 shadow">
            <h1 className="mb-4 text-2xl font-bold text-blue-600">Admin Dashboard</h1>
            <table className="w-full border-collapse border border-gray-300 text-left">
                <thead>
                    <tr className="bg-gray-100">
                        <th className="border border-gray-300 p-2">S.no</th>
                        <th className="border border-gray-300 p-2">user</th>
                        <th className="border border-gray-300 p-2">name</th>
                        <th className="border border-gray-300 p-2">email</th>
                        <th className="border border-gray-300 p-2">age</th>
                    </tr>
                </thead>

                <tbody>
                    {userData.map((user, index) => (
                        <tr key={user._id}>
                            <td className="border border-gray-300 p-2">{index + 1}</td>
                            <td className="border border-gray-300 p-2">{user._id}</td>
                            <td className="border border-gray-300 p-2">{user.name}</td>
                            <td className="border border-gray-300 p-2">{user.email}</td>
                            <td className="border border-gray-300 p-2">{user.age}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

export default AdminDashboard;
