/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  async redirects() {
    return [
      // The old Windows-desktop landing page lived here.
      { source: "/about", destination: "/", permanent: true },
    ];
  },
};

module.exports = nextConfig;
