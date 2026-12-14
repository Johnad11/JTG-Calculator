export default async function handler(req, res) {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');

    try {
        const ghRes = await fetch('https://github.com/Johnad11/JTG-Calculator/releases/download/android-latest/assetlinks.json', {
            headers: { 'User-Agent': 'JTG-Journal-App' }
        });

        if (ghRes.ok) {
            const json = await ghRes.json();
            return res.status(200).json(json);
        }
    } catch (err) {
        console.warn('Could not fetch dynamic assetlinks.json:', err.message);
    }

    // Fallback structure before first CI release finishes
    return res.status(200).json([
        {
            relation: ['delegate_permission/common.handle_all_urls'],
            target: {
                namespace: 'android_app',
                package_name: 'ng.name.johnadtradersgroup.jtgjournal',
                sha256_cert_fingerprints: []
            }
        }
    ]);
}
