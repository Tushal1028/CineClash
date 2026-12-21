/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Lets a second dev instance run without clobbering the first one's build cache.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  transpilePackages: ['three'],
  images: { remotePatterns: [{ protocol: 'https', hostname: 'image.tmdb.org' }] },
};
export default nextConfig;
