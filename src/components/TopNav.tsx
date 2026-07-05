import React, { useState } from 'react';
import {
  BarChart3,
  Calendar,
  Check,
  Clock,
  Landmark,
  ListTodo,
  LogOut,
  Receipt,
  Search,
  Settings,
  User
} from 'lucide-react';

export type AppRoute = 'calendar' | 'tasks' | 'hours' | 'expenses' | 'reports' | 'cashflow';

interface TopNavProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  activeRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  onOpenSettings: () => void;
  usingLiveData: boolean;
  sheetError: string | null;
  propertyName: string;
}

const NAV_ITEMS: { route: AppRoute; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { route: 'calendar', label: 'Calendar', icon: Calendar },
  { route: 'tasks', label: 'Tasks', icon: ListTodo },
  { route: 'hours', label: 'Hours', icon: Clock },
  { route: 'expenses', label: 'Expenses', icon: Receipt },
  { route: 'reports', label: 'Reports', icon: BarChart3 },
  { route: 'cashflow', label: 'Cashflow', icon: Landmark }
];

export default function TopNav({
  searchQuery,
  onSearchChange,
  activeRoute,
  onNavigate,
  onOpenSettings,
  usingLiveData,
  sheetError,
  propertyName
}: TopNavProps) {
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);

  return (
    <header className="relative flex-shrink-0 bg-[#1a1d2e] px-3 sm:px-5 py-2 min-h-[52px] flex flex-wrap justify-between items-center gap-2 z-30 shadow-md border-b border-[#252a48]">
      {/* Left Identity Group */}
      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1 md:flex-none">
        <div className="w-[30px] h-[30px] bg-[#4263eb] rounded-[7px] flex items-center justify-center flex-shrink-0 text-[15px] shadow-sm transform hover:scale-105 transition-transform">
          🏠
        </div>
        <div className="min-w-0">
          <div className="text-white text-sm sm:text-[15px] font-bold leading-tight select-none flex items-center gap-2">
            <span className="truncate">STR Command Center</span>
            
            {/* Live Sheets vs Offline Indicator */}
            {usingLiveData ? (
              <span className="text-[9px] font-black tracking-wide uppercase px-1.5 py-0.5 rounded-full bg-[#e0f0e8] text-[#2d7e5c] border border-[#2d7e5c]/20 flex items-center gap-1 shrink-0" title="Connected to Google Sheets API live">
                <span className="w-1.5 h-1.5 rounded-full bg-[#2d7e5c] animate-pulse"></span>
                <span className="hidden min-[390px]:inline">Sheets Live</span>
              </span>
            ) : (
              <span 
                className="text-[9px] font-black tracking-wide uppercase px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 flex items-center gap-1 shrink-0" 
                title={sheetError ? `Google Sheet unavailable: ${sheetError}` : "Google Sheets connection is not active."}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                <span className="hidden min-[390px]:inline">Sheet Offline</span>
              </span>
            )}
          </div>
          <div className="hidden sm:block text-[#5b6696] text-[11px] font-medium leading-[1.2] mt-0.5">
            {propertyName} · Airbnb · VRBO · Manual
          </div>
        </div>
      </div>

      {/* Middle/Right Quick-Access Group */}
      <div className="flex flex-wrap justify-end gap-2 items-center min-w-0 flex-1 md:flex-none">
        <nav className="order-3 basis-full md:order-none md:basis-auto flex items-center gap-1 bg-[#252a48] border border-[#363c6a] rounded-lg p-0.5 shadow-inner overflow-x-auto max-w-full" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeRoute === item.route;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => onNavigate(item.route)}
                className={`h-7 px-2 rounded-md flex items-center gap-1.5 text-[11px] font-bold transition-all active:scale-95 cursor-pointer shrink-0 ${
                  isActive
                    ? 'bg-[#4263eb] text-white shadow-sm'
                    : 'text-[#8899cc] hover:text-white hover:bg-[#30375e]'
                }`}
                title={item.label}
                aria-current={isActive ? 'page' : undefined}
              >
                <Icon className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Real-time search query box */}
        <div className="hidden lg:flex relative bg-[#252a48] border border-[#363c6a] rounded-lg items-center gap-2 px-3 py-1.5 w-[240px] focus-within:border-[#4263eb] focus-within:ring-1 focus-within:ring-[#4263eb] transition-all">
          <Search className="text-[#5b6696] w-4 h-4 flex-shrink-0" />
          <input
            type="text"
            className="bg-transparent border-none text-white text-xs outline-none placeholder-[#5b6696] w-full"
            placeholder="Search guest or code..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
          />
          {searchQuery && (
            <button
              onClick={() => onSearchChange('')}
              className="text-[#5b6696] hover:text-white text-xs px-1"
            >
              ×
            </button>
          )}
        </div>

        {/* Global Settings Trigger */}
        <button
          onClick={onOpenSettings}
          className="w-8 h-8 bg-[#252a48] border border-[#363c6a] hover:border-[#4263eb] rounded-lg flex items-center justify-center cursor-pointer text-[#8899cc] hover:text-white active:scale-95 transition-all"
          title="Settings & Properties"
        >
          <Settings className="w-4 h-4" />
        </button>

        {/* User Profile avatar dropdown */}
        <div className="relative">
          <button
            onClick={() => setProfileDropdownOpen(!profileDropdownOpen)}
            className="w-8 h-8 bg-[#4263eb] hover:bg-[#5c7cfa] rounded-full flex items-center justify-center cursor-pointer text-white text-xs font-bold ring-2 ring-transparent hover:ring-[#4263eb]/30 transition-all select-none"
            title="User Account"
          >
            U
          </button>

          {profileDropdownOpen && (
            <>
              {/* Overlay background to dismiss */}
              <div 
                className="fixed inset-0 z-40" 
                onClick={() => setProfileDropdownOpen(false)}
              />
              <div className="absolute right-0 mt-2 w-56 bg-white rounded-lg shadow-xl border border-[#eef0f8] py-2 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
                <div className="px-4 py-2 border-b border-[#eef0f8] mb-1">
                  <p className="text-xs text-[#8a90a6]">Connection</p>
                  <p className="text-sm font-semibold text-[#1a1a2e] truncate">Turnover-ready Sheet access</p>
                  <p className="text-[11px] text-[#8a90a6] truncate">{usingLiveData ? 'Connected' : 'Not connected'}</p>
                </div>
                
                <div className="px-4 py-1.5 text-xs text-[#8a90a6] font-medium uppercase tracking-wider">
                  Active Property
                </div>
                <div className="px-2 py-1">
                  <div className="flex items-center justify-between px-2 py-1.5 bg-[#f5fef9] text-[#2d7e5c] text-xs font-medium rounded-md mx-1">
                    <span className="truncate">{propertyName}</span>
                    <Check className="w-3.5 h-3.5" />
                  </div>
                </div>

                <div className="h-px bg-[#eef0f8] my-1" />

                <button
                  type="button"
                  onClick={() => {
                    setProfileDropdownOpen(false);
                    onOpenSettings();
                  }}
                  className="flex items-center gap-2.5 w-full text-left px-4 py-2 text-xs text-[#1a1a2e] hover:bg-[#f8f9ff] transition-colors"
                >
                  <User className="w-3.5 h-3.5 text-[#8a90a6]" />
                  <span>Connection Settings</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setProfileDropdownOpen(false);
                    onOpenSettings();
                  }}
                  className="flex items-center gap-2.5 w-full text-left px-4 py-2 text-xs text-[#ff6b6b] hover:bg-[#fff5f5] transition-colors font-medium border-t border-[#eef0f8]/60 mt-1"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Disconnect Sheet</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
