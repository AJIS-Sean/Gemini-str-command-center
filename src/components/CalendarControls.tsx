import React from 'react';
import { Calendar as CalendarIcon, List, RefreshCw, Lock, Plus } from 'lucide-react';
import { ChannelFilter } from '../types';

interface CalendarControlsProps {
  activeTab: ChannelFilter;
  onTabChange: (tab: ChannelFilter) => void;
  viewFormat: 'calendar' | 'list';
  onViewFormatChange: (view: 'calendar' | 'list') => void;
  onRefreshClick: () => void;
  onAddBookingClick: () => void;
  isRefreshing: boolean;
  readOnly: boolean;
  canCreateBookings: boolean;
}

export default function CalendarControls({
  activeTab,
  onTabChange,
  viewFormat,
  onViewFormatChange,
  onRefreshClick,
  onAddBookingClick,
  isRefreshing,
  readOnly,
  canCreateBookings
}: CalendarControlsProps) {

  const tabs: { key: ChannelFilter; label: string; bgClass: string }[] = [
    { key: 'all', label: 'All Channels', bgClass: 'bg-[#4263eb]' },
    { key: 'airbnb', label: 'Airbnb', bgClass: 'bg-[#ff6b6b]' },
    { key: 'vrbo', label: 'VRBO', bgClass: 'bg-[#5c7cfa]' },
    { key: 'manual', label: 'Manual/Direct', bgClass: 'bg-[#e8c97a]' }
  ];

  return (
    <div className="flex-shrink-0 bg-white border-b border-[#eef0f8] px-5 min-h-11 flex justify-between items-center gap-2.5 z-20 overflow-x-auto">
      {/* Platform Filter Tabs Segmented Control */}
      <div className="flex bg-[#f0f2f8] rounded-full p-0.5 select-none transition-all shadow-sm flex-shrink-0">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => onTabChange(tab.key)}
              className={`px-3 sm:px-4 py-1 rounded-full text-xs font-semibold cursor-pointer transition-all duration-150 ${
                isActive
                  ? 'bg-[#4263eb] text-white shadow-sm font-bold'
                  : 'text-[#8a90a6] hover:text-[#1a1a2e] bg-transparent'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Right side operations and navigation hint */}
      <div className="flex gap-4 items-center flex-shrink-0">
        {/* Helper Hint */}
        <span className="hidden lg:inline-flex items-center gap-1.5 text-xs text-[#8a90a6] font-medium tracking-tight animate-pulse">
          Scroll to view future weeks <span className="inline-block translate-x-0.5">→</span>
        </span>

        {/* Calendar vs List format toggle */}
        <div className="flex bg-[#f0f2f8] rounded-full p-0.5 shadow-inner">
          <button
            onClick={() => onViewFormatChange('calendar')}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold cursor-pointer transition-all ${
              viewFormat === 'calendar'
                ? 'bg-white text-[#1a1a2e] shadow-sm font-bold'
                : 'text-[#8a90a6] hover:text-[#1a1a2e]'
            }`}
          >
            <CalendarIcon className="w-3.5 h-3.5" />
            <span>Cal</span>
          </button>
          <button
            onClick={() => onViewFormatChange('list')}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold cursor-pointer transition-all ${
              viewFormat === 'list'
                ? 'bg-white text-[#1a1a2e] shadow-sm font-bold'
                : 'text-[#8a90a6] hover:text-[#1a1a2e]'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            <span>List</span>
          </button>
        </div>

        {readOnly && (
          <span className="hidden md:inline-flex items-center gap-1.5 text-[10px] text-[#7080b0] font-bold uppercase tracking-wider bg-[#f7f8ff] border border-[#e4e8f5] px-2.5 py-1 rounded-full">
            <Lock className="w-3 h-3" />
            Direct bookings only
          </span>
        )}

        <button
          onClick={onAddBookingClick}
          disabled={!canCreateBookings}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-[#1a1d2e] hover:bg-[#252a48] disabled:opacity-50 disabled:cursor-not-allowed active:scale-95 duration-100 text-white rounded-lg text-xs font-bold shadow-sm transition-all cursor-pointer"
          title={canCreateBookings ? 'Create a direct booking only' : 'Reconnect Google Sheets to add direct bookings'}
        >
          <Plus className="w-4 h-4" />
          <span>Add Direct Booking</span>
        </button>

        {/* Primary CTA: refresh Sheet data */}
        <button
          onClick={onRefreshClick}
          disabled={isRefreshing}
          className="flex items-center gap-1.5 px-4 py-1.5 bg-[#4263eb] hover:bg-[#3b5bdb] disabled:opacity-60 disabled:cursor-wait active:scale-95 duration-100 text-white rounded-lg text-xs font-bold shadow-sm transition-all cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>
    </div>
  );
}
