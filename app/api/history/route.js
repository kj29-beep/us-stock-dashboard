import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const YF = "https://query1.finance.yahoo.com/v8/finance/chart";

// 기간 -> 야후 range/interval 매핑
const RANGE_MAP = {
  "1d": { range: "1d", interval: "5m" },
  "5d": { range: "5d", interval: "30m" },
  "1mo": { range: "1mo", interval: "1d" },
  "6mo": { range: "6mo", interval: "1d" },
  "1y": { range: "1y", interval: "1wk" },
};

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const symbol = (searchParams.get("symbol") || "").trim();
  const rangeKey = searchParams.get("range") || "1mo";
  const map = RANGE_MAP[rangeKey] || RANGE_MAP["1mo"];

  if (!symbol) {
    return NextResponse.json({ error: "symbol 파라미터 필요" }, { status: 400 });
  }

  const url = `${YF}/${encodeURIComponent(symbol)}?range=${map.range}&interval=${map.interval}`;

  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        Accept: "application/json",
      },
      cache: "no-store",
    });
    if (!res.ok) {
      return NextResponse.json(
        { ok: false, error: `HTTP ${res.status}` },
        { status: 200 }
      );
    }

    const json = await res.json();
    const result = json?.chart?.result?.[0];
    const timestamps = result?.timestamp || [];
    const closes = result?.indicators?.quote?.[0]?.close || [];

    // (시각, 종가) 쌍에서 결측 제거
    const points = [];
    for (let i = 0; i < timestamps.length; i++) {
      const c = closes[i];
      if (typeof c === "number") {
        points.push({ t: timestamps[i], c });
      }
    }

    if (points.length === 0) {
      return NextResponse.json({ ok: false, error: "no-data" }, { status: 200 });
    }

    return NextResponse.json(
      {
        ok: true,
        symbol,
        range: rangeKey,
        currency: result?.meta?.currency || "USD",
        points,
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (e) {
    return NextResponse.json(
      { ok: false, error: String(e?.message || e) },
      { status: 200 }
    );
  }
}
