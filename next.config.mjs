/** @type {import('next').NextConfig} */
const nextConfig = {
  // Allow Next dev assets/HMR when accessing through a tunnel domain (e.g. ngrok).
  allowedDevOrigins: ["*.ngrok-free.app", "*.ngrok.app"],
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
}

export default nextConfig
