import type { QualityConcern } from "@contextual/core";
import type { UiLocale } from "./messages";

type Copy = {
  incomplete: string;
  sentence: string;
  scene: string;
  kinds: Partial<Record<QualityConcern["type"], string>> & { other: string };
};
const messages: Record<UiLocale, Copy> = {
  "zh-TW": {
    incomplete: "AI 沒有完成這個場景的語意檢查，內容可能有誤，請對照原文閱讀。",
    sentence: "這句可能有誤",
    scene: "這個場景可能有誤",
    kinds: {
      mistranslation: "翻譯或意思",
      unsupported_inference: "原文沒有明說的推論",
      invalid_construction: "文法說明",
      example_mismatch: "例句",
      uncertainty_bypass: "把不確定的內容說得太肯定",
      unit_boundary: "句子切分",
      other: "內容",
    },
  },
  "zh-CN": {
    incomplete: "AI 没有完成这个场景的语义检查，内容可能有误，请对照原文阅读。",
    sentence: "这句可能有误",
    scene: "这个场景可能有误",
    kinds: {
      mistranslation: "翻译或意思",
      unsupported_inference: "原文没有明说的推论",
      invalid_construction: "语法说明",
      example_mismatch: "例句",
      uncertainty_bypass: "把不确定的内容说得太肯定",
      unit_boundary: "句子切分",
      other: "内容",
    },
  },
  en: {
    incomplete:
      "The AI did not finish checking this scene's meaning. It may contain errors, so compare it with the original.",
    sentence: "This sentence may contain an error",
    scene: "This scene may contain an error",
    kinds: {
      mistranslation: "translation or meaning",
      unsupported_inference: "a claim the original does not state",
      invalid_construction: "grammar explanation",
      example_mismatch: "example",
      uncertainty_bypass: "something uncertain stated as fact",
      unit_boundary: "sentence division",
      other: "content",
    },
  },
  ja: {
    incomplete:
      "このシーンの意味の確認は AI が完了できませんでした。誤りの可能性があるため、原文と照らし合わせてください。",
    sentence: "この文には誤りがある可能性があります",
    scene: "このシーンには誤りがある可能性があります",
    kinds: {
      mistranslation: "翻訳または意味",
      unsupported_inference: "原文にない推測",
      invalid_construction: "文法の説明",
      example_mismatch: "例文",
      uncertainty_bypass: "不確かな内容の断定",
      unit_boundary: "文の区切り",
      other: "内容",
    },
  },
  ko: {
    incomplete:
      "AI가 이 장면의 의미 확인을 마치지 못했습니다. 오류가 있을 수 있으니 원문과 비교해 주세요.",
    sentence: "이 문장에 오류가 있을 수 있습니다",
    scene: "이 장면에 오류가 있을 수 있습니다",
    kinds: {
      mistranslation: "번역 또는 의미",
      unsupported_inference: "원문에 없는 추론",
      invalid_construction: "문법 설명",
      example_mismatch: "예문",
      uncertainty_bypass: "불확실한 내용을 단정함",
      unit_boundary: "문장 구분",
      other: "내용",
    },
  },
};

export const qualityConcernCopy = (locale: UiLocale) => messages[locale];
export function qualityConcernLabel(
  locale: UiLocale,
  concerns: QualityConcern[],
  place: "sentence" | "scene",
) {
  const copy = messages[locale];
  const kinds = [...new Set(concerns.map(c => copy.kinds[c.type] ?? copy.kinds.other))];
  const list = locale === "en" || locale === "ko" ? ", " : "、";
  return copy[place] + (locale === "en" || locale === "ko" ? ": " : "：") + kinds.join(list);
}
