/** @type {import('next').NextConfig} */
const nextConfig = {
  // 静的書き出し。GitHub Pages から配信するため。
  //
  // Vercel の CDNリクエスト無料枠を超えてアカウントが停止され、
  // このフロントも 402 を返したままになっている（自動復帰は 11/29 の予定が
  // その日になっても解除されなかった）。ゲーム本体の通信は Render 上の
  // バックエンドへの WebSocket なので、フロントは静的ファイルで足りる。
  //
  // これに伴い app/api/ の2本は force-static になり、値はビルド時に
  // 焼き込まれる。接続先を変えるときは再デプロイが必要（従来は WS_URL を
  // 変えるだけで済んだ）。push すれば自動でビルドされるので実害は小さい。
  output: 'export',
  images: { unoptimized: true },
  env: {
    BUILD_ID: process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA || 'dev',
  },
}

module.exports = nextConfig
