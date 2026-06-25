import React, { useState } from 'react';
import { X, Calendar, User, Users, PawPrint, Info, Plus } from 'lucide-react';
import { Booking } from '../types';

interface AddBookingModalProps {
  onClose: () => void;
  onAdd: (booking: Booking) => void;
}

export default function AddBookingModal({ onClose, onAdd }: AddBookingModalProps) {
  const [guest, setGuest] = useState('');
  const [start, setStart] = useState('2026-06-21');
  const [end, setEnd] = useState('2026-06-24');
  const [source, setSource] = useState<'airbnb' | 'vrbo' | 'manual' | 'blocked'>('airbnb');
  const [guests, setGuests] = useState(2);
  const [pets, setPets] = useState(0);
  const [notes, setNotes] = useState('');
  const [pricePerNight, setPricePerNight] = useState(165);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!guest.trim()) {
      alert('Please fill out the Guest Name / Block Reason.');
      return;
    }

    const startD = new Date(start);
    const endD = new Date(end);
    if (endD <= startD) {
      alert('Checkout date must be after check-in date.');
      return;
    }

    const newBooking: Booking = {
      id: Math.random().toString(36).substr(2, 9),
      guest: guest.trim(),
      start,
      end,
      source,
      guests: source === 'blocked' ? 0 : guests,
      pets: source === 'blocked' ? 0 : pets,
      notes: notes.trim(),
      status: source === 'manual' ? 'pending' : 'confirmed',
      pricePerNight: source === 'blocked' ? 0 : pricePerNight
    };

    onAdd(newBooking);
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
      <div 
        className="bg-white rounded-xl shadow-2xl border border-[#eef0f8] w-full max-w-lg overflow-hidden animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#1a1d2e] text-white px-6 py-4 flex justify-between items-center">
          <div className="flex items-center gap-2">
            <Calendar className="w-5 h-5 text-[#4263eb]" />
            <h2 className="text-sm font-bold tracking-tight uppercase">Add New Booking / Block Period</h2>
          </div>
          <button onClick={onClose} className="text-[#8a90a6] hover:text-white cursor-pointer p-1">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 flex flex-col gap-4">
          {/* Channel Selector */}
          <div>
            <label className="block text-xs font-bold text-[#1a1a2e] uppercase tracking-wider mb-2">Booking Source / Channel</label>
            <div className="grid grid-cols-4 gap-2">
              {[
                { key: 'airbnb', label: 'Airbnb', colorBg: 'bg-[#fff5f5]', border: 'border-[#ff6b6b]', text: 'text-[#ff6b6b]' },
                { key: 'vrbo', label: 'VRBO', colorBg: 'bg-[#f0f4ff]', border: 'border-[#5c7cfa]', text: 'text-[#5c7cfa]' },
                { key: 'manual', label: 'Manual', colorBg: 'bg-[#fffbf0]', border: 'border-[#e8c97a]', text: 'text-[#c47a3a]' },
                { key: 'blocked', label: 'Blocked', colorBg: 'bg-gray-100', border: 'border-gray-300', text: 'text-gray-600' }
              ].map((src) => {
                const isSelected = source === src.key;
                return (
                  <button
                    key={src.key}
                    type="button"
                    onClick={() => {
                      setSource(src.key as any);
                      if (src.key === 'blocked') {
                        setGuest('Maintenance Block');
                        setPricePerNight(0);
                      } else if (guest === 'Maintenance Block') {
                        setGuest('');
                        setPricePerNight(165);
                      }
                    }}
                    className={`p-2.5 rounded-lg border-2 text-xs font-bold flex flex-col items-center justify-center gap-1 cursor-pointer transition-all ${
                      isSelected 
                        ? `${src.colorBg} ${src.border} ${src.text} scale-102 ring-2 ring-offset-1 ring-[#4263eb]/20` 
                        : 'border-gray-200 bg-white text-[#8a90a6] hover:text-[#1a1a2e] hover:bg-gray-50'
                    }`}
                  >
                    <span className="leading-none">{src.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Guest Name */}
          <div>
            <label className="block text-xs font-bold text-[#1a1a2e] uppercase tracking-wider mb-1.5">
              {source === 'blocked' ? 'Block Reason / Action Title' : 'Primary Guest Name'}
            </label>
            <div className="relative">
              <User className="absolute left-3 top-2.5 text-[#8a90a6] w-4 h-4" />
              <input
                type="text"
                className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-lg text-xs outline-none focus:border-[#4263eb] text-[#1a1a2e] font-semibold"
                placeholder={source === 'blocked' ? 'HVAC Maintenance, Owner Stay, Carpet Cleaning...' : 'e.g. Sandra Bullock'}
                value={guest}
                onChange={(e) => setGuest(e.target.value)}
                required
              />
            </div>
          </div>

          {/* Dates Selection */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#1a1a2e] uppercase tracking-wider mb-1.5">Check-In Date</label>
              <input
                type="date"
                className="w-full p-2 border border-gray-200 rounded-lg text-xs outline-none focus:border-[#4263eb] font-semibold font-mono text-[#1a1a2e]"
                value={start}
                onChange={(e) => setStart(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#1a1a2e] uppercase tracking-wider mb-1.5">Checkout Date</label>
              <input
                type="date"
                className="w-full p-2 border border-gray-200 rounded-lg text-xs outline-none focus:border-[#4263eb] font-semibold font-mono text-[#1a1a2e]"
                value={end}
                onChange={(e) => setEnd(e.target.value)}
                required
              />
            </div>
          </div>

          {/* Multi-count fields (only shown if not blocked) */}
          {source !== 'blocked' && (
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#1a1a2e] uppercase tracking-wider mb-1.5">Guests Count</label>
                <div className="relative">
                  <Users className="absolute left-2.5 top-2.5 text-[#8a90a6] w-3.5 h-3.5" />
                  <input
                    type="number"
                    min="1"
                    max="12"
                    className="w-full pl-8 pr-2 py-2 border border-gray-200 rounded-lg text-xs outline-none focus:border-[#4263eb] text-[#1a1a2e] font-semibold"
                    value={guests}
                    onChange={(e) => setGuests(parseInt(e.target.value) || 1)}
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#1a1a2e] uppercase tracking-wider mb-1.5">Pets Count</label>
                <div className="relative">
                  <PawPrint className="absolute left-2.5 top-2.5 text-[#8a90a6] w-3.5 h-3.5" />
                  <input
                    type="number"
                    min="0"
                    max="5"
                    className="w-full pl-8 pr-2 py-2 border border-gray-200 rounded-lg text-xs outline-none focus:border-[#4263eb] text-[#1a1a2e] font-semibold"
                    value={pets}
                    onChange={(e) => setPets(parseInt(e.target.value) || 0)}
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#1a1a2e] uppercase tracking-wider mb-1.5">Rate per Night</label>
                <div className="relative">
                  <span className="absolute left-2.5 top-2.5 text-[#8a90a6] text-xs font-bold">$</span>
                  <input
                    type="number"
                    min="0"
                    className="w-full pl-6 pr-2 py-2 border border-gray-200 rounded-lg text-xs outline-none focus:border-[#4263eb] text-[#1a1a2e] font-semibold"
                    value={pricePerNight}
                    onChange={(e) => setPricePerNight(parseInt(e.target.value) || 0)}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Notes */}
          <div>
            <label className="block text-xs font-bold text-[#1a1a2e] uppercase tracking-wider mb-1.1">Reservation Notes / Instructions</label>
            <textarea
              className="w-full p-2.5 border border-gray-200 rounded-lg text-xs outline-none focus:border-[#4263eb] text-[#1a1a2e] font-medium"
              rows={2}
              placeholder="Add key codes, check-in instructions, cleaning requirements, or specific comments..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <div className="flex gap-1.5 items-center bg-[#f7f8ff] p-2.5 rounded-lg border border-[#e4e8f5]">
            <Info className="w-4 h-4 text-[#4263eb] flex-shrink-0" />
            <span className="text-[10px] text-[#7080b0] font-medium">
              Checkout date is NOT counted as occupied overnight. Block/stay ends morning of {end}.
            </span>
          </div>

          {/* Actions */}
          <div className="flex gap-3 justify-end pt-2 border-t border-[#eef0f8]">
            <button
              type="button"
              className="px-4 py-2 border border-gray-200 text-xs text-[#8a90a6] uppercase tracking-wide font-bold hover:bg-gray-50 rounded-lg duration-100 cursor-pointer"
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-[#4263eb] hover:bg-[#3b5bdb] text-xs text-white uppercase tracking-wide font-bold rounded-lg flex items-center gap-1 justify-center cursor-pointer shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>Confirm Stay</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
