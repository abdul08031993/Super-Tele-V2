import { Routes, Route } from 'react-router-dom';
import Sidebar from './components/Sidebar.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Accounts from './pages/Accounts.jsx';
import Blast from './pages/Blast.jsx';
import Scraper from './pages/Scraper.jsx';
import Inviter from './pages/Inviter.jsx';
import Monitor from './pages/Monitor.jsx';

export default function App() {
  return (
    <div className="app-layout">
      <Sidebar />
      <div className="main-content">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/accounts" element={<Accounts />} />
          <Route path="/blast" element={<Blast />} />
          <Route path="/scraper" element={<Scraper />} />
          <Route path="/inviter" element={<Inviter />} />
          <Route path="/monitor" element={<Monitor />} />
        </Routes>
      </div>
    </div>
  );
}
