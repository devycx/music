import type { NextConfig } from 'next';
import fs from 'node:fs';
import path from 'node:path';

function readVersion(): string {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'package.json'), 'utf8')) as { version?: string };
    return pkg.version || '0.0.0';
  } catch {
    return '0.0.0';
  }
}

const nextConfig: NextConfig = {
  reactStrictMode: true,
  env: { APP_VERSION: readVersion() },
  images: { unoptimized: true },
};

export default nextConfig;
