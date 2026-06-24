import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

// 키가 필요 없는 야후 파이낸스 검색 엔드포인트에서 종목 관련 최신 뉴스를 가져온다.
// 등락의 "직접 원인"을 단정하지 않고, 출처/시각과 함께 관련 뉴스만 전달한다.
const SEARCH = "https://query1.finance.yahoo.com/v1/finance/search";

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const symbol = (searchParams.get("symbol") || "").trim();
  if (!symbol) {
    return NextResponse.json({ ok: false, error: "symbol 파라미터 필요" }, { status: 400 });
  }

  // 후보를 넉넉히 받아온 뒤, 이 종목 티커가 실제로 태깅(relatedTickers)된 뉴스만 통과시킨다.
  // 키 없는 검색은 종목명만으로는 무관한 일반 뉴스를 섞어주므로, 오인 방지를 위해 엄격히 필터링한다.
  const url = `${SEARCH}?q=${encodeURIComponent(symbol)}&newsCount=20&quotesCount=0`;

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
      return NextResponse.json({ ok: false, error: `HTTP ${res.status}` }, { status: 200 });
    }

    const json = await res.json();
    const upper = symbol.toUpperCase();
    const news = (json?.news || [])
      .filter((n) => n && n.title && n.link)
      .filter((n) => {
        const related = (n.relatedTickers || []).map((t) => String(t).toUpperCase());
        return related.includes(upper);
      })
      .map((n) => ({
        title: n.title,
        publisher: n.publisher || "출처 미상",
        link: n.link,
        time: n.providerPublishTime || null, // unix seconds
        related: n.relatedTickers || [],
      }))
      .slice(0, 3);

    return NextResponse.json(
      { ok: true, symbol, count: news.length, news },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (e) {
    return NextResponse.json({ ok: false, error: String(e?.message || e) }, { status: 200 });
  }
}
