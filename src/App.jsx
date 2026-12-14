import React, { useState, useEffect } from 'react';
import firebase, { auth, db } from './firebase';
import { Icons } from './components/Icons';
import Calculator from './components/Calculator';
import Journal from './components/Journal';
import TradeList from './components/TradeList';
import CalendarView from './components/CalendarView';
import Performance from './components/Performance';
import AccountManager from './components/AccountManager';
import UsernameModal from './components/UsernameModal';
import Mt5IntegrationModal from './components/Mt5IntegrationModal';
import PremiumUpgradeModal from './components/PremiumUpgradeModal';
import SettingsModal from './components/SettingsModal';
import OnboardingTourPopup from './components/OnboardingTourPopup';
import MobileAppModal from './components/MobileAppModal';
import { LOGO_URL, CURRENCIES, ASSETS, PREMIUM_EMAILS } from './constants';

import { fetchExchangeRates } from './utils/exchangeRate';
import { convertForDisplay, convertForStorage } from './utils/currencyConverter';
import { startAppTour } from './utils/AppTour';
import { getDevicePlatform } from './utils/devicePlatform';

const PremiumStarIcon = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="currentColor" stroke="none">
        <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
    </svg>
);


const App = () => {
    const [page, setPage] = useState('calc');
    const [user, setUser] = useState(null);
    const [isLoggingIn, setIsLoggingIn] = useState(false);
    const [showMobileDrawer, setShowMobileDrawer] = useState(false);

    // ACCOUNTS STATE
    const [accounts, setAccounts] = useState([]);
    const [activeAccountId, setActiveAccountId] = useState(null);
    const [showAccountManager, setShowAccountManager] = useState(false);
    const [username, setUsername] = useState('');
    const [showUsernameModal, setShowUsernameModal] = useState(false);
    const [showSyncModal, setShowSyncModal] = useState(false);
    const [exportCount, setExportCount] = useState(0);
    const [userSettings, setUserSettings] = useState(null);
    const [isPremium, setIsPremium] = useState(false);

    // Derived plan tier helper
    const isEmailAdmin = (user?.email && user.email.toLowerCase() === "nwabuezejohnad11@gmail.com") || (username && username.toLowerCase() === "nwabuezejohnad11");
    const currentPlanTier = isEmailAdmin ? 'diamond' : (userSettings?.planTier || (isPremium ? 'gold' : 'free'));
    const [showPremiumUpgradeModal, setShowPremiumUpgradeModal] = useState(false);
    const [isAuthLoading, setIsAuthLoading] = useState(true);
    const [showSettingsModal, setShowSettingsModal] = useState(false);
    const [showMobileAppModal, setShowMobileAppModal] = useState(false);
    const [deferredInstallPrompt, setDeferredInstallPrompt] = useState(null);
    const [showTourPrompt, setShowTourPrompt] = useState(false);
    const { isAndroid, isIOS, isStandalone } = getDevicePlatform();
    const [remindersEnabled, setRemindersEnabled] = useState(() => {
        try {
            return localStorage.getItem('jtg_reminders_enabled') === 'true';
        } catch (e) { return false; }
    });
    const [reminderTime, setReminderTime] = useState(() => {
        try {
            return localStorage.getItem('jtg_reminder_time') || '20:00';
        } catch (e) { return '20:00'; }
    });


    // CURRENCY STATE (Derived from active account)
    const activeAccount = accounts.find(a => a.id === activeAccountId);
    const currency = activeAccount?.currency || 'USD';
    const currencySymbol = CURRENCIES[currency]?.symbol || '$';

    // THEME STATE
    const [theme, setTheme] = useState(() => localStorage.getItem('jtg_theme') || 'light');

    useEffect(() => {
        localStorage.setItem('jtg_theme', theme);
        document.documentElement.classList.remove('theme-light', 'theme-dark');
        document.body.classList.remove('theme-light', 'theme-dark');
        document.documentElement.classList.add(`theme-${theme}`);
        document.body.classList.add(`theme-${theme}`);
    }, [theme]);

    const toggleTheme = () => setTheme(prev => prev === 'dark' ? 'light' : 'dark');

    // SIDEBAR STATE (Hideable like Antigravity)
    const [isSidebarOpen, setIsSidebarOpen] = useState(() => {
        try {
            return localStorage.getItem('jtg_sidebar_open') !== 'false';
        } catch (e) {
            return true;
        }
    });

    const toggleSidebar = () => {
        setIsSidebarOpen(prev => {
            const next = !prev;
            try { localStorage.setItem('jtg_sidebar_open', String(next)); } catch (e) {}
            return next;
        });
    };

    // EXCHANGE RATE STATE
    const [exchangeRates, setExchangeRates] = useState(null);
    const [ratesLoading, setRatesLoading] = useState(true);
    const [ratesError, setRatesError] = useState(null);

    // GLOBAL ACCOUNT BALANCE SETTING
    const [globalBalance, setGlobalBalance] = useState(() => localStorage.getItem('jtg_global_balance') || '');

    // WITHDRAWALS STATE
    const [withdrawals, setWithdrawals] = useState([]);

    // DEPOSITS STATE
    const [deposits, setDeposits] = useState([]);

    // TRADES STATE
    const [trades, setTrades] = useState(() => {
        try {
            const saved = localStorage.getItem('jtg_journal');
            return saved ? JSON.parse(saved) : [];
        } catch (e) { return []; }
    });

    // Update Balance Handler
    const updateGlobalBalance = async (newBal) => {
        // Store balance in account's native currency
        const balanceInNative = newBal;

        setGlobalBalance(balanceInNative);
        localStorage.setItem('jtg_global_balance', balanceInNative);

        if (user && activeAccountId) {
            // Update the specific account with native value
            try {
                await db.collection('accounts').doc(activeAccountId).update({ balance: balanceInNative });
                setAccounts(accounts.map(a => a.id === activeAccountId ? { ...a, balance: balanceInNative } : a));
            } catch (e) { console.error("Error updating balance:", e); }
        }
    };

    // Removed updateCurrency global handler. Currency is now account-specific.

    const loadExchangeRates = async () => {
        try {
            setRatesLoading(true);
            setRatesError(null);
            
            const today = new Date().toISOString().split('T')[0];
            let rates = null;

            if (user) {
                // Try Firestore first for global consistency
                const rateDoc = await db.collection('global_data').doc('daily_rates').get();
                if (rateDoc.exists && rateDoc.data().date === today) {
                    rates = rateDoc.data().rates;
                    console.log('Using Firestore daily rates:', today);
                }
            }

            if (!rates) {
                rates = await fetchExchangeRates();
                // If we fetched fresh rates and are logged in, save to Firestore for others
                if (user && rates) {
                    await db.collection('global_data').doc('daily_rates').set({
                        date: today,
                        rates: rates,
                        updatedAt: new Date().toISOString()
                    }, { merge: true });
                }
            }

            setExchangeRates(rates);
        } catch (error) {
            setRatesError('Failed to load exchange rates');
            console.error('Error loading exchange rates:', error);
        } finally {
            setRatesLoading(false);
        }
    };

    // LOAD EXCHANGE RATES, PWA INSTALL PROMPT & REDIRECT AUTH ON MOUNT
    useEffect(() => {
        loadExchangeRates();

        const handleBeforeInstallPrompt = (e) => {
            e.preventDefault();
            setDeferredInstallPrompt(e);
        };
        window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

        if (auth && auth.getRedirectResult) {
            auth.getRedirectResult().catch((err) => {
                console.warn('Redirect login check:', err);
            });
        }

        return () => {
            window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
        };
    }, []);

    // AUTH & DATA LOADING
    useEffect(() => {
        let unsubscribeSettings = null;
        let unsubscribeAccounts = null;
        if (auth) {
            const unsubscribe = auth.onAuthStateChanged(async (currentUser) => {
                if (unsubscribeSettings) {
                    unsubscribeSettings();
                    unsubscribeSettings = null;
                }
                if (unsubscribeAccounts) {
                    unsubscribeAccounts();
                    unsubscribeAccounts = null;
                }

                setUser(currentUser);
                setIsAuthLoading(false); // Resolve loading screen immediately!

                if (currentUser) {
                    try {
                        // 1. Load & Subscribe to Accounts in Real Time (cross-device sync)
                        const accountsRef = db.collection('accounts').where('userId', '==', currentUser.uid);
                        const accSnap = await accountsRef.get();
                        let userAccounts = accSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));

                        // MIGRATION: If no accounts but user exists, create default from legacy
                        if (userAccounts.length === 0) {
                            const settingsDoc = await db.collection('user_settings').doc(currentUser.uid).get();
                            const legacyBalance = settingsDoc.exists ? settingsDoc.data().balance : '';

                            const defaultAcc = {
                                userId: currentUser.uid,
                                name: 'Personal Account 1',
                                type: 'Personal',
                                balance: legacyBalance || '0',
                                createdAt: new Date().toISOString()
                            };

                            const newAccRef = await db.collection('accounts').add(defaultAcc);
                            userAccounts = [{ ...defaultAcc, id: newAccRef.id }];

                            // Migrate existing trades
                            const tradesRef = db.collection('trades').where('userId', '==', currentUser.uid);
                            const tradesSnap = await tradesRef.get();
                            const batch = db.batch();
                            let hasUpdates = false;
                            tradesSnap.docs.forEach(doc => {
                                if (!doc.data().accountId) {
                                    batch.update(doc.ref, { accountId: newAccRef.id });
                                    hasUpdates = true;
                                }
                            });
                            if (hasUpdates) await batch.commit();
                        }

                        setAccounts(userAccounts);

                        // Select Active Account
                        const savedId = localStorage.getItem('jtg_last_account');
                        const active = userAccounts.find(a => a.id === savedId) || userAccounts[0];
                        setActiveAccountId(active ? active.id : null);
                        if (active) setGlobalBalance(active.balance);

                        // Real-time accounts listener so website & mobile app stay synced
                        unsubscribeAccounts = accountsRef.onSnapshot((liveSnap) => {
                            const liveAccounts = liveSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
                            if (liveAccounts.length > 0) {
                                setAccounts(liveAccounts);
                                setActiveAccountId(prevId => {
                                    if (prevId && liveAccounts.some(a => a.id === prevId)) return prevId;
                                    const lastId = localStorage.getItem('jtg_last_account');
                                    const fallback = liveAccounts.find(a => a.id === lastId) || liveAccounts[0];
                                    return fallback ? fallback.id : null;
                                });
                            }
                        }, (err) => console.error("Error subscribing accounts:", err));

                        // 2. Setup Real-time listener for User Settings
                        const settingsRef = db.collection('user_settings').doc(currentUser.uid);
                        
                        // Fix username flashing: Fetch once initially to set modal state and confirm loaded settings
                        const initialDoc = await settingsRef.get();
                        let initialUsername = '';
                        let tourCompleted = false;
                        let referralCode = '';

                        if (initialDoc.exists) {
                            const data = initialDoc.data();
                            initialUsername = data.username || '';
                            tourCompleted = data.hasCompletedTour === true;
                            referralCode = data.referralCode || '';
                            
                            const updates = {};
                            if (!referralCode) {
                                referralCode = 'JTG-' + currentUser.uid.substring(0, 6).toUpperCase();
                                updates.referralCode = referralCode;
                            }
                            if (data.referralPoints === undefined) {
                                updates.referralPoints = 0;
                            }
                            if (data.coupons === undefined) {
                                updates.coupons = [];
                            }
                            if (data.email === undefined || data.email !== currentUser.email) {
                                updates.email = currentUser.email;
                            }
                            if (Object.keys(updates).length > 0) {
                                await settingsRef.set(updates, { merge: true });
                            }

                            if (initialUsername) {
                                setUsername(initialUsername);
                                setShowUsernameModal(false);
                                if (!tourCompleted) {
                                    setShowTourPrompt(true);
                                }
                            } else {
                                setShowUsernameModal(true);
                            }
                        } else {
                            referralCode = 'JTG-' + currentUser.uid.substring(0, 6).toUpperCase();
                            await settingsRef.set({ 
                                exportCount: 0, 
                                referralCode: referralCode,
                                referralPoints: 0,
                                coupons: [],
                                email: currentUser.email
                            }, { merge: true });
                            setShowUsernameModal(true);
                        }

                        unsubscribeSettings = settingsRef.onSnapshot((docSnap) => {
                            if (docSnap.exists) {
                                const data = docSnap.data();
                                setUserSettings(data);
                                setExportCount(data.exportCount || 0);

                                if (data.remindersEnabled !== undefined) {
                                    setRemindersEnabled(data.remindersEnabled);
                                    localStorage.setItem('jtg_reminders_enabled', data.remindersEnabled);
                                }
                                if (data.reminderTime) {
                                    setReminderTime(data.reminderTime);
                                    localStorage.setItem('jtg_reminder_time', data.reminderTime);
                                }

                                // Check Premium Status & Lifetime Admin Override
                                const isEmailAdmin = (currentUser.email && currentUser.email.toLowerCase() === "nwabuezejohnad11@gmail.com") || (data.username && data.username.toLowerCase() === "nwabuezejohnad11");
                                const isEmailPremium = PREMIUM_EMAILS.includes(currentUser.email) || isEmailAdmin;
                                const hasActivePremiumSetting = data.isPremium === true;
                                let isSubscriptionValid = false;

                                if (isEmailAdmin) {
                                    isSubscriptionValid = true;
                                    if (data.planTier !== 'diamond') {
                                        settingsRef.set({ isPremium: true, planTier: 'diamond', premiumPlan: 'Diamond Plan (Lifetime Admin)' }, { merge: true });
                                    }
                                } else if (hasActivePremiumSetting) {
                                    if (data.premiumUntil) {
                                        const premiumUntilDate = new Date(data.premiumUntil);
                                        isSubscriptionValid = premiumUntilDate > new Date();
                                    } else {
                                        isSubscriptionValid = true;
                                    }
                                }

                                const userIsPremium = isEmailPremium || isSubscriptionValid;
                                setIsPremium(userIsPremium);

                                if (data.username) {
                                    setUsername(data.username);
                                    setShowUsernameModal(false);
                                }
                            }
                        });

                    } catch (e) {
                        console.error("Error loading user data:", e);
                    }
                } else {
                    setAccounts([]);
                    setActiveAccountId(null);
                    setTrades([]);
                    setExportCount(0);
                    setIsPremium(false);
                }
            });
            return () => {
                unsubscribe();
                if (unsubscribeSettings) {
                    unsubscribeSettings();
                }
                if (unsubscribeAccounts) {
                    unsubscribeAccounts();
                }
            };
        } else {
            setIsAuthLoading(false);
        }
    }, []);

    // LOAD DATA WHEN ACTIVE ACCOUNT CHANGES (REAL-TIME SNAPSHOTS)
    useEffect(() => {
        if (user && activeAccountId) {
            // 1. Subscribe to Trades for Active Account
            const q = db.collection('trades')
                .where('userId', '==', user.uid)
                .where('accountId', '==', activeAccountId);

            const unsubTrades = q.onSnapshot((snapshot) => {
                const cloudTrades = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
                const sortedTrades = cloudTrades.sort((a, b) => {
                    const dateA = new Date(a.closeDate || a.openDate || 0);
                    const dateB = new Date(b.closeDate || b.openDate || 0);
                    return dateA - dateB;
                });
                setTrades(sortedTrades);
            }, (err) => console.error("Error subscribing trades:", err));

            // 2. Subscribe to Withdrawals
            const wQ = db.collection('withdrawals')
                .where('userId', '==', user.uid)
                .where('accountId', '==', activeAccountId);

            const unsubWithdrawals = wQ.onSnapshot((wSnap) => {
                setWithdrawals(wSnap.docs.map(doc => ({ ...doc.data(), id: doc.id })));
            }, (err) => console.error("Error subscribing withdrawals:", err));

            // 3. Subscribe to Deposits
            const dQ = db.collection('deposits')
                .where('userId', '==', user.uid)
                .where('accountId', '==', activeAccountId);

            const unsubDeposits = dQ.onSnapshot((dSnap) => {
                setDeposits(dSnap.docs.map(doc => ({ ...doc.data(), id: doc.id })));
            }, (err) => console.error("Error subscribing deposits:", err));

            // Update balance
            const acc = accounts.find(a => a.id === activeAccountId);
            if (acc) setGlobalBalance(acc.balance);

            localStorage.setItem('jtg_last_account', activeAccountId);

            return () => {
                unsubTrades();
                unsubWithdrawals();
                unsubDeposits();
            };
        } else if (!user) {
            const saved = localStorage.getItem('jtg_journal');
            if (saved) setTrades(JSON.parse(saved));
        }
    }, [user, activeAccountId]);

    // SYNC GLOBAL BALANCE DISPLAY WHEN ACCOUNTS UPDATE
    useEffect(() => {
        if (activeAccountId && accounts.length > 0) {
            const acc = accounts.find(a => a.id === activeAccountId);
            if (acc) setGlobalBalance(acc.balance);
        }
    }, [activeAccountId, accounts]);

    // SAVE LOCAL (GUEST)
    useEffect(() => {
        if (!user) {
            localStorage.setItem('jtg_journal', JSON.stringify(trades));
        }
    }, [trades, user]);

    // SAVE REMINDER SETTINGS & SCHEDULE NOTIFICATION
    useEffect(() => {
        localStorage.setItem('jtg_reminders_enabled', remindersEnabled);
        localStorage.setItem('jtg_reminder_time', reminderTime);

        if (user) {
            db.collection('user_settings').doc(user.uid).set({
                remindersEnabled,
                reminderTime
            }, { merge: true }).catch(err => {
                console.error("Error syncing reminder settings to Firestore:", err);
            });
        }

        // Schedule next notification trigger if reminders are enabled and permissions are granted
        if (remindersEnabled && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            const [hours, minutes] = reminderTime.split(':').map(Number);
            const now = new Date();
            const target = new Date();
            target.setHours(hours, minutes, 0, 0);

            // If target time has passed today, schedule for tomorrow
            if (target.getTime() <= now.getTime()) {
                target.setDate(target.getDate() + 1);
            }

            if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
                navigator.serviceWorker.controller.postMessage({
                    type: 'SCHEDULE_LOCAL_NOTIFICATION',
                    timestamp: target.getTime(),
                    title: 'Log Your Trades!',
                    body: 'Keep your journaling streak active. Log your trades in your JTG Journal today!'
                });
            }
        }
    }, [remindersEnabled, reminderTime, user]);

    // DYNAMIC SEO TITLE & META DESCRIPTION UPDATE
    useEffect(() => {
        let title = "JTG FX Journal - Stop Gambling. Start Journaling.";
        let desc = "The ultimate position calculator and analytical trade journal for disciplined traders. Elevate your performance, manage risk, and pass challenges.";

        if (!user) {
            title = "JTG FX Journal - Stop Gambling. Start Journaling.";
        } else {
            switch (page) {
                case 'calc':
                    title = "Position Size Calculator | JTG FX Journal";
                    desc = "Calculate precise lot sizes, risk in account currency, and reward-to-risk ratios dynamically for Forex, Indices, and Commodities.";
                    break;
                case 'journal':
                    title = "Log New Trade | JTG FX Journal";
                    desc = "Log details of your trade, including entry/exit prices, emotional state, setup quality, and rule adherence for analytical tracking.";
                    break;
                case 'trades':
                    title = "Trade History Log | JTG FX Journal";
                    desc = "Review, filter, search, and export your entire logged trade history with detailed performance notes and PnL metrics.";
                    break;
                case 'calendar':
                    title = "Trading Calendar & Daily PnL | JTG FX Journal";
                    desc = "Visualize your daily trade distributions, win rates, and daily profit/loss figures on an interactive calendar.";
                    break;
                case 'perf':
                    title = "Performance Analytics & Data | JTG FX Journal";
                    desc = "Analyze detailed metrics, Sharpe ratio, win ratios, drawdown stats, and equity curves to scale your trading business.";
                    break;
                default:
                    title = "JTG FX Journal - Stop Gambling. Start Journaling.";
            }
        }

        document.title = title;

        // Dynamically update meta description for search engines & browser state
        let metaDescription = document.querySelector('meta[name="description"]');
        if (!metaDescription) {
            metaDescription = document.createElement('meta');
            metaDescription.name = "description";
            document.head.appendChild(metaDescription);
        }
        metaDescription.setAttribute('content', desc);
        
        // Dynamically update Open Graph title & desc
        let ogTitle = document.querySelector('meta[property="og:title"]');
        if (ogTitle) ogTitle.setAttribute('content', title);
        let ogDesc = document.querySelector('meta[property="og:description"]');
        if (ogDesc) ogDesc.setAttribute('content', desc);
    }, [page, user]);

    const addAccount = async (accountData) => {
        if (!user) {
            console.error("addAccount called but no user is logged in");
            alert("You must be logged in to add an account.");
            return false;
        }

        const personalAccounts = accounts.filter(a => a.type === 'Personal');
        const propAccounts = accounts.filter(a => a.type === 'Prop Firm');

        const isDiamond = currentPlanTier === 'diamond';
        const MAX_TOTAL = isDiamond ? 10 : (isPremium ? 5 : 2);
        const MAX_PERSONAL = isDiamond ? 5 : (isPremium ? 3 : 2);
        const MAX_PROP = isDiamond ? 10 : (isPremium ? 5 : 3);

        if (accounts.length >= MAX_TOTAL) {
            if (!isPremium) {
                if (window.confirm(`Limit reached: Free tier is limited to 2 accounts.\n\nUpgrade to Gold (5 accounts) or Diamond (10 accounts)?`)) {
                    setShowPremiumUpgradeModal(true);
                }
            } else if (!isDiamond) {
                if (window.confirm(`Limit reached: Gold tier allows up to 5 accounts in total.\n\nUpgrade to Diamond Plan (₦2,999/mo) for up to 10 accounts and AI Account Analysis?`)) {
                    setShowPremiumUpgradeModal(true);
                }
            } else {
                alert(`Limit reached: Diamond Plan allows a maximum of 10 total accounts.`);
            }
            return false;
        }

        if (accountData.type === 'Personal' && personalAccounts.length >= MAX_PERSONAL) {
            if (!isPremium) {
                if (window.confirm(`Limit reached: Free accounts are limited to ${MAX_PERSONAL} Personal accounts.\n\nUpgrade to JTG Premium to add up to 5 Personal accounts?`)) {
                    setShowPremiumUpgradeModal(true);
                }
            } else if (!isDiamond) {
                if (window.confirm(`Limit reached: Gold tier allows up to ${MAX_PERSONAL} Personal accounts.\n\nUpgrade to Diamond Plan for up to 5 Personal accounts?`)) {
                    setShowPremiumUpgradeModal(true);
                }
            } else {
                alert(`Limit reached: Diamond accounts are limited to ${MAX_PERSONAL} Personal accounts.`);
            }
            return false;
        }
        if (accountData.type === 'Prop Firm' && propAccounts.length >= MAX_PROP) {
            if (!isPremium) {
                if (window.confirm(`Limit reached: Free accounts are limited to ${MAX_PROP} Prop Firm accounts.\n\nUpgrade to JTG Premium to add up to 5 Prop Firm accounts?`)) {
                    setShowPremiumUpgradeModal(true);
                }
            } else if (!isDiamond) {
                if (window.confirm(`Limit reached: Gold tier allows up to ${MAX_PROP} Prop Firm accounts.\n\nUpgrade to Diamond Plan for up to 10 Prop Firm accounts?`)) {
                    setShowPremiumUpgradeModal(true);
                }
            } else {
                alert(`Limit reached: Diamond accounts are limited to ${MAX_PROP} Prop Firm accounts.`);
            }
            return false;
        }

        try {
            console.log("Adding account to Firebase...", accountData);
            const initialBalance = accountData.balance; // Store initial balance
            const newAcc = {
                ...accountData,
                initialBalance, // Add initialBalance field
                userId: user.uid,
                createdAt: new Date().toISOString()
            };
            const ref = await db.collection('accounts').add(newAcc);
            console.log("Account added with ID:", ref.id);
            const savedAcc = { ...newAcc, id: ref.id };
            setAccounts([...accounts, savedAcc]);
            setActiveAccountId(ref.id);
            return true;
        } catch (e) {
            console.error("Firebase Add Error:", e);
            alert("Error creating account: " + e.message);
            return false;
        }
    };

    const withdrawFunds = async (accountId, amount, note, date) => {
        if (!user) return false;
        const account = accounts.find(a => a.id === accountId);
        if (!account) return false;

        const amountNum = parseFloat(amount);
        if (isNaN(amountNum) || amountNum <= 0) {
            alert("Invalid amount");
            return false;
        }

        const currentBal = parseFloat(account.balance);
        if (currentBal < amountNum) {
            // Optional: Prevent overdraft? For journals, maybe just warn or allow negative?
            // Usually journals allow negative if user missed a trade entry.
            // But let's allow it with a warning or just allow it.
        }

        // 1. Update Account Balance (Subtractions are now in native currency)
        const newBalance = (parseFloat(account.balance) - amountNum).toString();

        try {
            // Update Account
            await db.collection('accounts').doc(accountId).update({ balance: newBalance });

            // 2. Log Withdrawal
            const withdrawal = {
                userId: user.uid,
                accountId,
                amount: amountNum, // Store native amount
                displayAmount: amountNum,
                currency: currency,
                note,
                date: date || new Date().toISOString(),
                createdAt: new Date().toISOString(),
                type: 'WITHDRAWAL'
            };
            await db.collection('withdrawals').add(withdrawal);

            // 3. Update Local State
            const updatedAccounts = accounts.map(a => a.id === accountId ? { ...a, balance: newBalance } : a);
            setAccounts(updatedAccounts);
            if (activeAccountId === accountId) {
                setGlobalBalance(newBalance);
                setWithdrawals([{ ...withdrawal, id: 'temp-' + Date.now() }, ...withdrawals]);
            }
            return true;
        } catch (e) {
            console.error("Withdrawal Error:", e);
            alert("Error processing withdrawal: " + e.message);
            return false;
        }
    };

    const depositFunds = async (accountId, amount, note, date) => {
        if (!user) return false;
        const account = accounts.find(a => a.id === accountId);
        if (!account) return false;

        const amountNum = parseFloat(amount);
        if (isNaN(amountNum) || amountNum <= 0) {
            alert("Invalid amount");
            return false;
        }

        // 1. Update Account Balance (Additions are now in native currency)
        const newBalance = (parseFloat(account.balance) + amountNum).toString();

        try {
            // Update Account
            await db.collection('accounts').doc(accountId).update({ balance: newBalance });

            // 2. Log Deposit
            const deposit = {
                userId: user.uid,
                accountId,
                amount: amountNum, // Store native amount
                displayAmount: amountNum,
                currency: currency,
                note,
                date: date || new Date().toISOString(),
                createdAt: new Date().toISOString(),
                type: 'DEPOSIT'
            };
            await db.collection('deposits').add(deposit);

            // 3. Update Local State
            const updatedAccounts = accounts.map(a => a.id === accountId ? { ...a, balance: newBalance } : a);
            setAccounts(updatedAccounts);
            if (activeAccountId === accountId) {
                setGlobalBalance(newBalance);
                setDeposits([{ ...deposit, id: 'temp-' + Date.now() }, ...deposits]);
            }
            return true;
        } catch (e) {
            console.error("Deposit Error:", e);
            alert("Error processing deposit: " + e.message);
            return false;
        }
    };

    const updateAccount = async (accountId, updates) => {
        if (!user) return false;
        try {
            await db.collection('accounts').doc(accountId).update(updates);
            setAccounts(accounts.map(a => a.id === accountId ? { ...a, ...updates } : a));
            return true;
        } catch (e) {
            console.error("Error updating account:", e);
            alert("Error updating account: " + e.message);
            return false;
        }
    };

    const updateInitialBalance = async (newBalance) => {
        if (!activeAccountId) return;
        const bal = newBalance; // Store in native currency

        await updateAccount(activeAccountId, { initialBalance: bal.toString() });
    };

    const deleteAccount = async (id) => {
        console.log("App: deleteAccount called with ID:", id);
        if (!user) {
            console.log("App: deleteAccount aborting - no user");
            return;
        }
        if (accounts.length <= 1) {
            console.log("App: deleteAccount aborting - only one account left");
            alert("You must have at least one account.");
            return;
        }

        console.log("App: deleteAccount - prompting for confirmation");
        if (!window.confirm("Are you sure you want to delete this account? All associated trades will be permanently deleted.")) {
            console.log("App: deleteAccount - user cancelled confirmation");
            return;
        }
        console.log("App: deleteAccount - user confirmed deletion");

        try {
            // 1. Delete associated trades - only for this user and this account
            const tradesRef = db.collection('trades')
                .where('userId', '==', user.uid)
                .where('accountId', '==', id);

            const tradesSnap = await tradesRef.get();
            if (!tradesSnap.empty) {
                const batch = db.batch();
                tradesSnap.docs.forEach(doc => batch.delete(doc.ref));
                await batch.commit();
            }

            // 2. Delete account - ensure it belongs to the user
            const accountDoc = await db.collection('accounts').doc(id).get();
            if (accountDoc.exists && accountDoc.data().userId === user.uid) {
                await db.collection('accounts').doc(id).delete();
            } else {
                throw new Error("Account not found or not owned by you.");
            }

            // 3. Update local state
            const remainingAccounts = accounts.filter(a => a.id !== id);
            setAccounts(remainingAccounts);

            if (activeAccountId === id) {
                const nextAcc = remainingAccounts[0];
                setActiveAccountId(nextAcc.id);
                setGlobalBalance(nextAcc.balance);
            }
        } catch (e) {
            console.error("Deletion error details:", e);
            alert("Error deleting account: " + (e.code === 'permission-denied' ? "Missing permissions. Please ensure you are the owner." : e.message));
        }
    };

    const incrementExportCount = async () => {
        if (!user) return;
        const newCount = exportCount + 1;
        setExportCount(newCount);
        try {
            await db.collection('user_settings').doc(user.uid).set({ exportCount: newCount }, { merge: true });
        } catch (e) {
            console.error("Error updating export count:", e);
        }
    };

    const switchAccount = (id) => {
        setActiveAccountId(id);
        const targetAcc = accounts.find(a => a.id === id);
        if (targetAcc) {
            setGlobalBalance(targetAcc.balance);
        }
        setShowAccountManager(false);
    };

    const login = async () => {
        if (!auth) return alert("Firebase not configured!");
        setIsLoggingIn(true);
        const provider = new firebase.auth.GoogleAuthProvider();
        try {
            await auth.signInWithPopup(provider);
        } catch (error) {
            if (
                error?.code === 'auth/popup-blocked' ||
                error?.code === 'auth/operation-not-supported-in-this-environment'
            ) {
                try {
                    await auth.signInWithRedirect(provider);
                    return;
                } catch (redirectError) {
                    alert("Login Failed: " + redirectError.message);
                }
            } else if (error?.code !== 'auth/popup-closed-by-user') {
                alert("Login Failed: " + error.message);
            }
        } finally {
            setIsLoggingIn(false);
        }
    };

    const logout = async () => {
        if (auth) await auth.signOut();
        setTrades([]);
        window.location.reload();
    };

    const addTrade = async (formData) => {
        const e = parseFloat(formData.entry), x = parseFloat(formData.exit), s = parseFloat(formData.sl), t = parseFloat(formData.tp);
        let outcome = 'OPEN';
        if (x) {
            if (formData.type === 'BUY') {
                if (s && x <= s) outcome = 'HIT SL';
                else if (t && x >= t) outcome = 'HIT TP';
                else if (Math.abs(x - e) < (e * 0.0002)) outcome = 'BREAKEVEN';
                else if (x > e) outcome = 'MANUAL WIN';
                else outcome = 'MANUAL LOSS';
            } else {
                if (s && x >= s) outcome = 'HIT SL';
                else if (t && x <= t) outcome = 'HIT TP';
                else if (Math.abs(x - e) < (e * 0.0002)) outcome = 'BREAKEVEN';
                else if (x < e) outcome = 'MANUAL WIN';
                else outcome = 'MANUAL LOSS';
            }
        }

        let contract = 1;
        // FIND CONTRACT SIZE FROM ASSETS
        if (formData.pair.includes('XAU')) contract = 100;
        else if (formData.pair.includes('XAG')) contract = 5000;
        else {
            const assetKey = Object.keys(ASSETS).find(key => ASSETS[key].pairs.includes(formData.pair));
            contract = ASSETS[assetKey]?.contract || 1;
        }

        let pnl = '0.00';
        if (x) {
            const diff = formData.type === 'BUY' ? (x - e) : (e - x);
            if (formData.pair.includes('JPY')) {
                const jpyRate = exchangeRates && exchangeRates['JPY'] ? exchangeRates['JPY'] : 155.0;
                pnl = (diff * formData.lot * (contract / jpyRate)).toFixed(2);
            } else pnl = (diff * formData.lot * contract).toFixed(2);
        }

        // PnL calculated above is already in USD (standardized market value)
        const pnlInUSD = pnl;
        
        // LOCK IN THE EXCHANGE RATE
        const currentRate = (exchangeRates ? exchangeRates[currency] : 1);
        const pnlNative = exchangeRates ? convertForDisplay(pnlInUSD, currency, exchangeRates) : pnlInUSD;

        const newTrade = { 
            ...formData, 
            id: Date.now(), 
            outcome, 
            pnl: pnlInUSD, 
            pnlNative: pnlNative,
            exchangeRate: currentRate,
            currency: currency,
            userId: user ? user.uid : 'guest', 
            accountId: activeAccountId 
        };

        if (user) {
            try {
                const docRef = await db.collection('trades').add(newTrade);
                const tradeWithId = { ...newTrade, id: docRef.id };
                const updatedTrades = [...trades, tradeWithId].sort((a, b) => {
                    const dateA = new Date(a.closeDate || a.openDate || 0);
                    const dateB = new Date(b.closeDate || b.openDate || 0);
                    return dateA - dateB;
                });
                setTrades(updatedTrades);

                // Update Account Balance with PnL (STABLE NATIVE BALANCE)
                if (activeAccountId) {
                    const currentBal = parseFloat(activeAccount.balance);
                    // Add the native PnL to the native balance to avoid drift
                    const newBal = (currentBal + parseFloat(pnlNative)).toString();

                    await db.collection('accounts').doc(activeAccountId).update({ balance: newBal });
                    setAccounts(accounts.map(a => a.id === activeAccountId ? { ...a, balance: newBal } : a));
                    setGlobalBalance(newBal); // Update global view (Note: globalBalance in state will now be in account's native currency)
                }

            } catch (e) {
                alert("Error saving to cloud: " + e.message);
            }
        } else {
            const updatedTrades = [...trades, newTrade].sort((a, b) => {
                const dateA = new Date(a.closeDate || a.openDate || 0);
                const dateB = new Date(b.closeDate || b.openDate || 0);
                return dateA - dateB;
            });
            setTrades(updatedTrades);
        }
    };

    const deleteTrade = async (id) => {
        if (!window.confirm("Are you sure you want to permanently delete this trade from your history log?")) {
            return;
        }
        if (user) {
            try {
                const tradeToDelete = trades.find(t => t.id === id);
                await db.collection('trades').doc(id.toString()).delete();
                setTrades(trades.filter(t => t.id !== id));

                // Revert Account Balance (Subtract PnL)
                if (tradeToDelete && tradeToDelete.accountId) {
                    const acc = accounts.find(a => a.id === tradeToDelete.accountId);
                    if (acc) {
                        const currentBal = parseFloat(acc.balance);
                        // Use native PnL if available, otherwise fallback to current rate conversion
                        const pnlVal = tradeToDelete.pnlNative ? parseFloat(tradeToDelete.pnlNative) : (exchangeRates ? convertForDisplay(tradeToDelete.pnl, acc.currency, exchangeRates) : parseFloat(tradeToDelete.pnl));
                        const newBal = (currentBal - pnlVal).toString();

                        await db.collection('accounts').doc(tradeToDelete.accountId).update({ balance: newBal });
                        setAccounts(accounts.map(a => a.id === tradeToDelete.accountId ? { ...a, balance: newBal } : a));
                        if (activeAccountId === tradeToDelete.accountId) setGlobalBalance(newBal);
                    }
                }
            } catch (e) {
                alert("Error deleting from cloud: " + e.message);
            }
        } else {
            setTrades(trades.filter(t => t.id !== id));
        }
    };

    const NavBtn = ({ id, icon, label }) => (
        <button id={`nav-${id}`} onClick={() => setPage(id)} className={`flex flex-col items-center gap-1 w-full py-4 transition-all duration-300 border-l-4 ${page === id ? 'border-jtg-green bg-jtg-green/10 text-jtg-green font-extrabold' : 'border-transparent text-muted-theme hover:text-main-theme hover:bg-input-theme'}`}>
            <span className={page === id ? 'text-jtg-green' : 'text-muted-theme'}>{icon}</span>
            <span className="text-[10px] font-bold tracking-wider">{label}</span>
        </button>
    );

    if (isAuthLoading) {
        return (
            <div className="flex flex-col items-center justify-center w-screen h-screen bg-app-theme text-main-theme">
                <div className="relative w-20 h-20 flex items-center justify-center mb-6">
                    <div className="absolute inset-0 border-4 border-jtg-green/20 rounded-full"></div>
                    <div className="absolute inset-0 border-4 border-t-jtg-green rounded-full animate-spin"></div>
                    <img src={LOGO_URL} className="w-10 h-10 object-contain animate-pulse" />
                </div>
                <h2 className="text-lg font-black text-main-theme tracking-widest uppercase mb-1">JTG JOURNAL</h2>
                <p className="text-xs text-muted-theme font-bold uppercase tracking-wider">Establishing secure connection...</p>
            </div>
        );
    }

    if (!user) {
        return (
            <div className="relative flex flex-col items-center justify-center w-screen h-screen bg-app-theme text-main-theme overflow-hidden p-6">
                <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-jtg-blue/10 rounded-full blur-[140px] pointer-events-none"></div>
                <div className="absolute bottom-0 left-0 w-[400px] h-[400px] bg-jtg-green/10 rounded-full blur-[120px] pointer-events-none"></div>

                <div className="relative z-10 w-full max-w-md bento-card p-8 md:p-10 shadow-2xl flex flex-col items-center text-center animate-pop text-main-theme">
                    <button
                        onClick={() => window.open('https://www.johnadtradersgroup.name.ng/', '_blank')}
                        className="absolute top-6 left-6 text-muted-theme hover:text-main-theme transition flex items-center gap-1.5 text-xs font-bold"
                    >
                        <Icons.ArrowLeft className="w-3.5 h-3.5" />
                        <span>Go Back</span>
                    </button>

                    <div className="w-20 h-20 mb-6 flex items-center justify-center bg-gradient-to-tr from-[#162C99] to-[#1BA657] p-3 rounded-3xl shadow-lg mt-4">
                        <img src={LOGO_URL} className="w-full h-full object-contain" />
                    </div>

                    <h1 className="text-2xl font-black text-main-theme tracking-tight leading-none mb-1">JTG JOURNAL</h1>
                    <p className="text-[#1BA657] text-[10px] font-black uppercase tracking-[0.2em] mb-6">Stop Gambling. Start Journaling.</p>
                    
                    <p className="text-muted-theme text-sm leading-relaxed mb-8">
                        The ultimate position calculator and analytical trade journal for disciplined traders. Elevate your performance, manage your risk, and pass challenges consistently.
                    </p>

                    <button
                        onClick={login}
                        disabled={isLoggingIn}
                        className="w-full py-4 bg-jtg-blue hover:bg-blue-700 text-white font-extrabold text-sm tracking-widest rounded-full transition-all shadow-xl hover:shadow-blue-500/25 flex items-center justify-center gap-3 active:scale-[0.98]"
                    >
                        {isLoggingIn ? (
                            <>
                                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                                SECURING ACCESS...
                            </>
                        ) : (
                            <>
                                <Icons.Google />
                                SIGN IN WITH GOOGLE
                            </>
                        )}
                    </button>

                    {/* Mobile App Download / iOS Web App Button */}
                    {!isStandalone && (
                        <div className="w-full mt-3 space-y-2">
                            {isAndroid ? (
                                <a
                                    href="/api/download-android"
                                    download="JTG-Journal.apk"
                                    className="w-full py-3 px-4 bg-[#1BA657]/15 hover:bg-[#1BA657]/25 border border-[#1BA657]/40 text-jtg-green font-extrabold text-xs tracking-wider rounded-full transition-all flex items-center justify-center gap-2 uppercase active:scale-[0.98]"
                                >
                                    <Icons.Download />
                                    <span>Download Android App (.apk)</span>
                                </a>
                            ) : isIOS ? (
                                <button
                                    type="button"
                                    onClick={() => setShowMobileAppModal(true)}
                                    className="w-full py-3 px-4 bg-input-theme hover:bg-jtg-blue/10 border border-theme text-main-theme font-extrabold text-xs tracking-wider rounded-full transition-all flex items-center justify-center gap-2 uppercase active:scale-[0.98]"
                                >
                                    <Icons.Smartphone className="w-4 h-4 text-jtg-blue" />
                                    <span>Add iPhone / iPad Web App</span>
                                </button>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => setShowMobileAppModal(true)}
                                    className="w-full py-3 px-4 bg-input-theme hover:border-jtg-green/40 border border-theme text-main-theme font-bold text-xs tracking-wider rounded-full transition-all flex items-center justify-center gap-2 uppercase active:scale-[0.98]"
                                >
                                    <Icons.Smartphone className="w-4 h-4 text-jtg-green" />
                                    <span>Download Mobile App (Android / iOS)</span>
                                </button>
                            )}
                            <p className="text-[10px] text-muted-theme font-medium">
                                {isIOS
                                    ? 'iPhone & iPad use the synced Web App version via Safari.'
                                    : 'Accounts sync automatically between website & mobile app.'}
                            </p>
                        </div>
                    )}

                    <p className="text-[9px] text-muted-theme uppercase font-bold tracking-wider mt-6">
                        Authorized Access Only &bull; Secured by Firebase
                    </p>
                </div>

                {showMobileAppModal && (
                    <MobileAppModal
                        close={() => setShowMobileAppModal(false)}
                        deferredPrompt={deferredInstallPrompt}
                        onInstallPromptUsed={() => setDeferredInstallPrompt(null)}
                    />
                )}
            </div>
        );
    }

    return (
        <div className="flex w-full h-full bg-app-theme text-main-theme overflow-hidden">
            {/* DESKTOP SIDEBAR (Hideable & Clean Fintech Design) */}
            <div className={`hidden md:flex ${isSidebarOpen ? 'w-64 lg:w-72' : 'w-0 p-0 border-r-0 overflow-hidden opacity-0 pointer-events-none'} bg-sidebar-theme border-r border-theme flex-col py-6 px-4 z-20 shrink-0 h-full overflow-y-auto custom-scroll justify-between transition-all duration-300 ease-in-out`}>
                <div>
                    {/* Top Brand Bar */}
                    <div className="flex items-center justify-between mb-6 px-1">
                        <div className="flex items-center gap-2 overflow-hidden">
                            {/* Back arrow to left of logo */}
                            <button 
                                onClick={() => window.open('https://www.johnadtradersgroup.name.ng/', '_blank')}
                                className="text-muted-theme hover:text-main-theme transition p-1 hover:bg-input-theme rounded-lg active:scale-95 shrink-0"
                                title="Back to Ecosystem"
                            >
                                <Icons.ArrowLeft className="w-3.5 h-3.5" />
                            </button>
                            {/* Logo with no background */}
                            <img src={LOGO_URL} className="w-7 h-7 object-contain shrink-0" onError={(e) => e.target.style.display = 'none'} />
                            <span className="text-sm font-black text-main-theme tracking-tight truncate">JTG JOURNAL</span>
                        </div>

                        <div className="flex items-center shrink-0">
                            {/* Hide Sidebar Button (Antigravity Style) */}
                            <button
                                onClick={toggleSidebar}
                                className="p-1.5 text-muted-theme hover:text-main-theme hover:bg-input-theme rounded-xl border border-transparent hover:border-theme transition active:scale-95"
                                title="Collapse Sidebar"
                                aria-label="Collapse Sidebar"
                            >
                                <Icons.Sidebar className="w-3.5 h-3.5" />
                            </button>
                        </div>
                    </div>

                    {/* Navigation Section */}
                    <div className="space-y-1 mb-6">
                        <p className="text-[10px] font-extrabold text-muted-theme uppercase tracking-widest px-2 mb-2">Core Tools</p>
                        {[
                            { id: 'calc', label: 'Position Calculator', icon: <Icons.Calculator /> },
                            { id: 'journal', label: 'Trade Entry', icon: <Icons.Journal /> },
                            { id: 'trades', label: 'Trade History Logs', icon: <Icons.List /> },
                            { id: 'calendar', label: 'Performance Calendar', icon: <Icons.Calendar /> },
                            { id: 'perf', label: 'Evolution Analytics', icon: <Icons.Chart /> }
                        ].map(item => {
                            const isActive = page === item.id;
                            return (
                                <button
                                    key={item.id}
                                    id={`sidebar-nav-${item.id}`}
                                    onClick={() => setPage(item.id)}
                                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-full text-xs font-bold transition-all duration-200 ${
                                        isActive 
                                            ? 'bg-jtg-blue text-white shadow-md shadow-jtg-blue/20' 
                                            : 'text-muted-theme hover:text-main-theme hover:bg-input-theme'
                                    }`}
                                >
                                    <span className={isActive ? 'text-white' : 'text-muted-theme'}>{item.icon}</span>
                                    <span className="truncate">{item.label}</span>
                                    {isActive && <span className="ml-auto w-1.5 h-1.5 rounded-full bg-white shrink-0"></span>}
                                </button>
                            );
                        })}
                    </div>

                    {/* Account Switcher & MT5 Section */}
                    {user && (
                        <div className="space-y-2 mb-6">
                            <p className="text-[10px] font-extrabold text-muted-theme uppercase tracking-widest px-2 mb-1">Trading Accounts</p>
                            <button
                                id="account-switcher-button"
                                onClick={() => setShowAccountManager(true)}
                                className="w-full bg-input-theme border border-theme rounded-2xl p-3 flex items-center justify-between hover:border-jtg-green/40 transition group active:scale-[0.98]"
                            >
                                <div className="flex items-center gap-2.5 overflow-hidden text-left">
                                    <div className="w-7 h-7 rounded-full bg-jtg-green/15 text-jtg-green flex items-center justify-center shrink-0">
                                        <Icons.User className="w-3.5 h-3.5" />
                                    </div>
                                    <div className="overflow-hidden">
                                        <p id="active-account-name" className="text-xs font-bold text-main-theme truncate">
                                            {accounts.find(a => a.id === activeAccountId)?.name || 'Account'}
                                        </p>
                                        <p className="text-[10px] text-muted-theme font-mono font-medium">
                                            {currency} &bull; {accounts.find(a => a.id === activeAccountId)?.type || 'Personal'}
                                        </p>
                                    </div>
                                </div>
                                <Icons.ChevronRight className="w-4 h-4 text-muted-theme group-hover:translate-x-0.5 transition-transform shrink-0" />
                            </button>

                            <button
                                id="mt5-sync-button"
                                onClick={() => setShowSyncModal(true)}
                                className="w-full bg-jtg-blue/10 border border-jtg-blue/25 hover:bg-jtg-blue/20 rounded-2xl p-2.5 flex items-center justify-between transition group active:scale-[0.98]"
                            >
                                <div className="flex items-center gap-2">
                                    <div className="w-6 h-6 rounded-full bg-jtg-blue text-white flex items-center justify-center text-xs shrink-0">
                                        <Icons.Zap className="w-3.5 h-3.5" />
                                    </div>
                                    <span className="text-xs font-bold text-jtg-blue truncate">MT5 Auto-Sync</span>
                                </div>
                                <span className="text-[10px] font-extrabold text-jtg-blue bg-jtg-blue/15 px-2 py-0.5 rounded-full shrink-0">LIVE</span>
                            </button>

                            {!isStandalone && (
                                <button
                                    id="mobile-app-download-button"
                                    onClick={() => setShowMobileAppModal(true)}
                                    className="w-full bg-jtg-green/10 border border-jtg-green/25 hover:bg-jtg-green/20 rounded-2xl p-2.5 flex items-center justify-between transition group active:scale-[0.98]"
                                >
                                    <div className="flex items-center gap-2">
                                        <div className="w-6 h-6 rounded-full bg-jtg-green text-black flex items-center justify-center text-xs shrink-0">
                                            <Icons.Smartphone className="w-3.5 h-3.5" />
                                        </div>
                                        <span className="text-xs font-bold text-jtg-green truncate">Mobile App</span>
                                    </div>
                                    <span className="text-[10px] font-extrabold text-jtg-green bg-jtg-green/15 px-2 py-0.5 rounded-full shrink-0">SYNC</span>
                                </button>
                            )}
                        </div>
                    )}
                </div>

                {/* Bottom Section: Plan Tier Status, Theme Toggle, Settings, Logout */}
                <div className="pt-4 border-t border-theme space-y-3">
                    {/* Active Plan Tier Card in Left Panel */}
                    <div 
                        onClick={() => setShowPremiumUpgradeModal(true)}
                        className={`cursor-pointer rounded-2xl p-3 flex items-center justify-between border transition-all active:scale-95 shadow-sm ${
                            currentPlanTier === 'diamond'
                                ? 'bg-gradient-to-r from-cyan-950/40 to-blue-950/40 border-cyan-400/40 hover:border-cyan-400'
                                : currentPlanTier === 'gold'
                                ? 'bg-amber-500/10 border-amber-500/30 hover:border-amber-500/60'
                                : 'bg-input-theme border-theme hover:border-jtg-green/40'
                        }`}
                        title="Click to view Gold and Diamond plans"
                    >
                        <div className="flex items-center gap-3">
                            <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                                currentPlanTier === 'diamond' ? 'bg-cyan-500/20 text-cyan-300' :
                                currentPlanTier === 'gold' ? 'bg-amber-500/20 text-amber-400' :
                                'bg-slate-800 text-slate-400'
                            }`}>
                                {currentPlanTier === 'diamond' ? <Icons.Diamond className="w-4 h-4 text-cyan-400" /> :
                                 currentPlanTier === 'gold' ? <Icons.Star className="w-4 h-4 text-amber-400" /> :
                                 <Icons.Zap className="w-4 h-4 text-jtg-green" />}
                            </div>
                            <div className="text-left">
                                <p className="text-[9px] font-extrabold uppercase tracking-widest text-muted-theme">Current Plan</p>
                                <p className={`text-xs font-black ${
                                    currentPlanTier === 'diamond' ? 'text-cyan-300' :
                                    currentPlanTier === 'gold' ? 'text-amber-400' :
                                    'text-main-theme'
                                }`}>
                                    {currentPlanTier === 'diamond' ? 'Diamond Tier' :
                                     currentPlanTier === 'gold' ? 'Gold Tier' :
                                     'Free Basic Tier'}
                                </p>
                            </div>
                        </div>
                        <span className="text-[9px] font-extrabold uppercase px-2 py-0.5 rounded-md border bg-input-theme border-theme text-muted-theme">
                            {currentPlanTier === 'free' ? 'UPGRADE' : 'TIERS'}
                        </span>
                    </div>

                    {/* Quick Utility Buttons: Light/Dark Mode, Settings, Logout */}
                    <div className="grid grid-cols-3 gap-2">
                        <button 
                            id="theme-toggle-button"
                            onClick={toggleTheme}
                            className="flex flex-col items-center justify-center gap-1 bg-input-theme border border-theme hover:border-jtg-green/40 py-2.5 px-1 rounded-2xl text-muted-theme hover:text-main-theme transition active:scale-95 shadow-sm"
                            title={theme === 'dark' ? "Switch to Light Mode" : "Switch to Dark Mode"}
                        >
                            {theme === 'dark' ? <Icons.Sun className="w-4 h-4 text-amber-400" /> : <Icons.Moon className="w-4 h-4 text-jtg-blue" />}
                            <span className="text-[9px] font-black uppercase tracking-wider">{theme === 'dark' ? 'Light' : 'Dark'}</span>
                        </button>

                        <button 
                            id="settings-button" 
                            onClick={() => setShowSettingsModal(true)} 
                            className="flex flex-col items-center justify-center gap-1 bg-input-theme border border-theme hover:border-jtg-blue/40 py-2.5 px-1 rounded-2xl text-muted-theme hover:text-main-theme transition active:scale-95 shadow-sm" 
                            title="Platform Settings"
                        >
                            <Icons.Settings className="w-4 h-4 text-jtg-blue" />
                            <span className="text-[9px] font-black uppercase tracking-wider">Settings</span>
                        </button>

                        <button 
                            onClick={logout} 
                            className="flex flex-col items-center justify-center gap-1 bg-input-theme border border-theme hover:border-red-500/40 py-2.5 px-1 rounded-2xl text-muted-theme hover:text-red-500 transition active:scale-95 shadow-sm" 
                            title="Logout"
                        >
                            <Icons.X className="w-4 h-4" />
                            <span className="text-[9px] font-black uppercase tracking-wider">Logout</span>
                        </button>
                    </div>
                </div>
            </div>

            {/* MOBILE HEADER */}
            <div className="md:hidden fixed top-0 w-full bg-sidebar-theme/95 backdrop-blur z-30 border-b border-theme p-4 flex justify-between items-center h-16 shadow-sm">
                <div className="flex items-center gap-3">
                    <button
                        onClick={() => window.open('https://www.johnadtradersgroup.name.ng/', '_blank')}
                        className="text-muted-theme hover:text-main-theme p-1 hover:bg-input-theme rounded-lg transition active:scale-90"
                        title="Back to Ecosystem"
                        aria-label="Back to Ecosystem"
                    >
                        <Icons.ArrowLeft className="w-4 h-4" />
                    </button>
                    <div className="flex items-center gap-2">
                        <div className="w-6 h-6"><img src={LOGO_URL} className="w-full h-full object-contain" onError={(e) => e.target.style.display = 'none'} /></div>
                        <span className="text-sm font-black text-jtg-blue tracking-wide">JTG <span className="text-jtg-green">JOURNAL</span></span>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    <button
                        onClick={() => setShowPremiumUpgradeModal(true)}
                        className={`px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-wider flex items-center gap-1 border transition active:scale-95 ${
                            currentPlanTier === 'diamond' ? 'bg-cyan-500/15 text-cyan-300 border-cyan-400/40' :
                            currentPlanTier === 'gold' ? 'bg-amber-500/15 text-amber-400 border-amber-500/40' :
                            'bg-[#1BA657]/15 text-[#1BA657] border-[#1BA657]/40 animate-pulse'
                        }`}
                        title="View Gold & Diamond Plans"
                    >
                        {currentPlanTier === 'diamond' ? <Icons.Diamond className="w-3 h-3 text-cyan-400" /> :
                         currentPlanTier === 'gold' ? <Icons.Star className="w-3 h-3 text-amber-400" /> :
                         <Icons.Zap className="w-3 h-3 text-jtg-green" />}
                        <span>{currentPlanTier === 'diamond' ? 'DIAMOND' : (currentPlanTier === 'gold' ? 'GOLD' : 'TIERS')}</span>
                    </button>
                    <button
                        onClick={toggleTheme}
                        className="p-2 text-main-theme transition-colors bg-input-theme border border-theme rounded-full flex items-center justify-center active:scale-95"
                        title={theme === 'dark' ? "Switch to Light Mode" : "Switch to Dark Mode"}
                    >
                        {theme === 'dark' ? <Icons.Sun className="w-4 h-4 text-amber-400" /> : <Icons.Moon className="w-4 h-4 text-jtg-blue" />}
                    </button>
                    <button
                        onClick={() => setShowMobileDrawer(true)}
                        className="p-2 text-main-theme transition-colors bg-input-theme border border-theme rounded-full flex items-center justify-center active:scale-95"
                        aria-label="Open Menu"
                    >
                        <Icons.Menu />
                    </button>
                </div>
            </div>

            {/* MOBILE BOTTOM NAV */}
            <div className="md:hidden fixed bottom-0 w-full bg-sidebar-theme border-t border-theme z-30 flex justify-around pb-safe h-20 items-center shadow-lg">
                <button id="mobile-nav-calc" onClick={() => setPage('calc')} className={`p-2 flex flex-col items-center ${page === 'calc' ? 'text-jtg-green font-bold' : 'text-muted-theme'}`}><Icons.Calculator /><span className="text-[9px] font-bold mt-1">Calc</span></button>
                <button id="mobile-nav-journal" onClick={() => setPage('journal')} className={`p-2 flex flex-col items-center ${page === 'journal' ? 'text-jtg-green font-bold' : 'text-muted-theme'}`}><Icons.Journal /><span className="text-[9px] font-bold mt-1">Entry</span></button>
                <button id="mobile-nav-trades" onClick={() => setPage('trades')} className={`p-2 flex flex-col items-center ${page === 'trades' ? 'text-jtg-green font-bold' : 'text-muted-theme'}`}><Icons.List /><span className="text-[9px] font-bold mt-1">Trades</span></button>
                <button id="mobile-nav-calendar" onClick={() => setPage('calendar')} className={`p-2 flex flex-col items-center ${page === 'calendar' ? 'text-jtg-green font-bold' : 'text-muted-theme'}`}><Icons.Calendar /><span className="text-[9px] font-bold mt-1">Calendar</span></button>
                <button id="mobile-nav-perf" onClick={() => setPage('perf')} className={`p-2 flex flex-col items-center ${page === 'perf' ? 'text-jtg-green font-bold' : 'text-muted-theme'}`}><Icons.Chart /><span className="text-[9px] font-bold mt-1">Analytics</span></button>
            </div>

            {/* MAIN CONTENT AREA */}
            <main className="flex-1 relative h-full w-full overflow-hidden flex flex-col">
                {/* DESKTOP TOP CAPSULE NAVIGATION BAR */}
                <div className="hidden md:flex items-center justify-between px-6 lg:px-8 py-3.5 border-b border-theme bg-app-theme shrink-0 z-20 gap-4">
                    {/* Left: Brand (only visible when sidebar collapsed) */}
                    <div className="flex items-center gap-3 shrink-0">
                        {!isSidebarOpen && (
                            <div className="flex items-center gap-2 animate-pop">
                                <button
                                    onClick={toggleSidebar}
                                    className="p-1.5 rounded-xl bg-input-theme border border-theme text-muted-theme hover:text-main-theme hover:border-jtg-green/40 transition active:scale-95 flex items-center justify-center"
                                    title="Show Left Panel"
                                    aria-label="Show Left Panel"
                                >
                                    <Icons.Sidebar className="w-4 h-4" />
                                </button>
                                <img src={LOGO_URL} className="w-6 h-6 object-contain" />
                                <span className="text-sm font-black text-main-theme tracking-tight whitespace-nowrap">JTG JOURNAL</span>
                            </div>
                        )}
                    </div>

                    {/* Center: Centralized Capsule Navigation Pills */}
                    <div className="flex-1 flex justify-center px-2">
                        <div className="flex items-center gap-1.5 bg-input-theme p-1.5 rounded-full border border-theme shadow-sm">
                            {[
                                { id: 'calc', label: 'Calculator' },
                                { id: 'journal', label: 'Trade Entry' },
                                { id: 'trades', label: 'Trade Logs' },
                                { id: 'calendar', label: 'Calendar' },
                                { id: 'perf', label: 'Analytics' }
                            ].map(tab => (
                                <button
                                    key={tab.id}
                                    onClick={() => setPage(tab.id)}
                                    className={`capsule-pill ${page === tab.id ? 'capsule-pill-active' : 'capsule-pill-inactive'}`}
                                >
                                    {tab.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Right: User Profile Pill */}
                    <div className="flex items-center gap-3 shrink-0">
                        {/* User Profile Pill */}
                        <div className="flex items-center gap-2">
                            <div className={`w-9 h-9 rounded-full bg-jtg-blue text-white flex items-center justify-center font-black text-xs relative shadow-sm ${
                                currentPlanTier === 'diamond' ? 'ring-2 ring-cyan-400 shadow-[0_0_15px_rgba(6,182,212,0.6)]' :
                                currentPlanTier === 'gold' ? 'ring-2 ring-amber-400 shadow-[0_0_12px_rgba(234,179,8,0.6)]' : ''
                            }`}>
                                {username ? username[0].toUpperCase() : (user?.email ? user.email[0].toUpperCase() : 'U')}
                            </div>
                            <div className="hidden lg:block text-left">
                                <p className="text-xs font-black text-main-theme leading-none truncate max-w-[120px]">
                                    {username ? `@${username}` : (user?.email?.split('@')[0] || 'Trader')}
                                </p>
                                <p className="text-[10px] text-muted-theme font-medium leading-tight mt-0.5 truncate max-w-[120px]">
                                    {user?.email || 'Active'}
                                </p>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Main Scrollable Canvas */}
                <div className="flex-1 relative w-full h-full overflow-hidden">
                    <div className="absolute inset-0 bg-app-theme w-full h-full overflow-hidden">
                        {/* Background Subtle Elements */}
                        <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-jtg-blue/5 rounded-full blur-[140px] pointer-events-none"></div>
                        <div className="absolute bottom-0 left-0 w-[400px] h-[400px] bg-jtg-green/5 rounded-full blur-[120px] pointer-events-none"></div>

                        {/* Scrollable Container */}
                        <div className="w-full h-full overflow-y-auto custom-scroll pt-20 pb-24 md:pt-6 md:pb-8 px-4 md:px-8">
                            {/* Dashboard Greeting & Quick Actions Header */}
                            <div className="hidden md:flex justify-between items-center mb-6">
                                <div>
                                    <h1 className="text-2xl font-black text-main-theme tracking-tight">
                                        {page === 'calc' && 'Financial & Risk Overview'}
                                        {page === 'journal' && 'Trade Journal & Setup Logger'}
                                        {page === 'trades' && 'Trade History & Performance Logs'}
                                        {page === 'calendar' && 'Performance & Profit Calendar'}
                                        {page === 'perf' && 'Evolution & Growth Analytics'}
                                    </h1>
                                    <p className="text-xs text-muted-theme mt-0.5">
                                        Overview &gt; {page === 'calc' ? 'Position Size Calculator' : page === 'journal' ? 'New Trade Entry' : page === 'trades' ? 'Historical Records' : page === 'calendar' ? 'Aggregated Cadence' : 'Institutional Metrics'}
                                    </p>
                                </div>

                                <div className="flex items-center gap-3">
                                    <button
                                        onClick={() => setPage(page === 'journal' ? 'calc' : 'journal')}
                                        className="capsule-pill bg-jtg-green hover:bg-emerald-600 text-white shadow-md shadow-jtg-green/20 flex items-center gap-1.5 active:scale-95"
                                    >
                                        <Icons.Plus className="w-3.5 h-3.5" />
                                        <span>{page === 'journal' ? 'Open Calculator' : 'Log Trade'}</span>
                                    </button>
                                </div>
                            </div>

                            <div key={page} className="w-full animate-page-enter">
                                {page === 'calc' && <Calculator globalBalance={globalBalance} currencySymbol={currencySymbol} currency={currency} exchangeRates={exchangeRates} ratesLoading={ratesLoading} activeAccount={activeAccount} username={username} user={user} />}
                                {page === 'journal' && <Journal addTrade={addTrade} accountType={activeAccount?.type} />}
                                {page === 'trades' && (
                                    <TradeList
                                        trades={trades}
                                        deleteTrade={deleteTrade}
                                        isPremium={isPremium}
                                        triggerUpgrade={() => setShowPremiumUpgradeModal(true)}
                                        exportCount={exportCount}
                                        incrementExportCount={incrementExportCount}
                                        currencySymbol={currencySymbol}
                                        currency={currency}
                                        exchangeRates={exchangeRates}
                                        ratesLoading={ratesLoading}
                                        activeAccount={activeAccount}
                                        username={username}
                                    />
                                )}

                                {page === 'calendar' && <CalendarView trades={trades} currency={currency} currencySymbol={currencySymbol} exchangeRates={exchangeRates} />}
                                {page === 'perf' && <Performance key={activeAccountId || 'default'} trades={trades} withdrawals={withdrawals} deposits={deposits} activeAccount={activeAccount} globalInitialBalance={activeAccount?.initialBalance} globalBalance={activeAccount ? activeAccount.balance : globalBalance} updateGlobalBalance={updateGlobalBalance} updateInitialBalance={updateInitialBalance} currencySymbol={currencySymbol} currency={currency} exchangeRates={exchangeRates} ratesLoading={ratesLoading} userSettings={userSettings} />}
                            </div>
                        </div>
                    </div>
                </div>
            </main>

            {/* MODALS */}
            {showAccountManager && (
                <AccountManager
                    accounts={accounts}
                    activeAccountId={activeAccountId}
                    switchAccount={switchAccount}
                    addAccount={addAccount}
                    deleteAccount={deleteAccount}
                    close={() => setShowAccountManager(false)}
                    isPremium={isPremium}
                    userSettings={{
                        ...userSettings,
                        email: user?.email || userSettings?.email || '',
                        username: username || userSettings?.username || '',
                        planTier: currentPlanTier
                    }}
                    triggerUpgrade={() => setShowPremiumUpgradeModal(true)}
                    currencySymbol={currencySymbol}
                    currency={currency}
                    exchangeRates={exchangeRates}
                    withdrawFunds={withdrawFunds}
                    depositFunds={depositFunds}
                    withdrawals={withdrawals}
                    deposits={deposits}
                    updateAccount={updateAccount}
                    userId={user?.uid}
                />
            )}

            {showUsernameModal && user && (
                <UsernameModal
                    user={user}
                    onUsernameSet={(name) => {
                        setUsername(name);
                        setShowUsernameModal(false);
                        setTimeout(() => setShowTourPrompt(true), 500);
                    }}
                />
            )}

            {showSyncModal && user && (
                <Mt5IntegrationModal
                    user={user}
                    isPremium={isPremium}
                    userSettings={{
                        ...userSettings,
                        email: user?.email || userSettings?.email || '',
                        username: username || userSettings?.username || '',
                        planTier: currentPlanTier
                    }}
                    triggerUpgrade={() => setShowPremiumUpgradeModal(true)}
                    close={() => setShowSyncModal(false)}
                />
            )}

            {showPremiumUpgradeModal && user && (
                <PremiumUpgradeModal
                    user={user}
                    userSettings={{
                        ...userSettings,
                        email: user?.email || userSettings?.email || '',
                        username: username || userSettings?.username || '',
                        planTier: currentPlanTier
                    }}
                    close={() => setShowPremiumUpgradeModal(false)}
                    onSuccess={(newSettings) => {
                        setIsPremium(newSettings.isPremium);
                    }}
                />
            )}



            {/* Unified Settings Modal */}
            {showSettingsModal && (
                <SettingsModal
                    user={user}
                    userSettings={userSettings}
                    username={username}
                    setUsername={setUsername}
                    isPremium={isPremium}
                    planTier={currentPlanTier}
                    triggerUpgrade={() => setShowPremiumUpgradeModal(true)}
                    close={() => setShowSettingsModal(false)}
                    logout={logout}
                    remindersEnabled={remindersEnabled}
                    setRemindersEnabled={setRemindersEnabled}
                    reminderTime={reminderTime}
                    setReminderTime={setReminderTime}
                    startTour={() => startAppTour()}
                    openMobileApp={() => setShowMobileAppModal(true)}
                />
            )}

            {/* Mobile App Download & Sync Modal */}
            {showMobileAppModal && (
                <MobileAppModal
                    close={() => setShowMobileAppModal(false)}
                    deferredPrompt={deferredInstallPrompt}
                    onInstallPromptUsed={() => setDeferredInstallPrompt(null)}
                />
            )}

            {/* Onboarding Tour Prompt */}
            {showTourPrompt && user && (
                <OnboardingTourPopup
                    user={user}
                    startTour={() => startAppTour()}
                    close={() => setShowTourPrompt(false)}
                />
            )}

                    {/* MOBILE DRAWER */}
            {showMobileDrawer && (
                <div className="md:hidden fixed inset-0 z-50 flex justify-end">
                    {/* Backdrop */}
                    <div 
                        className="fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity duration-300 animate-fade-in"
                        onClick={() => setShowMobileDrawer(false)}
                    ></div>

                    {/* Drawer Content */}
                    <div className="relative w-80 max-w-[85vw] h-full bg-sidebar-theme border-l border-theme p-6 flex flex-col justify-between shadow-2xl overflow-y-auto custom-scroll animate-slide-in text-main-theme">
                        {/* Drawer Header */}
                        <div>
                            <div className="flex justify-between items-center mb-8 pb-4 border-b border-theme">
                                <div className="flex items-center gap-2">
                                    <div className="w-6 h-6"><img src={LOGO_URL} className="w-full h-full object-contain" onError={(e) => e.target.style.display = 'none'} /></div>
                                    <span className="text-sm font-bold text-main-theme tracking-wide">JTG <span className="text-jtg-green">JOURNAL</span></span>
                                </div>
                                <button 
                                    onClick={() => setShowMobileDrawer(false)} 
                                    className="p-1 text-muted-theme hover:text-main-theme transition"
                                >
                                    <Icons.X />
                                </button>
                            </div>

                            {/* User Profile Info */}
                            <div className="mb-8 p-4 bg-input-theme border border-theme rounded-xl flex items-center gap-3">
                                <div className="w-10 h-10 rounded-full bg-jtg-green text-black flex items-center justify-center font-bold text-sm shrink-0">
                                    {username ? username[0].toUpperCase() : (user ? user.email[0].toUpperCase() : 'G')}
                                </div>
                                <div className="overflow-hidden">
                                    {username && <p className="text-sm font-black text-jtg-green truncate">@{username}</p>}
                                    <p className="text-xs font-bold text-muted-theme truncate">{user ? user.email : ''}</p>
                                    <div className="flex gap-1.5 items-center mt-1.5">
                                        {currentPlanTier === 'diamond' ? (
                                            <span className="bg-cyan-500/20 border border-cyan-400/50 text-cyan-300 text-[8px] font-extrabold px-2 py-0.5 rounded tracking-wider uppercase flex items-center gap-1">
                                                <Icons.Diamond className="w-2.5 h-2.5 text-cyan-400" />
                                                DIAMOND TIER
                                            </span>
                                        ) : currentPlanTier === 'gold' ? (
                                            <span className="bg-amber-500/20 border border-amber-500/50 text-amber-400 text-[8px] font-extrabold px-2 py-0.5 rounded tracking-wider uppercase flex items-center gap-1">
                                                <Icons.Star className="w-2.5 h-2.5 text-amber-400" />
                                                GOLD TIER
                                            </span>
                                        ) : (
                                            <span className="bg-slate-800 text-slate-400 text-[8px] font-extrabold px-2 py-0.5 rounded tracking-wider uppercase">FREE TIER</span>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Section: Account Switcher & Sync */}
                            <div className="space-y-3 mb-6">
                                <p className="text-[10px] font-extrabold text-muted-theme uppercase tracking-widest px-1">Trading Accounts</p>
                                <div className="grid grid-cols-2 gap-2">
                                    <button
                                        onClick={() => {
                                            setShowMobileDrawer(false);
                                            setShowAccountManager(true);
                                        }}
                                        className="bg-jtg-green/10 border border-jtg-green/30 rounded-xl p-3 flex flex-col items-center gap-1.5 hover:bg-jtg-green/20 transition active:scale-95"
                                    >
                                        <span className="text-jtg-green"><Icons.User /></span>
                                        <span className="text-[10px] font-bold text-main-theme max-w-full truncate">
                                            {accounts.find(a => a.id === activeAccountId)?.name || 'Accounts'}
                                        </span>
                                    </button>
                                    <button
                                        onClick={() => {
                                            setShowMobileDrawer(false);
                                            setShowSyncModal(true);
                                        }}
                                        className="bg-jtg-blue/10 border border-jtg-blue/30 rounded-xl p-3 flex flex-col items-center gap-1.5 hover:bg-jtg-blue/20 transition active:scale-95"
                                    >
                                        <span className="text-jtg-green"><Icons.Key /></span>
                                        <span className="text-[10px] font-bold text-main-theme max-w-full truncate">
                                            MT5 Sync
                                        </span>
                                    </button>
                                </div>
                            </div>

                            {/* Section: App Settings & Tools */}
                            <div className="space-y-2 mb-6">
                                <p className="text-[10px] font-extrabold text-muted-theme uppercase tracking-widest px-1">Options & Utilities</p>
                                
                                {/* Settings Hub Button */}
                                <button 
                                    onClick={() => {
                                        setShowMobileDrawer(false);
                                        setShowSettingsModal(true);
                                    }} 
                                    className="w-full bg-input-theme border border-theme hover:bg-card-theme rounded-xl p-3.5 flex items-center justify-between transition group active:scale-[0.98]"
                                >
                                    <div className="flex items-center gap-3">
                                        <span className="text-jtg-green"><Icons.Settings /></span>
                                        <span className="text-xs font-bold text-main-theme">Platform Settings</span>
                                    </div>
                                    <Icons.ChevronRight />
                                </button>

                                {/* Mobile App Download / iOS Web App Button */}
                                {!isStandalone && (
                                    isAndroid ? (
                                        <a
                                            href="/api/download-android"
                                            download="JTG-Journal.apk"
                                            onClick={() => setShowMobileDrawer(false)}
                                            className="w-full bg-jtg-green/15 border border-jtg-green/40 hover:bg-jtg-green/25 rounded-xl p-3.5 flex items-center justify-between transition group active:scale-[0.98]"
                                        >
                                            <div className="flex items-center gap-3">
                                                <span className="text-jtg-green"><Icons.Download /></span>
                                                <div className="text-left">
                                                    <span className="text-xs font-bold text-main-theme block">Download Android App</span>
                                                    <span className="text-[10px] text-jtg-green font-semibold">Syncs live with website</span>
                                                </div>
                                            </div>
                                            <Icons.ChevronRight />
                                        </a>
                                    ) : (
                                        <button
                                            onClick={() => {
                                                setShowMobileDrawer(false);
                                                setShowMobileAppModal(true);
                                            }}
                                            className="w-full bg-input-theme border border-theme hover:bg-card-theme rounded-xl p-3.5 flex items-center justify-between transition group active:scale-[0.98]"
                                        >
                                            <div className="flex items-center gap-3">
                                                <span className="text-jtg-blue"><Icons.Smartphone className="w-4 h-4" /></span>
                                                <div className="text-left">
                                                    <span className="text-xs font-bold text-main-theme block">
                                                        {isIOS ? 'iPhone / iPad Web App' : 'Download Mobile App'}
                                                    </span>
                                                    <span className="text-[10px] text-muted-theme font-semibold">
                                                        {isIOS ? 'Add to Home Screen' : 'Android APK & iOS Sync'}
                                                    </span>
                                                </div>
                                            </div>
                                            <Icons.ChevronRight />
                                        </button>
                                    )
                                )}

                                {/* Go Premium Upgrade Button */}
                                {!isPremium && (
                                    <button 
                                        onClick={() => {
                                            setShowMobileDrawer(false);
                                            setShowPremiumUpgradeModal(true);
                                        }} 
                                        className="w-full bg-gradient-to-r from-amber-500 to-yellow-500 text-black font-extrabold text-xs uppercase tracking-wider p-3 rounded-xl shadow-lg transition hover:brightness-110 active:scale-95 mt-4 flex items-center justify-center gap-1.5"
                                    >
                                        <Icons.Star className="w-3.5 h-3.5" />
                                        <span>Upgrade to Gold Tier</span>
                                    </button>
                                )}
                            </div>
                        </div>

                        {/* Drawer Footer */}
                        <div className="border-t border-theme pt-4 flex flex-col gap-3">
                            <button 
                                onClick={() => {
                                    setShowMobileDrawer(false);
                                    logout();
                                }} 
                                className="w-full bg-red-500/10 hover:bg-red-500/20 text-red-500 border border-red-500/30 rounded-xl py-3 text-xs font-bold transition active:scale-95"
                            >
                                Logout Account
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>

    );
};

export default App;
