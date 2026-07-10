import React, { useState, useEffect } from 'react';
import { X, Settings, Home, Database, RefreshCw, Key, LogOut, CheckCircle2, ShieldAlert, AlertTriangle, Target } from 'lucide-react';
import { SheetSettings, SheetWarning } from '../types';

interface SettingsModalProps {
  onClose: () => void;
  settings: SheetSettings;
  warnings: SheetWarning[];
  loadedAt: string | null;
  onRefresh: () => void;
}

export const DEFAULT_TARGETS = {
  occupancy: 70, // 70%
  adr: 180, // $180
  revpar: 120, // $120
  bookedNights: 20, // 20 nights
  netMargin: 35, // 35%
  revenue: 5000 // $5,000
};

export default function SettingsModal({ onClose, settings, warnings, loadedAt, onRefresh }: SettingsModalProps) {
  const [authStatus, setAuthStatus] = useState<any>(null);
  const [isVerifying, setIsVerifying] = useState(true);
  const [isSyncingTurnovers, setIsSyncingTurnovers] = useState(false);
  const [turnoverSyncMessage, setTurnoverSyncMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [kpiTargets, setKpiTargets] = useState(() => {
    try {
      const saved = localStorage.getItem('str_command_center_kpi_targets');
      if (saved) {
        return { ...DEFAULT_TARGETS, ...JSON.parse(saved) };
      }
    } catch (e) {
      console.warn("Failed to parse KPI targets from localStorage", e);
    }
    return DEFAULT_TARGETS;
  });

  const [saveSuccess, setSaveSuccess] = useState(false);

  const handleSaveTargets = () => {
    try {
      localStorage.setItem('str_command_center_kpi_targets', JSON.stringify(kpiTargets));
      setSaveSuccess(true);
      window.setTimeout(() => setSaveSuccess(false), 3000);
      onRefresh(); // Trigger global update to refresh KPI cards immediately
    } catch (e) {
      console.error("Failed to save targets to localStorage", e);
    }
  };

  const fetchAuthStatus = async () => {
    setIsVerifying(true);
    try {
      const res = await fetch("/api/auth/status");
      if (res.ok) {
        const data = await res.json();
        setAuthStatus(data);
      }
    } catch (err) {
      console.warn("Failed to check Google Sheets auth status:", err);
    } finally {
      setIsVerifying(false);
    }
  };

  useEffect(() => {
    fetchAuthStatus();
  }, []);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const origin = event.origin;
      if (!origin.endsWith('.run.app') && !origin.includes('localhost')) return;
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        fetchAuthStatus();
        onRefresh();
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [onRefresh]);

  const handleConnectGoogleOAuth = async () => {
    try {
      const res = await fetch("/api/auth/url");
      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || "Failed to fetch Google OAuth URL.");
      }
      const { url } = await res.json();
      const width = 600;
      const height = 700;
      const left = window.screenX + (window.innerWidth - width) / 2;
      const top = window.screenY + (window.innerHeight - height) / 2;
      const popup = window.open(url, "google_oauth_popup", `width=${width},height=${height},left=${left},top=${top},scrollbars=yes,status=yes`);
      if (!popup) alert("Please allow popups for this site to connect Google Sheets.");
    } catch (error: any) {
      alert(error.message || "Could not launch Google OAuth login.");
    }
  };

  const handleDisconnectGoogleOAuth = async () => {
    if (!confirm("Disconnect Google Sheets access? Reservation data and turnover checklist updates will be unavailable until reconnected.")) return;
    try {
      const res = await fetch("/api/auth/disconnect", { method: "POST" });
      if (res.ok) {
        await fetchAuthStatus();
        onRefresh();
      }
    } catch (error) {
      console.error("Disconnect error:", error);
    }
  };

  const handleSyncTurnovers = async () => {
    setIsSyncingTurnovers(true);
    setTurnoverSyncMessage(null);
    try {
      const res = await fetch("/api/turnovers/sync", { method: "POST" });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "Could not sync Turnovers from Bookings.");
      }
      const duplicateText = data.duplicates?.length ? ` ${data.duplicates.length} duplicate turnover IDs need review.` : '';
      const movedText = data.moved ? ` ${data.moved} moved into visible empty rows.` : '';
      setTurnoverSyncMessage({
        type: 'success',
        text: `Turnovers synced: ${data.created} created, ${data.updated} updated, ${data.cancelled} marked not required.${movedText}${duplicateText}`
      });
      onRefresh();
    } catch (error: any) {
      setTurnoverSyncMessage({ type: 'error', text: error.message || "Could not sync Turnovers from Bookings." });
    } finally {
      setIsSyncingTurnovers(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
      <div
        className="bg-white rounded-xl shadow-2xl border border-[#e8e4da] w-full max-w-lg overflow-hidden animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#1a1d2e] px-6 py-4 flex justify-between items-center text-white">
          <div className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-[#8899cc]" />
            <h2 className="text-sm font-bold tracking-tight uppercase">Sheet Connection</h2>
          </div>
          <button onClick={onClose} className="text-[#8a90a6] hover:text-white cursor-pointer p-1" title="Close">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 flex flex-col gap-4 max-h-[82vh] overflow-y-auto">
          <div>
            <label className="block text-xs font-bold text-[#1a1a2e] uppercase tracking-wider mb-1.5 flex items-center gap-1">
              <Home className="w-3.5 h-3.5 text-[#4263eb]" />
              <span>Active Property</span>
            </label>
            <div className="w-full p-2 border border-[#e8e4da] rounded-lg text-xs font-semibold text-[#1a1a2e] bg-[#fafaf8]">
              {settings.propertyName || 'STR Command Center'}
            </div>
          </div>

          {loadedAt && (
            <div className="text-[11px] space-y-1.5 bg-[#f8f9ff] border border-[#e4e8f5] rounded-lg p-3 text-[#7080b0] font-medium">
              <div className="flex justify-between gap-3">
                <span>Last successful load:</span>
                <span className="font-mono text-[#1a1a2e]">{new Date(loadedAt).toLocaleString()}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span>Mode:</span>
                    <span className="font-bold text-[#2d7e5c]">Turnover checklist writes only</span>
              </div>
            </div>
          )}

          <div className="h-px bg-[#eef0f8] my-1" />

          <div className="bg-slate-50 border border-slate-150 rounded-xl p-4">
            <h4 className="text-xs font-bold text-[#1a1a2e] uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
              <Database className="w-4 h-4 text-[#2d7e5c]" />
              <span>Google Sheets API</span>
            </h4>

            {isVerifying ? (
              <div className="flex items-center gap-2 py-3 justify-center text-xs text-[#8a90a6] font-mono font-bold uppercase">
                <RefreshCw className="w-4 h-4 animate-spin text-[#4263eb]" />
                <span>Checking connection...</span>
              </div>
            ) : authStatus?.isAuthenticated ? (
              <div className="space-y-3">
                <div className="flex items-start gap-2 bg-[#e0f0e8] text-[#2d7e5c] p-2.5 rounded-lg border border-[#2d7e5c]/20 text-xs">
                  <CheckCircle2 className="w-4 h-4 text-[#2d7e5c] shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold">{authStatus.hasWriteScope ? 'Sheets connection active' : 'Reconnect required for checklist updates'}</span>
                    <p className="text-[10px] text-[#2d7e5c]/80 mt-0.5 font-medium">
                      {authStatus.hasWriteScope
                        ? 'The server can read Sheet data and update linked Turnovers checklist fields only.'
                        : 'Reconnect Google Sheets to enable turnover checklist updates.'}
                    </p>
                  </div>
                </div>

                <div className="text-[11px] space-y-1.5 bg-white border border-slate-200/60 rounded-lg p-3 text-slate-700 font-medium">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Spreadsheet ID:</span>
                    <span className="font-mono text-[10px] select-all bg-slate-50 px-1 rounded text-black max-w-[220px] truncate" title={authStatus.sheetId}>{authStatus.sheetId}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Authorized Client:</span>
                    <span className="font-mono text-[10px]">{authStatus.clientId || 'Unknown'}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Scope:</span>
                    <span className={`px-1 rounded text-[10px] font-bold ${authStatus.hasWriteScope ? 'text-emerald-700 bg-emerald-50' : 'text-amber-700 bg-amber-50'}`}>
                      {authStatus.hasWriteScope ? 'spreadsheets' : 'reconnect for spreadsheets'}
                    </span>
                  </div>
                </div>

                <button type="button" onClick={onRefresh} className="w-full py-2 bg-[#4263eb] hover:bg-[#3b5bdb] text-white font-bold text-xs rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer active:scale-[0.99]">
                  <RefreshCw className="w-4 h-4" />
                  <span>Refresh Sheet Data</span>
                </button>
                <button type="button" onClick={handleDisconnectGoogleOAuth} className="w-full py-2 bg-red-50 hover:bg-red-100 text-[#ff6b6b] border border-red-200 font-bold text-xs rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer active:scale-[0.99]">
                  <LogOut className="w-4 h-4" />
                  <span>Disconnect Sheets Integration</span>
                </button>
                {!authStatus.hasWriteScope && (
                  <button type="button" onClick={handleConnectGoogleOAuth} className="w-full py-2 bg-[#2d7e5c] hover:bg-[#25694d] text-white font-bold text-xs rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer active:scale-[0.99]">
                    <Key className="w-4 h-4" />
                    <span>Reconnect for Checklist Updates</span>
                  </button>
                )}
                {authStatus.hasWriteScope && (
                  <button
                    type="button"
                    onClick={handleSyncTurnovers}
                    disabled={isSyncingTurnovers}
                    className="w-full py-2 bg-[#2d7e5c] hover:bg-[#25694d] disabled:opacity-60 disabled:cursor-wait text-white font-bold text-xs rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer active:scale-[0.99]"
                  >
                    <RefreshCw className={`w-4 h-4 ${isSyncingTurnovers ? 'animate-spin' : ''}`} />
                    <span>{isSyncingTurnovers ? 'Syncing Turnovers...' : 'Sync Turnovers from Bookings'}</span>
                  </button>
                )}
                {turnoverSyncMessage && (
                  <div className={`text-[11px] font-bold rounded-lg border p-2 ${
                    turnoverSyncMessage.type === 'success'
                      ? 'bg-[#f0fbf5] border-[#bfe7cf] text-[#2d7e5c]'
                      : 'bg-[#fff5f5] border-[#ffc9c9] text-[#ff6b6b]'
                  }`}>
                    {turnoverSyncMessage.text}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-start gap-2 bg-amber-50 text-amber-800 p-2.5 rounded-lg border border-amber-300 text-xs">
                  <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold">Sheet connection inactive</span>
                    <p className="text-[10px] text-amber-800/80 mt-0.5 font-medium">Reservation records are hidden until Google Sheets access is connected.</p>
                  </div>
                </div>

                <div className="text-[10.5px] bg-[#f8f9ff] border border-[#e4eeff] text-slate-600 rounded-lg p-3 space-y-2 leading-relaxed">
                  <p className="font-bold text-[#1a1a2e] text-xs">Setup notes</p>
                  <ol className="list-decimal list-inside space-y-1 font-medium">
                    <li>Create Google OAuth client credentials for this app.</li>
                    <li>Add this redirect URI:
                      <div className="mt-1 bg-white font-mono text-[10px] p-1 border border-slate-200 rounded select-all font-bold text-[#4263eb] max-w-full truncate" title={authStatus?.redirectUri}>
                        {authStatus?.redirectUri || "Generating..."}
                      </div>
                    </li>
                    <li>Set `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, and `GOOGLE_SHEET_ID` in the environment.</li>
                  </ol>
                </div>

                <button type="button" onClick={handleConnectGoogleOAuth} className="w-full py-2.5 bg-[#4263eb] hover:bg-[#3b5bdb] text-white font-bold text-xs rounded-lg flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer active:scale-[0.99]">
                  <Key className="w-4 h-4" />
                  <span>Connect Google Sheets</span>
                </button>
              </div>
            )}
          </div>

          <div className="bg-slate-50 border border-slate-150 rounded-xl p-4">
            <h4 className="text-xs font-bold text-[#1a1a2e] uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <Target className="w-4 h-4 text-[#4263eb]" />
              <span>KPI Target Benchmarks</span>
            </h4>
            <p className="text-[10px] text-[#8a90a6] font-semibold mb-3">
              Define target values to calculate performance deltas on your Reports page.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[9px] font-black text-[#8a90a6] uppercase tracking-wider mb-1">Occupancy Target (%)</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={kpiTargets.occupancy}
                  onChange={e => setKpiTargets({ ...kpiTargets, occupancy: Math.max(0, Number(e.target.value)) })}
                  className="w-full p-2 border border-[#eef0f8] rounded-lg text-xs font-bold text-[#1a1a2e] bg-white outline-none focus:border-[#4263eb] transition-colors"
                />
              </div>
              <div>
                <label className="block text-[9px] font-black text-[#8a90a6] uppercase tracking-wider mb-1">ADR Target ($)</label>
                <input
                  type="number"
                  min="0"
                  value={kpiTargets.adr}
                  onChange={e => setKpiTargets({ ...kpiTargets, adr: Math.max(0, Number(e.target.value)) })}
                  className="w-full p-2 border border-[#eef0f8] rounded-lg text-xs font-bold text-[#1a1a2e] bg-white outline-none focus:border-[#4263eb] transition-colors"
                />
              </div>
              <div>
                <label className="block text-[9px] font-black text-[#8a90a6] uppercase tracking-wider mb-1">RevPAR Target ($)</label>
                <input
                  type="number"
                  min="0"
                  value={kpiTargets.revpar}
                  onChange={e => setKpiTargets({ ...kpiTargets, revpar: Math.max(0, Number(e.target.value)) })}
                  className="w-full p-2 border border-[#eef0f8] rounded-lg text-xs font-bold text-[#1a1a2e] bg-white outline-none focus:border-[#4263eb] transition-colors"
                />
              </div>
              <div>
                <label className="block text-[9px] font-black text-[#8a90a6] uppercase tracking-wider mb-1">Booked Nights Target</label>
                <input
                  type="number"
                  min="0"
                  value={kpiTargets.bookedNights}
                  onChange={e => setKpiTargets({ ...kpiTargets, bookedNights: Math.max(0, Number(e.target.value)) })}
                  className="w-full p-2 border border-[#eef0f8] rounded-lg text-xs font-bold text-[#1a1a2e] bg-white outline-none focus:border-[#4263eb] transition-colors"
                />
              </div>
              <div>
                <label className="block text-[9px] font-black text-[#8a90a6] uppercase tracking-wider mb-1">Net Margin Target (%)</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={kpiTargets.netMargin}
                  onChange={e => setKpiTargets({ ...kpiTargets, netMargin: Math.max(0, Number(e.target.value)) })}
                  className="w-full p-2 border border-[#eef0f8] rounded-lg text-xs font-bold text-[#1a1a2e] bg-white outline-none focus:border-[#4263eb] transition-colors"
                />
              </div>
              <div>
                <label className="block text-[9px] font-black text-[#8a90a6] uppercase tracking-wider mb-1">Total Revenue Target ($)</label>
                <input
                  type="number"
                  min="0"
                  value={kpiTargets.revenue}
                  onChange={e => setKpiTargets({ ...kpiTargets, revenue: Math.max(0, Number(e.target.value)) })}
                  className="w-full p-2 border border-[#eef0f8] rounded-lg text-xs font-bold text-[#1a1a2e] bg-white outline-none focus:border-[#4263eb] transition-colors"
                />
              </div>
            </div>
            <button
              type="button"
              onClick={handleSaveTargets}
              className={`w-full mt-4 py-2 text-white font-bold text-xs rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer active:scale-[0.99] ${
                saveSuccess ? 'bg-[#2d7e5c] hover:bg-[#25694d]' : 'bg-[#4263eb] hover:bg-[#3b5bdb]'
              }`}
            >
              <span>{saveSuccess ? 'Targets Saved Successfully! ✓' : 'Save Targets'}</span>
            </button>
          </div>

          {warnings.length > 0 && (
            <div className="bg-[#fff8e6] border border-[#f0d48a] rounded-xl p-4">
              <h4 className="text-xs font-bold text-[#1a1a2e] uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-[#c47a3a]" />
                <span>Sheet Warnings</span>
              </h4>
              <div className="flex flex-col gap-2">
                {warnings.map((warning, index) => (
                  <div key={`${warning.tab}-${warning.code}-${index}`} className="text-[11px] bg-white border border-[#f0d48a]/60 rounded-lg p-2 text-[#7a5600]">
                    <span className="font-bold">{warning.tab} · {warning.code}</span>
                    <p className="mt-0.5">{warning.message}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex gap-2.5 justify-end pt-3 border-t border-[#eef0f8] mt-2">
            <button type="button" className="px-4 py-2 border border-gray-200 text-xs text-[#555] font-bold rounded-lg cursor-pointer hover:bg-gray-50" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
