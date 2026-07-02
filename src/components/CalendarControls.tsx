import React from 'react';
import { Calendar as CalendarIcon, List, RefreshCw, Plus } from 'lucide-react';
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
  onTodayClick: () => void;
}

export default function CalendarControls({
  activeTab,
  onTabChange,
  viewFormat,
  onViewFormatChange,
  onRefreshClick,
  onAddBookingClick,
  isRefreshing,
  canCreateBookings,
  onTodayClick
}: CalendarControlsProps) {

  const tabs: { key: ChannelFilter; label: string; bgClass: string }[] = [
    { key: 'all', label: 'All Channels', bgClass: 'bg-[#4263eb]' },
    { key: 'airbnb', label: 'Airbnb', bgClass: 'bg-[#ff6b6b]' },
    { key: 'vrbo', label: 'VRBO', bgClass: 'bg-[#5c7cfa]' },
    { key: 'manual', label: 'Manual/Direct', bgClass: 'bg-[#e8c97a]' }
  ];

  return (
    <div className="flex-shrink-0 bg-white border-b border-[#eef0f8] px-2 sm:px-5 py-2 sm:py-0 sm:min-h-11 flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-2 z-20 overflow-hidden">
      {/* Platform Filter Tabs Segmented Control */}
      <div className="grid grid-cols-4 bg-[#f0f2f8] rounded-full p-0.5 select-none transition-all shadow-sm flex-shrink-0">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => onTabChange(tab.key)}
                className={`px-2 sm:px-4 py-1 rounded-full text-[11px] sm:text-xs font-semibold cursor-pointer transition-all duration-150 min-w-0 truncate ${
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

      {/* Right side operations */}
      <div className="flex gap-2 sm:gap-4 items-center flex-shrink-0 overflow-hidden">
        {viewFormat === 'calendar' && (
          <button
            type="button"
            onClick={onTodayClick}
            className="flex items-center gap-1.5 px-3 py-1.5 border border-[#e4e7f5] hover:bg-[#f8f9ff] text-[#4263eb] active:scale-95 duration-100 rounded-lg text-xs font-bold transition-all cursor-pointer shrink-0"
            title="Navigate to Today's week"
          >
            Today
          </button>
        )}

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

        <button
          onClick={onAddBookingClick}
          disabled={!canCreateBookings}
          className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-[#1a1d2e] hover:bg-[#252a48] disabled:opacity-50 disabled:cursor-not-allowed active:scale-95 duration-100 text-white rounded-lg text-xs font-bold shadow-sm transition-all cursor-pointer shrink-0"
          title={canCreateBookings ? 'Create a direct booking only' : 'Reconnect Google Sheets to add direct bookings'}
          aria-label="Add Direct Booking"
        >
          <Plus className="w-4 h-4" />
          <span className="hidden sm:inline">Add Direct Booking</span>
        </button>

        {/* Primary CTA: refresh Sheet data */}
        <button
          onClick={onRefreshClick}
          disabled={isRefreshing}
          className="flex items-center gap-1.5 px-2.5 sm:px-4 py-1.5 bg-[#4263eb] hover:bg-[#3b5bdb] disabled:opacity-60 disabled:cursor-wait active:scale-95 duration-100 text-white rounded-lg text-xs font-bold shadow-sm transition-all cursor-pointer shrink-0"
          aria-label="Refresh"
        >
          <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
          <span className="hidden sm:inline">Refresh</span>
        </button>
      </div>
    </div>
  );
}
