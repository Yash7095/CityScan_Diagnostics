import { NavLink, Route, Routes } from "react-router-dom";
import Dashboard from "./pages/Dashboard";
import Queues from "./pages/Queues";
import Register from "./pages/Register";
import Appointments from "./pages/Appointments";
import Resources from "./pages/Resources";
import Token from "./pages/Token";
import Scenarios from "./pages/Scenarios";

export default function App() {
  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">
          CityScan Diagnostics
          <span>Daily operations desk</span>
        </div>
        <nav className="nav">
          <NavLink to="/" end>Dashboard</NavLink>
          <NavLink to="/queues">Live Queues</NavLink>
          <NavLink to="/register">Registration</NavLink>
          <NavLink to="/appointments">Appointments</NavLink>
          <NavLink to="/resources">Resources</NavLink>
          <NavLink to="/token">Patient Token</NavLink>
          <NavLink to="/scenarios">Scenarios</NavLink>
        </nav>
      </aside>
      <main className="main">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/queues" element={<Queues />} />
          <Route path="/register" element={<Register />} />
          <Route path="/appointments" element={<Appointments />} />
          <Route path="/resources" element={<Resources />} />
          <Route path="/token" element={<Token />} />
          <Route path="/scenarios" element={<Scenarios />} />
        </Routes>
      </main>
    </div>
  );
}
