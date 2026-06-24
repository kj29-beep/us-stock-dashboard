"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import "./globals.css";

// ── 종목 구성 (type: index | us | kr | fx) ────────────────
const US_INDICES = [
  { symbol: "^GSPC", name: "S&P 500", type: "index" },
  { symbol: "^IXIC", name: "나스닥 종합", type: "index" },
  { symbol: "^DJI", name: "다우존스", type: "index" },
];

const KR_INDICES = [
  { symbol: "^KS11", name: "코스피", type: "index" },
  { symbol: "^KQ11", name: "코스닥", type: "index" },
];

const US_STOCKS = [
  { symbol: "AAPL", name: "애플", type: "us" },
  { symbol: "MSFT", name: "마이크로소프트", type: "us" },
  { symbol: "NVDA", name: "엔비디아", type: "us" },
  { symbol: "GOOGL", name: "알파벳", type: "us" },
  { symbol: "AMZN", name: "아마존", type: "us" },
  { symbol: "META", name: "메타", type: "us" },
  { symbol: "TSLA", name: "테슬라", type: "us" },
  { symbol: "AVGO", name: "브로드컴", type: "us" },
];

const KR_STOCKS = [
  { symbol: "005930.KS", name: "삼성전자", type: "kr" },
  { symbol: "000660.KS", name: "SK하이닉스", type: "kr" },
  { symbol: "373220.KS", name: "LG에너지솔루션", type: "kr" },
  { symbol: "207940.KS", name: "삼성바이오로직스", type: "kr" },
  { symbol: "005380.KS", name: "현대차", type: "kr" },
  { symbol: "000270.KS", name: "기아", type: "kr" },
  { symbol: "035420.KS", name: "NAVER", type: "kr" },
  { symbol: "035720.KS", name: "카카오", type: "kr" },
];

const FX = [{ symbol: "KRW=X", name: "원/달러 환율", type: "fx" }];

const ALL = [...US_INDICES, ...KR_INDICES, ...US_STOCKS, ...KR_STOCKS, ...FX];
const ITEM_MAP = Object.fromEntries(ALL.map((x) => [x.symbol, x]));

const REFRESH_MS = 30_000;
const RANGES = [
  { key: "1d", label: "1일" },
  { key: "5d", label: "5일" },
  { key: "1mo", label: "1개월" },
  { key: "6mo", label: "6개월" },
  { key: "1y", label: "1년" },
];

// ── 포맷 유틸 ─────────────────────────────────────────────
function priceFrac(type) {
  return type === "kr" ? 0 : 2; // 원화 종목은 정수, 그 외 소수 2자리
}

function pricePrefix(type) {
  if (type === "us") return "$";
  if (type === "kr" || type === "fx") return "₩";
  return ""; // 지수는 통화기호 없이 포인트
}

function fmtNum(n, frac = 2) {
  if (n == null || Number.isNaN(n)) return "—";
  return n.toLocaleString("en-US", {
    minimumFractionDigits: frac,
    maximumFractionDigits: frac,
  });
}

function fmtSigned(n, frac = 2) {
  if (n == null || Number.isNaN(n)) return "—";
  const s = n > 0 ? "+" : "";
  return s + fmtNum(n, frac);
}

