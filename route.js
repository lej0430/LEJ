import { NextResponse } from "next/server";
import * as cheerio from "cheerio";
import { applyChecklist } from "@/lib/rules";

export const runtime = "nodejs";
export const maxDuration = 60;

function safeHttpUrl(value) {
  try {
    const u = new URL(value);
    if (!["http:", "https:"].includes(u.protocol)) return null;
    if (u.username || u.password) return null;
    const host = u.hostname.toLowerCase();
    if (["localhost", "127.0.0.1", "::1"].includes(host) || host.endsWith(".local")) return null;
    if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)) return null;
    return u;
  } catch { return null; }
}

async function fetchProductPage(url) {
  const u = safeHttpUrl(url);
  if (!u) throw new Error("유효한 공개 HTTP(S) 상품 링크를 입력해 주세요.");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(u.toString(), {
      signal: controller.signal,
      redirect: "follow",
      headers: { "User-Agent": "Mozilla/5.0 (compatible; SafetyInfoResearchBot/1.0)", "Accept-Language": "ko-KR,ko;q=0.9,en;q=0.8" }
    });
    if (!response.ok) throw new Error(`상품 페이지 접근 실패 (HTTP ${response.status})`);
    const type = response.headers.get("content-type") || "";
    if (!type.includes("text/html")) throw new Error("HTML 상품 페이지가 아닙니다. 텍스트·이미지 입력을 이용해 주세요.");
    const html = await response.text();
    if (html.length > 4_000_000) throw new Error("상품 페이지가 너무 큽니다.");
    const $ = cheerio.load(html);
    $("script,style,noscript,svg,iframe,nav,footer,header").remove();
    const title = $("meta[property='og:title']").attr("content") || $("title").text() || "";
    const description = $("meta[property='og:description']").attr("content") || $("meta[name='description']").attr("content") || "";
    const image = $("meta[property='og:image']").attr("content") || "";
    const body = $("body").text().replace(/\s+/g, " ").trim().slice(0, 24000);
    return { title: title.slice(0,500), description: description.slice(0,2000), body, image, finalUrl: response.url };
  } finally { clearTimeout(timer); }
}

const SYSTEM = `너는 해외직구 상품의 표시·광고와 안전정보를 분석하는 보조 도구다.
절대 제품 자체가 안전하거나 유해하다고 단정하지 않는다. 법적 위반을 확정하지 않는다.
입력된 상품페이지 텍스트와 이미지에서 확인 가능한 사실만 추출한다. 자료가 없으면 확인 불가로 둔다.
먼저 제품군을 chemical(생활화학제품), food(식품용 기구·용기·포장재), unsupported 중 하나로 분류한다.
생활화학제품은 방향제, 탈취제, 세정제, 세탁세제, 코팅제·광택제 등을 후보로 보되 법적 품목분류를 임의로 확정하지 않는다.
식품용 기구·용기·포장재는 식품 접촉 용도와 재질을 확인한다. 재질명만으로 기준 적합 판정하지 않는다.
광고 위험 신호 탐지는 법적 위반 판정과 다르다. '무독성', '친환경', 'Food-grade', '절대 안전' 등은 원문 인용 후 근거를 확인한다.
체크 항목 status는 확인, 근거 불충분, 확인 불가, 부적합 확인, 추가 검토, 해당 없음 중 하나다.
부적합 확인은 입력에 공식기관의 명시적 부적합 결과가 있을 때만 사용하고 officialFinding=true로 한다.
상품 페이지의 링크나 판매자 문구를 공식 시험자료로 간주하지 않는다. 시험기관, 시험대상 제품, 시험항목, 시험조건이 확인되지 않으면 시험 적합성은 확인 불가 또는 근거 불충분이다.
각 evidence에는 입력에서 실제로 확인한 출처만 기재한다. 존재하지 않는 URL, 기관, 인증, 시험결과를 만들지 않는다.
응답은 JSON 객체만 출력한다.`;

function buildUserPrompt({ product, description, group, subtype, checklistIds }) {
  return `사용자 지정 제품군: ${group}
사용자 지정 세부유형: ${subtype || "없음"}
상품 페이지 추출 정보:
${JSON.stringify(product)}
사용자 제공 설명:
${description.slice(0,16000)}
적용 체크리스트 ID: ${checklistIds.join(", ")}

아래 JSON 형식으로 답하라:
{
 "product":{"name":"","group":"chemical|food|unsupported","groupLabel":"","subtype":"","material":"","classificationNote":""},
 "overall":{"headline":"","message":""},
 "adClaims":[{"text":"","context":""}],
 "adSignals":[{"type":"","quote":"","status":"추가 검토","reason":""}],
 "checklist":[{"id":"","status":"확인|근거 불충분|확인 불가|부적합 확인|추가 검토|해당 없음","officialFinding":false,"shortReason":"","finding":"","reason":"","evidence":[{"kind":"상품페이지|사용자제공자료|공식자료","description":"","url":""}],"missingInfo":""}],
 "limitations":[""],
 "disclaimer":"이 분석은 제공된 상품 정보에 대한 참고용 분석이며 공인 시험·검사 또는 법적 적합성 판정을 대체하지 않습니다."
}
모든 체크리스트 ID에 대해 한 항목씩 작성한다. 근거가 확인되지 않으면 확인 불가로 표시한다.`;
}

