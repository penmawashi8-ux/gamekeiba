import { NextResponse } from 'next/server'

// 静的書き出し（next.config.js の output: 'export'）に載せるため force-static。
// ビルドごとに値が変わるので、更新の検知は従来どおり働く。
export const dynamic = 'force-static'

export function GET() {
  return NextResponse.json({ buildId: process.env.BUILD_ID ?? 'dev' })
}
