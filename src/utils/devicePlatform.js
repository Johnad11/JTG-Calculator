export const getDevicePlatform = () => {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') {
        return { isAndroid: false, isIOS: false, isStandalone: false, isDesktop: true };
    }

    const ua = navigator.userAgent || '';
    const isAndroid = /android/i.test(ua);
    const isIOS =
        /iPad|iPhone|iPod/i.test(ua) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

    const isStandalone =
        (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
        window.navigator.standalone === true ||
        document.referrer.includes('android-app://');

    return {
        isAndroid,
        isIOS,
        isStandalone,
        isDesktop: !isAndroid && !isIOS
    };
};
