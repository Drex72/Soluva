/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  transpilePackages: ["@soluva/types"],
};

module.exports = nextConfig;
