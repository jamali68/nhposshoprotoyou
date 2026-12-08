import fs from 'fs';
import path from 'path';
import { generatePWAAssets } from './generate-icons.js';

// 1. Ensure all PNG & SVG assets are freshly copied from official NH POS logo
generatePWAAssets();

const MANIFEST_CONTENT = {
  id: "./",
  name: "NH POS Shop",
  short_name: "NH POS Shop",
  start_url: "./",
  scope: "./",
  display: "standalone",
  launch_handler: {
    client_mode: "focus-existing"
  },
  background_color: "#FAF8EC",
  theme_color: "#1e5631",
  description: "NH POS Shop - Complete POS, Daily Cash Book, Easyload Ledger & Khata Management System",
  orientation: "any",
  icons: [
    {
      src: "icon-192.png",
      sizes: "192x192",
      type: "image/png",
      purpose: "any"
    },
    {
      src: "icon-192.png",
      sizes: "192x192",
      type: "image/png",
      purpose: "maskable"
    },
    {
      src: "icon-512.png",
      sizes: "512x512",
      type: "image/png",
      purpose: "any"
    },
    {
      src: "icon-512.png",
      sizes: "512x512",
      type: "image/png",
      purpose: "maskable"
    }
  ]
};

const rootManifestJson = JSON.stringify(MANIFEST_CONTENT, null, 2);
fs.writeFileSync('manifest.json', rootManifestJson, 'utf8');
if (fs.existsSync('public')) {
  fs.writeFileSync(path.join('public', 'manifest.json'), rootManifestJson, 'utf8');
}

const targets = ['dist', 'docs'];

targets.forEach((dir) => {
  if (!fs.existsSync(dir)) return;

  const assetsDir = path.join(dir, 'assets');
  if (!fs.existsSync(assetsDir)) {
    fs.mkdirSync(assetsDir, { recursive: true });
  }

  // Strip unused AI Studio chat media folder from build output (keeps dist/ and docs/ lightweight for GitHub & Netlify)
  const aistudioAssetsDir = path.join(assetsDir, 'aistudio');
  if (fs.existsSync(aistudioAssetsDir)) {
    fs.rmSync(aistudioAssetsDir, { recursive: true, force: true });
  }

  // 1. Write pristine manifest.json in root and assets
  const manifestJson = JSON.stringify(MANIFEST_CONTENT, null, 2);
  fs.writeFileSync(path.join(dir, 'manifest.json'), manifestJson, 'utf8');
  fs.writeFileSync(path.join(assetsDir, 'manifest.json'), manifestJson, 'utf8');

  // Also check if Vite created any hashed manifest-*.json in assets/ and replace its content with valid manifest
  if (fs.existsSync(assetsDir)) {
    const files = fs.readdirSync(assetsDir);
    files.forEach((f) => {
      if (f.startsWith('manifest') && f.endsWith('.json')) {
        fs.writeFileSync(path.join(assetsDir, f), manifestJson, 'utf8');
      }
    });
  }

  // 2. Ensure icon files are present in both root and assets/
  const iconFiles = ['icon-192.png', 'icon-512.png', 'icon.png', 'icon1.png', 'apple-touch-icon.png', 'icon.svg'];
  iconFiles.forEach((iconName) => {
    const src = path.join('public', iconName);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, path.join(dir, iconName));
      fs.copyFileSync(src, path.join(assetsDir, iconName));
    }
  });

  // 3. Inject compiled build bundles (JS & CSS) and unique BUILD_ID into sw.js + write version.json for GitHub Pages & Netlify instant update detection
  if (fs.existsSync('public/sw.js')) {
    let swContent = fs.readFileSync('public/sw.js', 'utf8');

    // Collect all bundle assets in dir/assets
    const assetFiles = fs.readdirSync(assetsDir).filter(f => !f.endsWith('.map') && fs.statSync(path.join(assetsDir, f)).isFile());
    const bundleUrls = assetFiles.map(f => `./assets/${f}`);
    const bundleListStr = bundleUrls.map(u => `  '${u}'`).join(',\n');

    // Extract hash from main JS bundle (e.g. app-C7vCqfTp.js -> C7vCqfTp)
    const jsFile = assetFiles.find(f => f.startsWith('app-') && f.endsWith('.js')) || assetFiles.find(f => f.endsWith('.js')) || '';
    const hashMatch = jsFile.match(/-([a-zA-Z0-9_-]+)\.js$/);
    const buildId = hashMatch && hashMatch[1] ? hashMatch[1] : String(Date.now());

    // Extract SW_VERSION from public/sw.js
    const verMatch = swContent.match(/SW_VERSION\s*=\s*['"]([^'"]+)['"]/);
    const appVersion = verMatch && verMatch[1] ? verMatch[1] : 'v18.6.2';

    swContent = swContent
      .replace(/\/\* __BUILD_ID__ \*\//g, buildId)
      .replace(/\/\* __BUILD_ASSETS__ \*\//, bundleListStr);

    const versionManifest = JSON.stringify(
      {
        version: appVersion,
        buildId,
        builtAt: new Date().toISOString()
      },
      null,
      2
    );

    fs.writeFileSync(path.join(dir, 'sw.js'), swContent, 'utf8');
    fs.writeFileSync(path.join(dir, 'version.json'), versionManifest, 'utf8');
    if (dir === 'dist') {
      fs.writeFileSync('sw.js', swContent, 'utf8');
      fs.writeFileSync('version.json', versionManifest, 'utf8');
    }
  }

  // 3. Fix index.html and 404.html to point to manifest.json and icon-192.png cleanly
  ['index.html', '404.html'].forEach((htmlFile) => {
    const htmlPath = path.join(dir, htmlFile);
    if (fs.existsSync(htmlPath)) {
      let content = fs.readFileSync(htmlPath, 'utf8');

      // Fix manifest link to point directly to manifest.json
      content = content.replace(/<link[^>]+rel="manifest"[^>]*>/i, '<link rel="manifest" href="manifest.json" />');

      // Preserve iOS 180x180 apple-touch-icon cleanly
      content = content.replace(
        /<link[^>]+rel="apple-touch-icon"[^>]*>/i,
        '<link rel="apple-touch-icon" sizes="180x180" href="apple-touch-icon.png" />'
      );

      fs.writeFileSync(htmlPath, content, 'utf8');
    }
  });

  console.log(`✅ PWA assets verified and pristine in: ${dir}`);
});

console.log('🎉 NH POS Official Logo & PWA setup fully prepared for Android, iOS & Desktop.');
