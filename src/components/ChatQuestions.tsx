import { router } from "expo-router";
import { ArrowUpRight, Sparkles } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { collisionHeavySegments } from "../analysis/explain";
import { displayRoad } from "../analysis/roads";
import { faqTopics, type FaqTopic, suggestedFaqs } from "../config/faq";
import { useFlow, useIsAdmin } from "../store/useFlow";
import { fonts, useTheme } from "../theme";
import { BleedScroll } from "./ChipRow";
import { Row, T } from "./ui";

/**
 * Suggested questions about specific roads and wards, built from the loaded
 * results so they always have real answers.
 */
export function useDataQuestions() {
  const results = useFlow((s) => s.results);
  const ward = useFlow((s) => s.ward);
  return useMemo(() => {
    const list = results?.wards[ward]?.combined ?? [];
    const [top, second] = list;
    const heavy = results ? collisionHeavySegments(results, 1)[0] : undefined;
    const name = (s: { road: string; index: number }) =>
      `${displayRoad(s.road)} segment ${s.index}`;
    return [
      `What’s #1 in Ward ${ward}?`,
      ...(top && second
        ? [`Why does ${name(top)} rank above ${name(second)} in Ward ${ward}?`]
        : []),
      ...(heavy
        ? [`Why is ${name(heavy)} high on collisions but lower on V/C?`]
        : []),
      ...(top ? [`How many collisions on ${name(top)}?`] : []),
    ];
  }, [results, ward]);
}

/** Opens the Chatbot tab and asks a question there (from Menu, Home…). */
export function askInChat(question: string) {
  router.navigate({
    pathname: "/chat",
    // `ask` is new each time, so the same question can be asked again.
    params: { question, ask: String(Date.now()) },
  });
}

/**
 * The two question groups: "From the data" (road and ward questions) and
 * "Common questions" (FAQ by topic tabs). Used by the Chatbot's Questions
 * sheet and the Menu's Common questions section.
 */
export function QuestionList({ onAsk }: { onAsk: (question: string) => void }) {
  const c = useTheme();
  const dataQuestions = useDataQuestions();
  const faqs = suggestedFaqs(useIsAdmin());
  const [topic, setTopic] = useState<FaqTopic>("Rankings");
  return (
    <View style={{ gap: 12 }}>
      <Row style={{ justifyContent: "flex-start", gap: 6 }}>
        <Sparkles size={16} color={c.ink} />
        <T heading size={17}>
          From the data
        </T>
      </Row>
      {dataQuestions.map((q) => (
        <QuestionRow key={q} question={q} onPress={() => onAsk(q)} />
      ))}
      <T heading size={17} style={{ marginTop: 8 }}>
        Common questions
      </T>
      <BleedScroll label="Question topics">
        {faqTopics.map((t) => {
          const active = t === topic;
          return (
            <Pressable
              key={t}
              accessibilityRole="button"
              accessibilityLabel={`${t} questions`}
              accessibilityState={{ selected: active }}
              onPress={() => setTopic(t)}
              style={{
                minHeight: 40,
                paddingHorizontal: 14,
                borderRadius: 999,
                justifyContent: "center",
                borderWidth: 1,
                borderColor: active ? c.primaryOutline : c.border,
                backgroundColor: active ? c.primary : c.surface,
              }}
            >
              <T
                size={13}
                style={{
                  fontFamily: fonts.bold,
                  color: active ? c.onPrimary : c.muted,
                }}
              >
                {t}
              </T>
            </Pressable>
          );
        })}
      </BleedScroll>
      <View>
        {faqs
          .filter((f) => f.topic === topic)
          .map((f, i) => (
            <QuestionRow
              key={f.question}
              question={f.question}
              divider={i > 0}
              flat
              onPress={() => onAsk(f.question)}
            />
          ))}
      </View>
    </View>
  );
}

export function QuestionRow({
  question,
  onPress,
  divider = false,
  flat = false,
}: {
  question: string;
  onPress: () => void;
  divider?: boolean;
  flat?: boolean;
}) {
  const c = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Ask: ${question}`}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: flat ? 52 : 54,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingHorizontal: flat ? 0 : 16,
        borderRadius: flat ? 0 : 18,
        borderTopWidth: divider ? 1 : 0,
        borderColor: c.divider,
        backgroundColor: flat ? "transparent" : c.dataSurface,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <T size={14} style={{ flex: 1, fontFamily: fonts.medium }}>
        {question}
      </T>
      <ArrowUpRight size={18} color={c.muted} />
    </Pressable>
  );
}