function fmtClock(ms) {
  if (!ms) return "—";
  return new Date(ms).toLocaleTimeString("ko-KR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

function relTime(sec) {
  if (!sec) return "";
  const diff = Date.now() / 1000 - sec;
  if (diff < 60) return "방금 전";
  if (diff < 3600) return `${Math.floor(diff / 60)}분 전`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}시간 전`;
  return `${Math.floor(diff / 86400)}일 전`;
}

function dirClass(change) {
  if (change == null) return "flat";
  if (change > 0) return "up";
  if (change < 0) return "down";
  return "flat";
}

function arrow(change) {
  if (change == null) return "·";
  if (change > 0) return "▲";
  if (change < 0) return "▼";
  return "·";
}

// ── 미니 스파크라인 ───────────────────────────────────────
function Sparkline({ values, change }) {
  if (!values || values.length < 2) return null;
  const w = 100;
  const h = 36;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const step = w / (values.length - 1);
  const pts = values
    .map((v, i) => `${(i * step).toFixed(2)},${(h - ((v - min) / span) * h).toFixed(2)}`)
    .join(" ");
  const color = change == null ? "#8c846f" : change >= 0 ? "#0a7d33" : "#c62828";
  return (
    <svg className="spark" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
      <polyline
        points={pts}
        fill="none"
        stroke={color}
        strokeWidth="1.5"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

// ── 카드 ──────────────────────────────────────────────────
function Card({ item, quote, active, onClick }) {
  const ok = quote && quote.ok;
  const change = ok ? quote.change : null;
  const cls = dirClass(change);
  const frac = priceFrac(item.type);
  const prefix = pricePrefix(item.type);

  return (
    <div
      className={`card clickable ${active ? "active" : ""}`}
      onClick={onClick}
    >
      <div className="sym">
        <span>{item.symbol}</span>
        <span style={{ fontSize: 11 }}>차트 ▸</span>
      </div>
      <div className="name">{item.name}</div>
      {!quote ? (
        <div className="price flat">…</div>
      ) : ok ? (
        <>
          <div className={`price ${cls}`}>
            {prefix}
            {fmtNum(quote.price, frac)}
          </div>
          <div className={`chg ${cls}`}>
            {arrow(change)} {fmtSigned(change, frac)} ({fmtSigned(quote.changePct, 2)}%)
          </div>
          <Sparkline values={quote.spark} change={change} />
        </>
      ) : (
        <div className="nodata">데이터 없음</div>
      )}
    </div>
  );
}

// ── 가격 변동 관련 뉴스 (출처 명기) ───────────────────────
function NewsNotes({ symbol }) {
  const [state, setState] = useState({ loading: true, news: [] });

  useEffect(() => {
    let alive = true;
    setState({ loading: true, news: [] });
    fetch(`/api/news?symbol=${encodeURIComponent(symbol)}`)
      .then((r) => r.json())
      .then((j) => {
        if (!alive) return;
        setState({ loading: false, news: j.ok ? j.news : [] });
      })
      .catch(() => {
        if (!alive) return;
        setState({ loading: false, news: [] });
      });
    return () => {
      alive = false;
    };
  }, [symbol]);

  return (
    <div className="news">
      <div className="news-title">📰 가격 변동 관련 최신 뉴스 (참고용)</div>
      {state.loading ? (
        <div className="meta">뉴스 불러오는 중…</div>
      ) : state.news.length === 0 ? (
        <div className="meta">관련 뉴스를 찾지 못했습니다 (데이터 없음).</div>
      ) : (
        <ul>
          {state.news.map((n, i) => (
            <li key={i}>
              <a href={n.link} target="_blank" rel="noopener noreferrer">
                {n.title}
              </a>
              <div className="meta">
                출처: {n.publisher}
                {n.time ? ` · ${relTime(n.time)}` : ""}
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="disclaimer">
        ※ Yahoo Finance 검색에서 자동 수집한 관련 뉴스입니다. 헤드라인은 해당 종목과 연관된 보도일 뿐,
        위 가격 등락의 직접적·확정적 원인임을 보장하지 않습니다. 정확한 내용은 각 출처 링크에서 확인하세요.
      </div>
    </div>
  );
}

// ── 상세 차트 ─────────────────────────────────────────────
function DetailChart({ symbol, onClose }) {
  const item = ITEM_MAP[symbol];
  const [range, setRange] = useState("1mo");
  const [state, setState] = useState({ loading: true, data: null, error: null });

  useEffect(() => {
    let alive = true;
    setState({ loading: true, data: null, error: null });
    fetch(`/api/history?symbol=${encodeURIComponent(symbol)}&range=${range}`)
      .then((r) => r.json())
      .then((j) => {
        if (!alive) return;
        if (j.ok) setState({ loading: false, data: j, error: null });
        else setState({ loading: false, data: null, error: j.error || "no-data" });
      })
      .catch((e) => {
        if (!alive) return;
        setState({ loading: false, data: null, error: String(e) });
      });
    return () => {
      alive = false;
    };
  }, [symbol, range]);

  const frac = priceFrac(item?.type);

  const chart = useMemo(() => {
    const pts = state.data?.points;
    if (!pts || pts.length < 2) return null;

    const w = 900;
    const h = 280;
    const padL = 64;
    const padR = 12;
    const padT = 16;
    const padB = 28;
    const innerW = w - padL - padR;
    const innerH = h - padT - padB;

    const vals = pts.map((p) => p.c);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const span = max - min || 1;
    const stepX = innerW / (pts.length - 1);

    const x = (i) => padL + i * stepX;
    const y = (v) => padT + innerH - ((v - min) / span) * innerH;

    const line = pts.map((p, i) => `${x(i).toFixed(1)},${y(p.c).toFixed(1)}`).join(" ");
    const area = `${padL},${padT + innerH} ${line} ${(padL + innerW).toFixed(1)},${padT + innerH}`;

    const up = vals[vals.length - 1] >= vals[0];
    const color = up ? "#0a7d33" : "#c62828";

    const ticks = [];
    for (let i = 0; i <= 4; i++) {
      const v = min + (span * i) / 4;
      ticks.push({ v, y: y(v) });
    }

    const isIntraday = range === "1d" || range === "5d";
    const xLabel = (t) => {
      const d = new Date(t * 1000);
      return isIntraday
        ? d.toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", hour12: false })
        : d.toLocaleDateString("ko-KR", { month: "2-digit", day: "2-digit" });
    };
    const xticks = [0, Math.floor((pts.length - 1) / 2), pts.length - 1].map((i) => ({
      x: x(i),
      label: xLabel(pts[i].t),
    }));

    return { w, h, line, area, color, ticks, xticks, padL, innerW, innerH, padT, h };
  }, [state.data, range]);

  return (
    <div className="detail">
      <div className="head">
        <div>
          <span className="brand" style={{ fontSize: 15 }}>
            {item?.name || symbol}
          </span>{" "}
          <span style={{ color: "var(--muted)", fontSize: 12 }}>{symbol}</span>
        </div>
        <button className="close-btn" onClick={onClose}>
          닫기 ✕
        </button>
      </div>

      <div className="ranges">
        {RANGES.map((r) => (
          <button
            key={r.key}
            className={range === r.key ? "active" : ""}
            onClick={() => setRange(r.key)}
          >
            {r.label}
          </button>
        ))}
      </div>

      {state.loading ? (
        <div className="chart-msg">차트 불러오는 중…</div>
      ) : !chart ? (
        <div className="chart-msg">차트 데이터 없음</div>
      ) : (
        <svg viewBox={`0 0 ${chart.w} ${chart.h}`} style={{ width: "100%", height: "auto" }}>
          <defs>
            <linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={chart.color} stopOpacity="0.2" />
              <stop offset="100%" stopColor={chart.color} stopOpacity="0" />
            </linearGradient>
          </defs>
          {chart.ticks.map((t, i) => (
            <g key={i}>
              <line
                x1={chart.padL}
                x2={chart.padL + chart.innerW}
                y1={t.y}
                y2={t.y}
                stroke="#e2d9c2"
                strokeWidth="1"
              />
              <text x={chart.padL - 8} y={t.y + 3} fill="#8c846f" fontSize="11" textAnchor="end">
                {fmtNum(t.v, frac)}
              </text>
            </g>
          ))}
          {chart.xticks.map((t, i) => (
            <text
              key={i}
              x={t.x}
              y={chart.h - 8}
              fill="#8c846f"
              fontSize="11"
              textAnchor={i === 0 ? "start" : i === chart.xticks.length - 1 ? "end" : "middle"}
            >
              {t.label}
            </text>
          ))}
          <polygon points={chart.area} fill="url(#fill)" />
          <polyline
            points={chart.line}
            fill="none"
            stroke={chart.color}
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      )}

      <NewsNotes symbol={symbol} />
    </div>
  );
}

// ── 섹션 헬퍼 ─────────────────────────────────────────────
function Section({ title, items, gridClass, quotes, selected, onSelect }) {
  return (
    <>
      <div className="section-title">{title}</div>
      <div className={`grid ${gridClass}`}>
        {items.map((item) => (
          <Fragment key={item.symbol}>
            <Card
              item={item}
              quote={quotes[item.symbol]}
              active={selected === item.symbol}
              onClick={() => onSelect(selected === item.symbol ? null : item.symbol)}
            />
            {selected === item.symbol && (
              <div className="detail-cell">
                <DetailChart symbol={item.symbol} onClose={() => onSelect(null)} />
              </div>
            )}
          </Fragment>
        ))}
      </div>
    </>
  );
}

// ── 메인 페이지 ───────────────────────────────────────────
export default function Page() {
  const [quotes, setQuotes] = useState({});
  const [lastUpdated, setLastUpdated] = useState(null);
  const [status, setStatus] = useState("loading");
  const [selected, setSelected] = useState(null);
  const timerRef = useRef(null);

  const load = useCallback(async () => {
    setStatus((s) => (s === "live" ? "live" : "loading"));
    try {
      const symbols = ALL.map((x) => x.symbol).join(",");
      const res = await fetch(`/api/quote?symbols=${encodeURIComponent(symbols)}`, {
        cache: "no-store",
      });
      const json = await res.json();
      const map = {};
      let anyOk = false;
      for (const q of json.data || []) {
        map[q.symbol] = q;
        if (q.ok) anyOk = true;
      }
      setQuotes(map);
      setLastUpdated(Date.now());
      setStatus(anyOk ? "live" : "error");
    } catch (e) {
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    load();
    timerRef.current = setInterval(load, REFRESH_MS);
    return () => clearInterval(timerRef.current);
  }, [load]);

  const statusText =
    status === "live" ? "실시간 수신중" : status === "loading" ? "갱신중…" : "수신 오류";
  const dotCls = status === "live" ? "live" : status === "loading" ? "loading" : "";

  return (
    <div className="wrap">
      <div className="topbar">
        <div className="brand">
          GLOBAL MARKET TERMINAL<span className="blink">_</span>
        </div>
        <div className="status">
          <div>
            <span className={`dot ${dotCls}`} />
            {statusText} · 30초마다 자동 갱신
          </div>
          <div>마지막 갱신: {lastUpdated ? fmtClock(lastUpdated) : "—"} (KST)</div>
        </div>
      </div>

      <Section
        title="환율"
        items={FX}
        gridClass="fx"
        quotes={quotes}
        selected={selected}
        onSelect={setSelected}
      />
      <Section
        title="미국 지수"
        items={US_INDICES}
        gridClass="indices"
        quotes={quotes}
        selected={selected}
        onSelect={setSelected}
      />
      <Section
        title="한국 지수"
        items={KR_INDICES}
        gridClass="indices"
        quotes={quotes}
        selected={selected}
        onSelect={setSelected}
      />
      <Section
        title="미국 대표 종목"
        items={US_STOCKS}
        gridClass="stocks"
        quotes={quotes}
        selected={selected}
        onSelect={setSelected}
      />
      <Section
        title="한국 대표 종목"
        items={KR_STOCKS}
        gridClass="stocks"
        quotes={quotes}
        selected={selected}
        onSelect={setSelected}
      />

      <div className="footer">
        시세 출처: Yahoo Finance 공개 차트 API · 뉴스 출처: Yahoo Finance 검색 API (모두 키 불필요).
        지연 시세이며 투자 판단의 근거로 사용하지 마세요.
        <br />
        값을 가져오지 못한 항목은 「데이터 없음」으로 표시되며, 더미·가짜 숫자는 사용하지 않습니다.
      </div>
    </div>
  );
}
