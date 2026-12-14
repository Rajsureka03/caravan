/** @type {import('next').NextConfig} */
// CV_STATIC_EXPORT=1 builds a static preview (sample data, API in the browser) for the caravan-next-preview Worker.
const staticExport = process.env.CV_STATIC_EXPORT === '1'
  ? { output: 'export', trailingSlash: true, images: { unoptimized: true } }
  : {};
export default { reactStrictMode: true, transpilePackages: ['@caravan/shared', '@caravan/worker'], ...staticExport };