async function callOpenAI({ product, description, group, subtype, images, checklistIds }) {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new Error("서버에 OPENAI_API_KEY가 설정되지 않았습니다. 배포 환경변수에 API 키를 등록해야 합니다.");
  const content = [{ type: "input_text", text: buildUserPrompt({ product, description, group, subtype, checklistIds }) }];
  for (const img of images) content.push({ type: "input_image", image_url: img });
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: { "Authorization": `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
      input: [{ role: "system", content: [{ type: "input_text", text: SYSTEM }] }, { role: "user", content }],
      text: { format: { type: "json_object" } },
      max_output_tokens: 5000
    })
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.message || "AI 분석 API 호출에 실패했습니다.");
  const output = (data.output || []).flatMap(x => x.content || []).find(x => x.type === "output_text")?.text;
  if (!output) throw new Error("AI 분석 결과를 읽을 수 없습니다.");
  try { return JSON.parse(output); } catch { throw new Error("AI가 올바른 분석 형식으로 응답하지 않았습니다."); }
}

export async function POST(request) {
  try {
    const form = await request.formData();
    const mode = String(form.get("mode") || "url");
    const url = String(form.get("url") || "").trim();
    const description = String(form.get("description") || "");
    const selectedGroup = String(form.get("group") || "auto");
    const subtype = String(form.get("subtype") || "");
    const uploads = form.getAll("images").filter(x => x && typeof x.arrayBuffer === "function").slice(0,5);
    const images = [];
    for (const file of uploads) {
      if (!["image/png","image/jpeg","image/webp"].includes(file.type)) continue;
      if (file.size > 5 * 1024 * 1024) throw new Error("이미지 한 장의 크기는 5MB 이하여야 합니다.");
      const bytes = Buffer.from(await file.arrayBuffer());
      images.push(`data:${file.type};base64,${bytes.toString("base64")}`);
    }

    let page = { title:"", description:"", body:"", image:"", finalUrl:"" };
    if (mode === "url") {
      if (!url) throw new Error("상품 링크를 입력해 주세요.");
      page = await fetchProductPage(url);
    } else if (!description.trim() && images.length === 0) {
      throw new Error("상품 설명 텍스트 또는 캡처 이미지를 입력해 주세요.");
    }

    const inputText = [page.title, page.description, page.body].filter(Boolean).join("\n");
    const idsForGroup = selectedGroup === "chemical" ? ["C1","C2","C3","C4","C5","C6","C7"]
      : selectedGroup === "food" ? ["F1","F2","F3","F4","F5","F6","F7","F8"]
      : ["C1","C2","C3","C4","C5","C6","C7","F1","F2","F3","F4","F5","F6","F7","F8"];

    const ai = await callOpenAI({
      product: page, description: description || inputText,
      group: selectedGroup, subtype, images, checklistIds: idsForGroup
    });

    let actualGroup = selectedGroup === "auto" ? ai.product?.group : selectedGroup;
    if (!["chemical","food"].includes(actualGroup)) actualGroup = "unsupported";
    if (actualGroup === "unsupported") {
      return NextResponse.json({
        product: { ...ai.product, groupLabel: "지원 범위 외 또는 분류 보류", sourceUrl: page.finalUrl || url },
        overall: { headline: "지원 제품군인지 확인할 수 없습니다.", message: "생활화학제품 또는 식품용 기구·용기·포장재인지 확인한 뒤 다시 분석해 주세요." },
        checklist: [], adClaims: ai.adClaims || [], adSignals: ai.adSignals || [],
        limitations: [...(ai.limitations || []), "제품군 또는 법적 분류가 확인되지 않아 제품별 체크리스트를 적용하지 않았습니다."],
        disclaimer: ai.disclaimer
      });
    }
    const checklist = applyChecklist(actualGroup, ai.checklist || []);
    return NextResponse.json({
      product: { ...ai.product, group: actualGroup, groupLabel: actualGroup === "chemical" ? "생활화학제품" : "식품용 기구·용기·포장재", sourceUrl: page.finalUrl || url },
      overall: ai.overall || {},
      checklist,
      adClaims: ai.adClaims || [],
      adSignals: ai.adSignals || [],
      limitations: [...(ai.limitations || []), ...(mode === "url" && !page.body ? ["상품 페이지의 상세 텍스트를 충분히 수집하지 못했을 수 있습니다."] : [])],
      disclaimer: ai.disclaimer
    });
  } catch (error) {
    return NextResponse.json({ error: error.message || "분석 중 오류가 발생했습니다." }, { status: 400 });
  }
}
