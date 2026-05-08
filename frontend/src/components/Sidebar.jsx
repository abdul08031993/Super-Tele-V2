import { NavLink } from 'react-router-dom';
import { LayoutDashboard, Users, Send, Search, UserPlus, MessageCircle } from 'lucide-react';

const navItems = [
  { to: '/', icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/accounts', icon: Users, label: 'Accounts' },
  { to: '/blast', icon: Send, label: 'Blast Message' },
  { to: '/scraper', icon: Search, label: 'Scraper' },
  { to: '/inviter', icon: UserPlus, label: 'Auto Invite' },
  { to: '/monitor', icon: MessageCircle, label: 'Chat Monitor' },
];

export default function Sidebar() {
  return (
    <div className="sidebar">
      <div className="sidebar-logo">
        <h1>SuperTele</h1>
        <span>Telegram Automation</span>
      </div>
      <nav className="sidebar-nav">
        {navItems.map(({ to, icon: Icon, label }) => (
          <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => isActive ? 'active' : ''}>
            <Icon size={20} />
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="sidebar-footer">
        <p>SuperTele v1.0</p>
      </div>
    </div>
  );
}
