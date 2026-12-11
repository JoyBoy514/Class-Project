import { Link, useLocation, useNavigate } from "react-router-dom";
import { jwtDecode } from "jwt-decode";
import { clearAuthStorage, getStoredToken, getStoredUser } from "./api";

export function getAuthSession() {
  const token = getStoredToken();
  const storedUser = getStoredUser();
  if (!token) return { isAuthenticated: false, user: null, role: null, isAdmin: false };
  try {
    const decoded = jwtDecode(token);
    const role = decoded?.role || storedUser?.role || "user";
    return {
      isAuthenticated: true,
      user: {
        id: decoded?.id || storedUser?.id || storedUser?._id,
        name: storedUser?.name || "User",
        email: storedUser?.email || "",
        role,
      },
      role,
      isAdmin: role === "admin",
      isManager: role === "admin" || role === "manager",
    };
  } catch {
    return { isAuthenticated: false, user: null, role: null, isAdmin: false, isManager: false };
  }
}

const NAV_ITEMS = [
  { to: "/dashboard", label: "Dashboard" },
  { to: "/project", label: "Project" },
  { to: "/task", label: "Task" },
  { to: "/client", label: "Client" },
  { to: "/calendar", label: "Calendar" },
  { to: "/team", label: "Team" },
  { to: "/settings", label: "Settings" },
];

export default function AppNav() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isAdmin } = getAuthSession();

  function handleLogout() {
    clearAuthStorage();
    navigate("/", { replace: true });
  }

  return (
    <nav className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-xl bg-white p-4 shadow">
      <div className="flex flex-wrap items-center gap-4">
        {NAV_ITEMS.map((item) => {
          const isActive =
            location.pathname === item.to ||
            location.pathname.startsWith(`${item.to}/`);
          return (
            <Link
              key={item.to}
              to={item.to}
              className={
                isActive
                  ? "font-semibold text-blue-600"
                  : "text-slate-700 hover:text-blue-600 transition"
              }
            >
              {item.label}
            </Link>
          );
        })}
        {isAdmin && (
          <Link
            to="/admin/dashboard"
            className="font-semibold text-amber-700 hover:underline"
          >
            Admin Panel
          </Link>
        )}
      </div>

      <div className="flex items-center gap-3">
        {user && (
          <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            {user.name}
            <span className="text-slate-400">({user.role})</span>
          </span>
        )}
        <button
          type="button"
          onClick={handleLogout}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 transition"
        >
          Logout
        </button>
      </div>
    </nav>
  );
}
