/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "180dc.shop",
      },
      {
        protocol: "https",
        hostname: "180dc.org",
      },
    ],
  },
};

export default nextConfig;
