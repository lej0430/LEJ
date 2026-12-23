"use client";

import { useMemo, useState } from "react";

const GROUPS = {
  chemical: {
    label: "생활화학제품",
    items: ["방향제", "탈취제", "세정제", "세탁세제", "코팅제·광택제", "기타 생활화학제품"]
  },
  food: {
    label: "식품용 기구·용기·포장재",
    items: ["금속제", "합성수지", "실리콘", "유리·도자기", "복합재질", "기타 식품용 기구"]
  }
};

function Status({ value }) {
  const map = {
    "확인": "ok",
    "근거 불충분": "warn",
    "확인 불가": "muted",
    "부적합 확인": "bad",
    "추가 검토": "warn",
    "해당 없음": "muted"
  };
  return <span className={`status ${map[value] || "muted"}`}>{value || "확인 불가"}</span>;
}

export default function Home() {
  const [mode, setMode] = useState("url");
  const [url, setUrl] = useState("");
  const [description, setDescription] = useState("");
  const [group, setGroup] = useState("auto");
  const [subtype, setSubtype] = useState("");
  const [images, setImages] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [expanded, setExpanded] = useState({});
  const [tab, setTab] = useState("summary");

  const checklist = result?.checklist || [];
  const counts = useMemo(
    () => ({
      confirmed: checklist.filter((x) => x.status === "확인").length,
      total: checklist.length
    }),
    [checklist]
  );

  async function analyze() {
    setBusy(true);
    setError("");
    setResult(null);
    setExpanded({});
    try {
      const body = new FormData();
      body.append("mode", mode);
      body.append("url", url);
      body.append("description", description);
      body.append("group", group);
      body.append("subtype", subtype);
      images.forEach((file) => body.append("images", file));

      const response = await fetch("/api/analyze", { method: "POST", body });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "분석에 실패했습니다.");
      setResult(data);
      setTab("summary");
    } catch (e) {
      setError(e.message || "오류가 발생했습니다.");
    } finally {
      setBusy(false);
    }
  }

  const canSubmit =
    mode === "url"
      ? /^https?:\/\/.+/i.test(url.trim())
      : description.trim().length > 10 || images.length > 0;

  return (
    <main className="shell">
      <header className="topbar">
        <a className="brand" href="#">
          <span className="brandmark">S</span>
          <span>직구안전 체크</span>
        </a>
        <span className="topnote">해외직구 안전정보 분석 도구</span>
      </header>

      <section className="hero">
        <div className="eyebrow">SHOP SMART · CHECK THE EVIDENCE</div>
        <h1>
          구매하기 전에,
          <br />
          <em>안전정보부터</em> 확인하세요.
        </h1>
        <p>
          상품 링크 또는 상품 정보를 입력하면 AI가 광고 주장과 안전정보를 분석하고, 확인된 근거와
          미확인 항목을 구분해 보여줍니다.
        </p>
      </section>

      <section className="input-card">
        <div className="section-head">
          <div>
            <div className="step">STEP 01</div>
            <h2>상품 정보 입력</h2>
          </div>
          <span className="tiny-pill">지원 제품군 2종</span>
        </div>

        <div className="segmented">
          <button className={mode === "url" ? "active" : ""} onClick={() => setMode("url")}>
            상품 링크
          </button>
          <button className={mode === "manual" ? "active" : ""} onClick={() => setMode("manual")}>
            텍스트·이미지
          </button>
        </div>

        {mode === "url" ? (
          <label className="field">
            <span>상품 페이지 URL</span>
            <input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://shopping-site.com/product/..."
            />
            <small>
              상품 페이지에 접근할 수 없는 경우 텍스트·이미지 입력으로 전환할 수 있습니다.
            </small>
          </label>
        ) : (
          <>
            <label className="field">
              <span>상품 설명 및 광고 문구</span>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="상품명, 상세 설명, 성분·재질 표시, 광고 문구 등을 붙여 넣으세요."
                rows={5}
              />
            </label>
            <label className="upload">
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                multiple
                onChange={(e) => setImages(Array.from(e.target.files || []).slice(0, 5))}
              />
              <span className="upload-icon">＋</span>
              <strong>상품 페이지 캡처 이미지 첨부</strong>
              <small>PNG, JPG, WEBP · 최대 5장</small>
              {images.length > 0 && <b>{images.length}개 이미지 선택됨</b>}
            </label>
          </>
        )}

        <div className="field-grid">
          <label className="field">
            <span>제품군</span>
            <select
              value={group}
              onChange={(e) => {
                setGroup(e.target.value);
                setSubtype("");
              }}
            >
              <option value="auto">AI 자동 분류</option>
              <option value="chemical">생활화학제품</option>
              <option value="food">식품용 기구·용기·포장재</option>
            </select>
          </label>
          <label className="field">
            <span>세부 유형 (선택)</span>
            <select value={subtype} onChange={(e) => setSubtype(e.target.value)}>
              <option value="">AI가 판단</option>
              {(group === "auto"
                ? [...GROUPS.chemical.items, ...GROUPS.food.items]
                : GROUPS[group].items
              ).map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
        </div>

        <button className="primary" disabled={!canSubmit || busy} onClick={analyze}>
          {busy ? (
            <>
              <span className="spinner" /> 상품 정보 분석 중…
            </>
          ) : (
            "AI 안전정보 분석하기"
          )}
          {!busy && <span>↗</span>}
        </button>

        {error && <div className="error">{error}</div>}
        <p className="privacy-note">
          입력한 이미지는 분석 요청에만 사용됩니다. API 키는 서버 환경변수로 관리하며 브라우저에
          노출하지 않습니다.
        </p>
      </section>

      {busy && (
        <section className="loading-card">
          <div className="spinner large" />
          <h3>상품 정보를 살펴보고 있어요</h3>
          <p>광고 표현, 제품 표시, 안전정보 근거를 분리해 분석합니다.</p>
        </section>
      )}

      {result && (
        <section className="results">
          <div className="results-title">
            <div>
              <div className="step">STEP 02</div>
              <h2>분석 결과</h2>
            </div>
            <span className="tiny-pill">{result.product?.groupLabel || "제품군 미확정"}</span>
          </div>

          <div className="product-card">
            <div className="product-symbol">⌕</div>
            <div className="product-info">
              <h3>{result.product?.name || "상품명 확인 불가"}</h3>
              <p>
                {result.product?.subtype || "세부 유형 미확정"} ·{" "}
                {result.product?.material || "재질·성분 정보 미확인"}
              </p>
              {result.product?.sourceUrl && (
                <a href={result.product.sourceUrl} target="_blank" rel="noreferrer">
                  원본 상품 페이지 열기 ↗
                </a>
              )}
            </div>
          </div>

          <div className="result-tabs">
            <button
              className={tab === "summary" ? "selected" : ""}
              onClick={() => setTab("summary")}
            >
              ① 요약
            </button>
            <button
              className={tab === "detail" ? "selected" : ""}
              onClick={() => setTab("detail")}
            >
              ② 상세 근거
            </button>
          </div>

          {tab === "summary" ? (
            <>
              <div className="summary-grid">
                <div className="summary-box main-summary">
                  <span className="summary-label">분석 요약</span>
                  <h3>{result.overall?.headline || "확인 가능한 정보가 제한적입니다."}</h3>
                  <p>{result.overall?.message}</p>
                </div>
                <div className="summary-box count-box">
                  <span className="summary-label">확인된 체크 항목</span>
                  <strong>
                    {counts.confirmed}
                    <small> / {counts.total}</small>
                  </strong>
                  <p>확인 불가·근거 불충분 항목은 상세 근거에서 확인하세요.</p>
                </div>
              </div>

              <div className="panel">
                <h3>광고 위험 신호</h3>
                {result.adSignals?.length ? (
                  result.adSignals.map((x, i) => (
                    <div className="signal" key={i}>
                      <Status value={x.status} />
                      <div>
                        <b>{x.type}</b>
                        <p>“{x.quote}”</p>
                        <small>{x.reason}</small>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="empty">
                    분석 가능한 안전성 관련 광고 표현을 찾지 못했습니다. 이는 광고가 없거나
                    안전하다는 뜻은 아닙니다.
                  </p>
                )}
              </div>

              <div className="panel">
                <h3>체크리스트 한눈에 보기</h3>
                {checklist.map((x, i) => (
                  <div className="check-row" key={x.id || i}>
                    <div>
                      <b>{x.label}</b>
                      <small>{x.shortReason}</small>
                    </div>
                    <Status value={x.status} />
                  </div>
                ))}
              </div>
            </>
          ) : (
            <>
              <div className="panel">
                <h3>항목별 상세 근거</h3>
                {checklist.map((x, i) => (
                  <div className="detail-item" key={x.id || i}>
                    <button
                      className="detail-toggle"
                      onClick={() => setExpanded((s) => ({ ...s, [i]: !s[i] }))}
                    >
                      <span>
                        <b>
                          {x.id}. {x.label}
                        </b>
                        <small>{x.shortReason}</small>
                      </span>
                      <Status value={x.status} />
                      <span>{expanded[i] ? "−" : "+"}</span>
                    </button>
                    {expanded[i] && (
                      <div className="detail-body">
                        <p>
                          <b>확인 내용</b>
                          <br />
                          {x.finding || "확인 가능한 내용이 없습니다."}
                        </p>
                        <p>
                          <b>판정 이유</b>
                          <br />
                          {x.reason || "근거가 충분하지 않습니다."}
                        </p>
                        {x.evidence?.length > 0 && (
                          <div>
                            <b>근거·출처</b>
                            {x.evidence.map((e, j) => (
                              <div className="evidence" key={j}>
                                <span>{e.kind}</span>
                                <p>{e.description}</p>
                                {e.url && (
                                  <a href={e.url} target="_blank" rel="noreferrer">
                                    자료 열기 ↗
                                  </a>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                        {x.missingInfo && (
                          <p className="missing">
                            <b>추가로 필요한 정보</b>
                            <br />
                            {x.missingInfo}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="panel">
                <h3>광고 주장 원문</h3>
                {(result.adClaims || []).map((x, i) => (
                  <blockquote key={i}>
                    {x.text}
                    <small>{x.context}</small>
                  </blockquote>
                ))}
                {!result.adClaims?.length && (
                  <p className="empty">광고 주장을 추출하지 못했습니다.</p>
                )}
              </div>

              <div className="panel">
                <h3>분석의 한계</h3>
                <ul className="limitations">
                  {(result.limitations || []).map((x, i) => (
                    <li key={i}>{x}</li>
                  ))}
                </ul>
              </div>
            </>
          )}

          <div className="disclaimer">
            {result.disclaimer ||
              "이 분석은 상품 페이지에 표시된 정보에 대한 참고용 분석이며, 공인 시험·검사 또는 법적 적합성 판정을 대체하지 않습니다."}
          </div>

          <button
            className="secondary"
            onClick={() => {
              setResult(null);
              setUrl("");
              setDescription("");
              setImages([]);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          >
            새 상품 분석하기
          </button>
        </section>
      )}

      <footer>
        <div className="footer-brand">직구안전 체크</div>
        <p>정보를 확인하는 도구이며, 제품의 안전성을 보증하거나 법적 위반을 확정하지 않습니다.</p>
        <span>프로젝트 시제품 · 1차 버전</span>
      </footer>
    </main>
  );
}
