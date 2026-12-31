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
    ];
  },
  // Previa da area de joias (paginas prontas em public/joias): so' abre digitando
  // /joias, sem link em nenhum menu, e pede ao Google para nao mostrar na busca.
  async rewrites() {
    return [
      { source: '/joias', destination: '/joias/index.html' },
      { source: '/joias/pecas', destination: '/joias/pecas.html' },
      { source: '/joias/peca', destination: '/joias/peca.html' },
    ];
  },
  async headers() {
    const headers = [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }];
    return [
      { source: '/joias', headers },
      { source: '/joias/:caminho*', headers },
    ];
  }
};

export default nextConfig;
