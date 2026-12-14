import React, { useState } from 'react';
import { Icons } from './Icons';
import { getDevicePlatform } from '../utils/devicePlatform';

const ANDROID_APK_ENDPOINT = '/api/download-android';
const WEB_APP_URL = 'https://jtgjournal.johnadtradersgroup.name.ng';

const MobileAppModal = ({ close, deferredPrompt, onInstallPromptUsed }) => {
    const { isAndroid, isIOS, isStandalone, isDesktop } = getDevicePlatform();
    const [copiedUrl, setCopiedUrl] = useState(false);
    const [installingPwa, setInstallingPwa] = useState(false);

    const handlePwaInstall = async () => {
        if (!deferredPrompt) return;
        setInstallingPwa(true);
        try {
            deferredPrompt.prompt();
            await deferredPrompt.userChoice;
            if (onInstallPromptUsed) onInstallPromptUsed();
        } catch (err) {
            console.error('PWA install prompt error:', err);
        } finally {
            setInstallingPwa(false);
        }
    };

    const handleCopyUrl = () => {
        navigator.clipboard?.writeText(WEB_APP_URL);
        setCopiedUrl(true);
        setTimeout(() => setCopiedUrl(false), 2000);
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-fade-in">
            <div className="bg-[#0b0f26]/95 border border-[#162C99]/50 w-full max-w-xl rounded-3xl shadow-2xl overflow-hidden flex flex-col relative animate-pop backdrop-blur-xl text-white">
                {/* Close Button */}
                <button
                    onClick={close}
                    className="absolute top-4 right-4 text-slate-400 hover:text-white hover:bg-[#111633]/60 p-2 rounded-xl transition-all"
                    aria-label="Close"
                >
                    <Icons.X className="w-5 h-5" />
                </button>

                {/* Header */}
                <div className="bg-gradient-to-r from-[#1BA657]/15 to-[#162C99]/20 p-6 border-b border-[#162C99]/25 pr-14">
                    <div className="flex items-center gap-3">
                        <div className="p-2.5 bg-[#1BA657]/15 rounded-2xl border border-[#1BA657]/35 text-[#1BA657]">
                            <Icons.Smartphone className="w-6 h-6" />
                        </div>
                        <div>
                            <h2 className="text-lg md:text-xl font-black tracking-tight text-white">
                                JTG Journal Mobile App
                            </h2>
                            <p className="text-[11px] text-[#1BA657] font-bold uppercase tracking-wider mt-0.5">
                                Real-Time Sync Across Desktop, Android &amp; iOS
                            </p>
                        </div>
                    </div>
                </div>

                {/* Body */}
                <div className="p-6 space-y-5 overflow-y-auto max-h-[75vh] custom-scroll">
                    {/* Sync Banner */}
                    <div className="bg-[#1BA657]/10 border border-[#1BA657]/30 rounded-2xl p-4 flex items-start gap-3">
                        <span className="h-2.5 w-2.5 rounded-full bg-[#1BA657] mt-1.5 shrink-0 animate-pulse" />
                        <div className="text-xs text-slate-200 leading-relaxed">
                            <strong className="text-white block mb-0.5">Automatic Account Sync</strong>
                            Sign in with the same Google account on your phone and computer. All your trading accounts, logged trades, balances, and MT5 EA syncs update live everywhere.
                        </div>
                    </div>

                    {/* Android Download Section (Shown first on Android & Desktop; also accessible on iOS if looking for Android) */}
                    {!isIOS && (
                        <div className="bg-[#111633]/70 border border-[#1BA657]/40 rounded-2xl p-5 space-y-4 shadow-lg">
                            <div className="flex items-center justify-between gap-2">
                                <div>
                                    <span className="bg-[#1BA657]/20 text-[#1BA657] border border-[#1BA657]/30 text-[9px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-widest">
                                        Android Mobile App
                                    </span>
                                    <h3 className="text-base font-black text-white mt-2">
                                        Download JTG Journal for Android
                                    </h3>
                                    <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                                        Install the Android app directly on your phone. Syncs live with your web journal and MT5 EA.
                                    </p>
                                </div>
                                {isDesktop && (
                                    <div className="hidden sm:flex flex-col items-center bg-white p-2 rounded-xl shrink-0">
                                        <img
                                            src={`https://api.qrserver.com/v1/create-qr-code/?size=110x110&data=${encodeURIComponent(WEB_APP_URL + ANDROID_APK_ENDPOINT)}`}
                                            alt="Scan to download Android APK"
                                            className="w-20 h-20"
                                        />
                                        <span className="text-[8px] font-black text-slate-800 uppercase mt-1">Scan on Android</span>
                                    </div>
                                )}
                            </div>

                            <div className="flex flex-col sm:flex-row gap-2.5">
                                <a
                                    href={ANDROID_APK_ENDPOINT}
                                    download="JTG-Journal.apk"
                                    className="flex-1 py-3.5 px-4 bg-gradient-to-r from-[#1BA657] to-emerald-400 hover:from-[#158C47] hover:to-emerald-500 text-black font-extrabold text-xs tracking-wider rounded-xl transition-all flex items-center justify-center gap-2 uppercase shadow-lg shadow-[#1BA657]/20 active:scale-[0.98]"
                                >
                                    <Icons.Download />
                                    <span>Download Android App (.apk)</span>
                                </a>

                                {deferredPrompt && (
                                    <button
                                        onClick={handlePwaInstall}
                                        disabled={installingPwa}
                                        className="py-3.5 px-4 bg-[#162C99] hover:bg-blue-700 text-white font-bold text-xs tracking-wider rounded-xl transition-all flex items-center justify-center gap-2 uppercase active:scale-[0.98]"
                                    >
                                        <Icons.Zap className="w-3.5 h-3.5" />
                                        <span>{installingPwa ? 'Installing...' : 'Instant Install'}</span>
                                    </button>
                                )}
                            </div>

                            <p className="text-[11px] text-slate-400 leading-relaxed">
                                Tip: After downloading <code className="text-[#1BA657] font-mono">JTG-Journal.apk</code>, open the file and tap <strong>Install</strong> (allow your browser to install apps if prompted).
                            </p>
                        </div>
                    )}

                    {/* iPhone / iPad Web App Section */}
                    <div className={`rounded-2xl p-5 space-y-3 border ${isIOS ? 'bg-[#111633]/80 border-[#162C99]/60 shadow-lg' : 'bg-[#111633]/40 border-[#162C99]/25'}`}>
                        <div className="flex items-center justify-between">
                            <span className="bg-[#162C99]/30 text-blue-300 border border-blue-500/30 text-[9px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-widest">
                                iPhone &amp; iPad (iOS Web App)
                            </span>
                            {isStandalone && isIOS && (
                                <span className="bg-[#1BA657]/20 text-[#1BA657] text-[9px] font-black px-2 py-0.5 rounded-full uppercase">
                                    Installed ✓
                                </span>
                            )}
                        </div>

                        <h3 className="text-base font-black text-white">
                            Use Web App Version on iPhone / iPad
                        </h3>
                        <p className="text-xs text-slate-300 leading-relaxed">
                            On iPhone and iPad, JTG Journal runs as a fast, full-screen Web App directly through Safari and stays synced with your desktop and Android account:
                        </p>

                        <ol className="space-y-2 text-xs text-slate-300 pt-1">
                            <li className="flex items-start gap-2.5">
                                <span className="w-5 h-5 rounded-full bg-[#162C99]/40 text-blue-300 font-bold text-[10px] flex items-center justify-center shrink-0 mt-0.5 border border-blue-500/30">1</span>
                                <span>Open <strong className="text-white">jtgjournal.johnadtradersgroup.name.ng</strong> in <strong className="text-white">Safari</strong>.</span>
                            </li>
                            <li className="flex items-start gap-2.5">
                                <span className="w-5 h-5 rounded-full bg-[#162C99]/40 text-blue-300 font-bold text-[10px] flex items-center justify-center shrink-0 mt-0.5 border border-blue-500/30">2</span>
                                <span>Tap the <strong className="text-white">Share</strong> button at the bottom/top of Safari.</span>
                            </li>
                            <li className="flex items-start gap-2.5">
                                <span className="w-5 h-5 rounded-full bg-[#162C99]/40 text-blue-300 font-bold text-[10px] flex items-center justify-center shrink-0 mt-0.5 border border-blue-500/30">3</span>
                                <span>Select <strong className="text-white">&ldquo;Add to Home Screen&rdquo;</strong> to launch it like a mobile app anytime.</span>
                            </li>
                        </ol>

                        <div className="pt-2 flex items-center gap-2">
                            <button
                                onClick={handleCopyUrl}
                                className="px-3.5 py-2 bg-[#0a0e29] hover:bg-[#162C99]/30 border border-[#162C99]/40 rounded-xl text-[11px] font-bold text-slate-200 transition active:scale-95"
                            >
                                {copiedUrl ? 'Link Copied ✓' : 'Copy Web App Link'}
                            </button>
                            {isAndroid && (
                                <span className="text-[10px] text-slate-400">
                                    iPhone/iPad users use this Safari Web App automatically.
                                </span>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default MobileAppModal;
