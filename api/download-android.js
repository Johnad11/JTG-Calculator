export default async function handler(req, res) {
    const fallbackUrl = 'https://github.com/Johnad11/JTG-Calculator/releases/download/android-latest/JTG-Journal.apk';

    try {
        const ghRes = await fetch('https://api.github.com/repos/Johnad11/JTG-Calculator/releases/tags/android-latest', {
            headers: {
                'Accept': 'application/vnd.github+json',
                'User-Agent': 'JTG-Journal-App'
            }
        });

        if (ghRes.ok) {
            const release = await ghRes.json();
            const apkAsset = (release.assets || []).find(a => a.name && a.name.endsWith('.apk'));
            if (apkAsset && apkAsset.browser_download_url) {
                res.setHeader('Cache-Control', 's-maxage=120, stale-while-revalidate=600');
                return res.redirect(302, apkAsset.browser_download_url);
            }
        }
    } catch (err) {
        console.warn('GitHub release lookup failed, falling back to direct release download URL:', err.message);
    }

    return res.redirect(302, fallbackUrl);
}
