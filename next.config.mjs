/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "**.mitiendanube.com" },
      { protocol: "https", hostname: "**.bling.com.br" }
    ]
  },
  async redirects() {
    return [
      {
        source: '/masculino1',
        destination: '/produtos',
        permanent: true,
      },
      // enderecos da previa das joias (31/12/2026)
      { source: '/joias/pecas', destination: '/joias', permanent: false },
      { source: '/joias/peca', destination: '/joias', permanent: false },
    ];
  }
};

export default nextConfig;
