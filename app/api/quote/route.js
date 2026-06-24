import { NextResponse } from "next/server";

// 항상 새로 가져온다 (캐시 금지)
export const dynamic = "force-dynamic";
export const revalidate = 0;

const YF = "https://query1.finance.yahoo.com/v8/finance/chart";

// 키가 필요 없는 야후 파이낸스 공개 차트 엔드포인트를 종목별로 호출.
// CORS 회피를 위해 서버사이드에서 프록시한다.
async function fetchOne(symbol) {
  const url = `${YF}/${encodeURIComponent(symbol)}?range=1d&interval=5m`;
  try {
    const res = await fetch(url, {
      headers: {
        // 야후는 UA 없으면 거부하는 경우가 있어 일반 브라우저 UA 지정
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        Accept: "application/json",
      },
      cache: "no-store",
    });
    if (!res.ok) return { symbol, ok: false, error: `HTTP ${res.status}` };

    const json = await res.json();
    const result = json?.chart?.result?.[0];
    const meta = result?.meta;
    if (!meta || typeof meta.regularMarketPrice !== "number") {
      return { symbol, ok: false, error: "no-data" };
    }

    const price = meta.regularMarketPrice;
    const prevClose =
      typeof meta.chartPreviousClose === "number"
        ? meta.chartPreviousClose
        : typeof meta.previousClose === "number"
        ? meta.previousClose
        : null;

    const change = prevClose != null ? price - prevClose : null;
    const changePct =
      prevClose != null && prevClose !== 0 ? (change / prevClose) * 100 : null;

    // 카드에 띄울 작은 스파크라인용 종가 배열 (null 제거)
    const closes = (result?.indicators?.quote?.[0]?.close || []).filter(
      (v) => typeof v === "number"
    );

    return {
      symbol,
      ok: true,
      price,
      prevClose,
      change,
      changePct,
      currency: meta.currency || "USD",
      marketTime: meta.regularMarketTime || null,
      spark: closes,
    };
  } catch (e) {
    return { symbol, ok: false, error: String(e?.message || e) };
  }
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const symbolsParam = searchParams.get("symbols") || "";
  const symbols = symbolsParam
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  if (symbols.length === 0) {
    return NextResponse.json({ error: "symbols 파라미터 필요" }, { status: 400 });
  }

  const data = await Promise.all(symbols.map(fetchOne));

  return NextResponse.json(
    { fetchedAt: Date.now(), data },
    {
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    }
  );
}
