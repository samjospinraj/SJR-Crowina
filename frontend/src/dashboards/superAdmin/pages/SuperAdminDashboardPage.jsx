import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useSelector, useDispatch } from "react-redux";
import "bootstrap-icons/font/bootstrap-icons.css";

import {
  selectSuperAdmin,
  selectSuperAdminDisplayName,
  logoutSuperAdmin,
} from "../../../redux/super_admin/slices/superAdminAuthSlice";

/* =========================================================
   SJR CROWNIA
   SUPER ADMIN DASHBOARD
   FILE: src/pages/super-admin/dashboard/SuperAdminDashboardPage.jsx

   FEATURES:
   - Welcome Header with live date
   - Global Platform Stats
   - Quick Actions (Manage Admins, Audit Logs, etc.)
   - Recent Activity Feed
   - System Health Status
========================================================= */

const StatCard = ({ title, value, icon, trend, trendLabel, colorClass }) => (
  <div className="group relative overflow-hidden rounded-2xl border border-seller-border bg-white p-5 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-md animate-seller-fade-up">
    <div className={`absolute -right-6 -top-6 h-24 w-24 rounded-full opacity-10 transition-transform duration-500 group-hover:scale-150 ${colorClass}`} />
    <div className="relative z-10 flex items-start justify-between">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-seller-text-faint">{title}</p>
        <h3 className="mt-2 text-3xl font-bold text-seller-navy">{value}</h3>
        {trend && (
          <p className={`mt-2 flex items-center gap-1 text-xs font-medium ${trend > 0 ? "text-seller-success-600" : "text-seller-danger-600"}`}>
            <i className={`bi ${trend > 0 ? "bi-arrow-up-right" : "bi-arrow-down-right"}`} />
            {trend}% <span className="text-seller-text-faint font-normal">{trendLabel}</span>
          </p>
        )}
      </div>
      <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${colorClass} bg-opacity-10 text-opacity-100`}>
        <i className={`bi ${icon} text-lg`} />
      </div>
    </div>
  </div>
);

const QuickAction = ({ title, icon, link, colorClass }) => (
  <Link
    to={link}
    className="group flex items-center gap-4 rounded-xl border border-seller-border bg-white p-4 transition-all hover:border-seller-gold-300 hover:bg-seller-ivory hover:shadow-sm"
  >
    <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${colorClass} bg-opacity-10 text-opacity-100 transition-transform group-hover:scale-110`}>
      <i className={`bi ${icon} text-lg`} />
    </div>
    <div className="flex-1">
      <h4 className="text-sm font-semibold text-seller-navy">{title}</h4>
    </div>
    <i className="bi bi-chevron-right text-seller-text-faint transition-transform group-hover:translate-x-1" />
  </Link>
);

