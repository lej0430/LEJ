export const CHECKLISTS = {
  chemical: [
    { id:"C1", label:"제품 유형 및 법적 분류", key:"product_classification", prompt:"제품 용도와 형태를 바탕으로 생활화학제품의 세부 유형 및 법적 분류를 확인한다. 단정할 자료가 없으면 보류한다." },
    { id:"C2", label:"신고·승인 정보", key:"notification", prompt:"안전확인대상생활화학제품 신고·승인 정보와 제품명·제조사·제품 유형의 일치 여부를 확인한다. 번호가 없다는 이유만으로 위반 판정하지 않는다." },
    { id:"C3", label:"성분 정보", key:"ingredients", prompt:"표시된 성분과 함량 정보를 추출하고, 공개되지 않은 정보는 미확인으로 기록한다." },
    { id:"C4", label:"안전기준 관련 정보", key:"safety_standard", prompt:"해당 품목에 실제 적용되는 안전기준 및 시험자료가 제시됐는지 확인한다. 시험결과가 없으면 적합/부적합을 판단하지 않는다." },
    { id:"C5", label:"표시·주의사항", key:"labeling", prompt:"해당 유형에 적용되는 표시사항, 사용방법, 주의사항의 표시 여부를 확인한다. 법적 분류가 불명확하면 적용 여부를 보류한다." },
    { id:"C6", label:"안전성 광고 표현", key:"safety_claims", prompt:"무독성·무해성·환경친화적 등 표현을 추출하고 법 제34조 적용 대상인지 별도로 검토한다. 표현 탐지만으로 위법 판정하지 않는다." },
    { id:"C7", label:"효능·효과 광고", key:"efficacy_claims", prompt:"탈취·살균·항균 등 효능 주장을 추출하고 신고·승인된 효능 범위나 시험 근거와 비교한다." }
  ],
  food: [
    { id:"F1", label:"식품 접촉 용도", key:"food_contact", prompt:"식품과 직접 접촉하는 기구·용기·포장인지 확인한다. 불명확하면 분류 보류한다." },
    { id:"F2", label:"재질 정보", key:"material", prompt:"스테인리스, 합성수지, 실리콘, 유리·도자기 등 재질을 추출한다." },
    { id:"F3", label:"복합 재질 구성", key:"components", prompt:"본체·뚜껑·코팅·내부 라이너 등 부위별 재질을 각각 확인한다. 일부 재질 확인을 전체 재질 확인으로 확대하지 않는다." },
    { id:"F4", label:"식품용 표시", key:"food_grade_mark", prompt:"식품용 표시 또는 도안의 존재를 확인한다. 표시를 안전성 인증이나 기준 적합 판정으로 해석하지 않는다." },
    { id:"F5", label:"용출·잔류 기준", key:"migration", prompt:"재질과 용도에 적용되는 식약처 기준 및 시험결과가 있는지 확인한다. 시험값과 기준값이 없으면 적합 판정하지 않는다." },
    { id:"F6", label:"시험자료의 적합성", key:"test_report", prompt:"시험기관, 시험항목, 시험대상 제품, 시험조건, 발급일 및 제품 동일성을 확인한다. 다른 제품의 자료는 근거로 인정하지 않는다." },
    { id:"F7", label:"사용 조건 광고", key:"use_conditions", prompt:"전자레인지·식기세척기·고온 사용 등 주장을 추출하고 해당 조건의 근거와 비교한다." },
    { id:"F8", label:"안전성 광고 표현", key:"safety_claims", prompt:"Food-grade·무독성·100% 안전 등의 표현을 추출하고 의미와 근거의 일치 여부를 분석한다." }
  ]
};

export function normalizeStatus(status) {
  const allowed = ["확인", "근거 불충분", "확인 불가", "부적합 확인", "추가 검토", "해당 없음"];
  return allowed.includes(status) ? status : "확인 불가";
}

export function applyChecklist(group, aiItems = []) {
  const base = CHECKLISTS[group] || [];
  return base.map(rule => {
    const found = aiItems.find(x => x.id === rule.id) || {};
    let status = normalizeStatus(found.status);
    // Safety guard: AI alone cannot assert an official failure.
    if (status === "부적합 확인" && !found.officialFinding) status = "추가 검토";
    return {
      id: rule.id,
      label: rule.label,
      status,
      shortReason: found.shortReason || "상품 페이지와 제공된 자료에서 충분한 근거를 확인하지 못했습니다.",
      finding: found.finding || "",
      reason: found.reason || rule.prompt,
      evidence: Array.isArray(found.evidence) ? found.evidence : [],
      missingInfo: found.missingInfo || ""
    };
  });
}
