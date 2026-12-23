/** @type {import('next').NextConfig} */
// The site is served from the root of its own domain. BASE_PATH is for a host that keeps it in a folder.
const basePath = process.env.BASE_PATH ?? '';

const nextConfig = {
  reactStrictMode: true,
  output: 'export',
  basePath,
  assetPrefix: basePath,
  images: {
    unoptimized: true,
  },
  compress: true,
  productionBrowserSourceMaps: false,
};

export default nextConfig;