const SuperAdminDashboardPage = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const superAdmin = useSelector(selectSuperAdmin);
  const displayName = useSelector(selectSuperAdminDisplayName);
  
  const [currentTime, setCurrentTime] = useState(new Date());

  // Live clock
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);

  const handleLogout = async () => {
    await dispatch(logoutSuperAdmin()).unwrap();
    navigate("/super-admin/login", { replace: true });
  };

  const firstName = displayName ? displayName.split(" ")[0] : "Admin";

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-seller-cream p-4 sm:p-6 lg:p-8">
      
      {/* BACKGROUND ORBS */}
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute -left-[10%] -top-[10%] h-[30rem] w-[30rem] rounded-full bg-seller-gold-200/30 blur-[100px]" />
        <div className="absolute -bottom-[10%] -right-[10%] h-[20rem] w-[20rem] rounded-full bg-seller-navy/5 blur-[80px]" />
      </div>

      <div className="mx-auto max-w-7xl space-y-8">
        
        {/* HEADER */}
        <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between animate-seller-fade-up">
          <div>
            <div className="flex items-center gap-2">
              <span className="flex items-center gap-1.5 rounded-full bg-seller-gold-100 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-seller-gold-700">
                <i className="bi bi-shield-lock-fill" /> Super Admin
              </span>
              <span className="text-xs font-medium text-seller-text-faint">
                {currentTime.toLocaleDateString("en-US", { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
              </span>
            </div>
            <h1 className="mt-2 text-2xl font-bold text-seller-navy sm:text-3xl">
              Welcome back, {firstName}
            </h1>
            <p className="mt-1 text-sm text-seller-muted">
              Here is the platform overview for SJR Crownia.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold text-seller-navy">{superAdmin?.email}</p>
              <p className="text-xs text-seller-text-faint">Signed in securely</p>
            </div>
            <button
              onClick={handleLogout}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-seller-border bg-white text-seller-text-faint shadow-sm transition-all hover:bg-seller-danger-50 hover:text-seller-danger-600"
              title="Logout"
            >
              <i className="bi bi-box-arrow-right" />
            </button>
          </div>
        </header>

        {/* STATS GRID */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard title="Total Sellers" value="1,248" icon="bi-shop" trend={12} trendLabel="vs last month" colorClass="text-seller-navy bg-seller-navy" />
          <StatCard title="Active Products" value="8,432" icon="bi-box-seam" trend={5} trendLabel="vs last month" colorClass="text-seller-gold-600 bg-seller-gold-500" />
          <StatCard title="Pending Approvals" value="24" icon="bi-clock-history" trend={-2} trendLabel="vs last month" colorClass="text-seller-warning-600 bg-seller-warning-500" />
          <StatCard title="Platform Revenue" value="$142.5k" icon="bi-graph-up-arrow" trend={18} trendLabel="vs last month" colorClass="text-seller-success-600 bg-seller-success-500" />
        </div>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
          
          {/* LEFT COLUMN: QUICK ACTIONS & SYSTEM STATUS */}
          <div className="space-y-6 lg:col-span-1">
            
            {/* QUICK ACTIONS */}
            <section className="rounded-2xl border border-seller-border bg-white p-5 shadow-sm animate-seller-fade-up" style={{ animationDelay: "100ms" }}>
              <h2 className="mb-4 text-sm font-bold tracking-wide text-seller-navy uppercase">Quick Actions</h2>
              <div className="space-y-3">
                <QuickAction title="Manage Super Admins" icon="bi-person-gear" link="/super-admin/super-admins" colorClass="text-seller-navy bg-seller-navy" />
                <QuickAction title="View Audit Logs" icon="bi-journal-text" link="/super-admin/audit-log" colorClass="text-seller-gold-600 bg-seller-gold-500" />
                <QuickAction title="Platform Settings" icon="bi-gear" link="/super-admin/settings" colorClass="text-seller-text-secondary bg-seller-text-secondary" />
                <QuickAction title="Recovery Keys" icon="bi-key" link="/super-admin/recovery-keys" colorClass="text-seller-danger-600 bg-seller-danger-500" />
              </div>
            </section>

            {/* SYSTEM STATUS */}
            <section className="rounded-2xl border border-seller-border bg-white p-5 shadow-sm animate-seller-fade-up" style={{ animationDelay: "150ms" }}>
              <h2 className="mb-4 text-sm font-bold tracking-wide text-seller-navy uppercase">System Status</h2>
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-seller-muted">API Gateway</span>
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-seller-success-600">
                    <span className="relative flex h-2 w-2">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-seller-success-400 opacity-75" />
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-seller-success-500" />
                    </span>
                    Operational
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-seller-muted">Database</span>
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-seller-success-600">
                    <span className="relative flex h-2 w-2">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-seller-success-400 opacity-75" />
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-seller-success-500" />
                    </span>
                    Operational
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-seller-muted">Email Service</span>
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-seller-warning-600">
                    <span className="h-2 w-2 rounded-full bg-seller-warning-500" />
                    Degraded
                  </span>
                </div>
              </div>
            </section>

          </div>

          {/* RIGHT COLUMN: RECENT ACTIVITY */}
          <div className="lg:col-span-2">
            <section className="flex h-full flex-col rounded-2xl border border-seller-border bg-white p-5 shadow-sm animate-seller-fade-up" style={{ animationDelay: "200ms" }}>
              <div className="mb-5 flex items-center justify-between">
                <h2 className="text-sm font-bold tracking-wide text-seller-navy uppercase">Recent Activity</h2>
                <Link to="/super-admin/audit-log" className="text-xs font-semibold text-seller-gold-600 hover:underline">
                  View All
                </Link>
              </div>
              
              <div className="relative flex-1">
                {/* Timeline Line */}
                <div className="absolute bottom-0 left-[19px] top-0 w-px bg-seller-border-light" />
                
                <div className="space-y-6">
                  {[
                    { title: "New Seller Registered", desc: "TechNova Store joined the platform.", time: "10 mins ago", icon: "bi-shop", color: "text-seller-navy bg-seller-navy" },
                    { title: "Recovery Key Rotated", desc: "Super Admin 'Root Admin' rotated their recovery key.", time: "1 hour ago", icon: "bi-key", color: "text-seller-gold-600 bg-seller-gold-500" },
                    { title: "High Volume Alert", desc: "Traffic exceeded 10,000 requests/min.", time: "3 hours ago", icon: "bi-exclamation-triangle", color: "text-seller-danger-600 bg-seller-danger-500" },
                    { title: "New Super Admin Created", desc: "User 'admin@sjrcrownia.com' was granted access.", time: "5 hours ago", icon: "bi-person-plus", color: "text-seller-success-600 bg-seller-success-500" },
                  ].map((activity, idx) => (
                    <div key={idx} className="relative flex gap-4">
                      <div className={`relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-4 border-white ${activity.color} bg-opacity-10 text-opacity-100 shadow-sm`}>
                        <i className={`bi ${activity.icon} text-sm`} />
                      </div>
                      <div className="flex flex-1 flex-col pt-1">
                        <div className="flex items-center justify-between">
                          <h4 className="text-sm font-semibold text-seller-navy">{activity.title}</h4>
                          <span className="text-xs text-seller-text-faint">{activity.time}</span>
                        </div>
                        <p className="mt-1 text-xs text-seller-muted">{activity.desc}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          </div>

        </div>
      </div>
    </div>
  );
};

export default SuperAdminDashboardPage;