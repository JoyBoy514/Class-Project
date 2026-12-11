import { BrowserRouter, Routes, Route } from "react-router-dom";
import Login from "./pages/login";
import Project from "../src/pages/project";
import ProjectDetails from "./pages/projectDetails";
import Task from "../src/pages/task";
import Calendar from "./pages/calendar";
import Client from "./pages/client";
import Settings from "./pages/settings";
import Dashboard from "./pages/dashboard";
import Team from "./pages/team";
import TeamDetails from "./pages/teamDetails";
import Register from "./pages/register";
import Admin from "./pages/Admin/adminlayout";
import AdminDashboard from "./pages/Admin/dashboard";
import AdminSettings from "./pages/Admin/settings";
import AdminDetails from "./pages/Admin/userdetails";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Login />} />
        <Route path="/project" element={<Project />} />
        <Route path="/project/:id" element={<ProjectDetails />} />
        <Route path="/task" element={<Task />} />
        <Route path="/client" element={<Client />} />
        <Route path="/calendar" element={<Calendar />} />
        <Route path="/team" element={<Team />} />
        <Route path="/team/:id" element={<TeamDetails />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/register" element={<Register />} />
        <Route path="/admin" element={<Admin />}>
          <Route path="dashboard" element={<AdminDashboard />} />
          <Route path="settings" element={<AdminSettings />} />
          <Route path="userdetails" element={<AdminDetails />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;
