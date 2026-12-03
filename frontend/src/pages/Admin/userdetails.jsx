function AdminDetails() {
   const [userData, setUserData] = useState([]);

    useEffect(() => {

        const getdata = async () => {
        try {
            const token=localStorage.getItem("token")
        const response = await API.get("/api/users/getuserbyId",{
            headers:{
                Authorization:`Bearer $(token)`
            }
        });
        
         if(response.data.success === true){
            setUserData(response.data.data);
        }
        else{
            console.log(response.data.message)
        }
    }catch(error){
        console.error(error.response.data)
       
    }

    }
        getdata()
    },[]);

    return ( 
        <div>
            <h1>Admin Dashboard</h1>
            <thead>
                <th>S.no</th>
                <th>user</th>
                <th>name</th>
                <th>email</th>
                <th>age</th>
            </thead>

            <tbody>
                {userData.map((user, index) => (
                    <tr key={user._id}>
                        <td>{index + 1}</td>
                        <td>{user._id}</td>
                        <td>{user.name}</td>
                        <td>{user.email}</td>
                        <td>{user.age}</td>
                    </tr>
                ))}
            </tbody>
            </div>
     );
}

export default AdminDetails;