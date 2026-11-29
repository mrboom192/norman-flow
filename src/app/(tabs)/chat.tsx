import {
  desktopContentWidth,
  useDesktopLayout,
} from "../../components/desktopLayout";
import { useLocalSearchParams } from "expo-router";
import { ArrowUp, FileText, Lightbulb, RotateCcw } from "lucide-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Easing,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import { buildChatContext } from "../../analysis/chatContext";
import {
  computeCrashStats,
  policeLocationSplit,
} from "../../analysis/crashStats";
import { prettifyRoadNames, segmentNames } from "../../analysis/roads";
import { askChat } from "../../services/aiChat";
import { describeDataset } from "../../services/dataset";
import { useTourTarget } from "../../components/tourTargets";
import { QuestionList, useDataQuestions } from "../../components/ChatQuestions";
import { Sheet } from "../../components/Sheet";
import { PegasusGlyph } from "../../components/Pegasus";
import { FocusFade } from "../../components/motion";
import { HeaderBand, Input, Row, T } from "../../components/ui";
import { faqs } from "../../config/faq";
import { combine, useFlow } from "../../store/useFlow";
import { colors, fonts, useTheme } from "../../theme";

type Message = {
  role: "bot" | "user";
  text: string;
  source?: string;
  /** "How I got this": files, fields or pages the AI answer used. */
  sources?: string[];
};

const greeting: Message = {
  role: "bot",
  text: "Hi! Ask me about the data: where it came from, how the rankings work, or how to add new files. I answer only from the data loaded in this app.",
};

export default function Chat() {
  const desktop = useDesktopLayout();
  const c = useTheme(),
    results = useFlow((s) => s.results),
    files = useFlow((s) => s.files),
    settings = useFlow((s) => s.settings),
    [thinking, setThinking] = useState(false),
    [aiUnavailable, setAiUnavailable] = useState(false),
    params = useLocalSearchParams<{ question?: string; ask?: string }>(),
    [draft, setDraft] = useState(""),
    [messages, setMessages] = useState<Message[]>([greeting]),
    [questionsOpen, setQuestionsOpen] = useState(false),
    scroll = useRef<React.ComponentRef<typeof ScrollView>>(null),
    last = useRef("");
  const followReplies = useRef(true);
  // Changes on "Start a new chat", so a reply still on its way is dropped.
  const chatId = useRef(0);
  const inputTarget = useTourTarget("chat-input");
  // Questions answered from the loaded analysis, so they always have real results.
  const inputs = useMemo(() => combine(files), [files]);
  const crashes = useMemo(
    () => computeCrashStats(inputs, results, policeLocationSplit(files)),
    [files, inputs, results],
  );
  const dataQuestions = useDataQuestions();
  // Three short starters while the chat is empty: one about the data, two
  // common questions.
  const starters = [
    dataQuestions[0],
    faqs[0]?.question,
    faqs[1]?.question,
  ].filter((q): q is string => Boolean(q));
  const started = messages.length > 1;

  async function send(text: string) {
    const question = text.trim();
    if (!question || thinking) return;
    followReplies.current = true;
    const history = messages.slice(1).map(({ role, text }) => ({ role, text }));
    const chat = chatId.current;
    setMessages((m) => [...m, { role: "user", text: question }]);
    setDraft("");
    setThinking(true);
    const answer = await askChat({
      question,
      history,
      results,
      data: { inputs },
      context: buildChatContext({
        inputs,
        results,
        crashes,
        dataset: describeDataset(results, files, settings).header,
      }),
    });
    // "Start a new chat" while waiting: drop the old chat's reply.
    if (chat !== chatId.current) return;
    setAiUnavailable(answer.mode === "basic");
    setMessages((m) => [
      ...m,
      {
        role: "bot",
        // Show the City's all-caps names in title case, and SH-9.
        text: prettifyRoadNames(answer.text, segmentNames(inputs.segments)),
        source: answer.source,
        sources: answer.sources,
      },
    ]);
    setThinking(false);
  }
  const sendRef = useRef(send);
  useEffect(() => {
    sendRef.current = send;
  });
  // Questions asked from Home or Menu arrive as route params; `ask` changes
  // each time so the same question can be asked again.
  useEffect(() => {
    const key = `${params.ask ?? ""}|${params.question ?? ""}`;
    if (params.question && key !== last.current) {
      last.current = key;
      void sendRef.current(params.question);
    }
  }, [params.question, params.ask]);

  return (
    <KeyboardAvoidingView
      style={{
        flex: 1,
        backgroundColor: c.background,
        ...(desktop && {
          flexDirection: "row",
          width: "100%",
          maxWidth: desktopContentWidth,
          alignSelf: "center",
          padding: 28,
          gap: 24,
        }),
      }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View
        style={{
          flex: 1,
          minWidth: 0,
          ...(desktop && {
            backgroundColor: c.surface,
            borderRadius: 24,
            overflow: "hidden",
          }),
        }}
      >
        <HeaderBand bleed={0} top={0} style={{ paddingBottom: 0 }}>
          <Row
            style={{ paddingHorizontal: 20, paddingTop: 20, paddingBottom: 12 }}
          >
            <Row style={{ flex: 1, justifyContent: "flex-start", gap: 12 }}>
              <View
                style={{
                  height: 44,
                  width: 44,
                  borderRadius: 14,
                  // A white tile on dark header bands; dark on desktop and on
                  // light (Yellow, White) headers.
                  backgroundColor:
                    desktop || c.onHeader !== colors.white
                      ? colors.ink
                      : colors.white,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <PegasusGlyph
                  color={
                    desktop || c.onHeader !== colors.white
                      ? colors.white
                      : c.header
                  }
                  size={28}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Row style={{ justifyContent: "flex-start", gap: 8 }}>
                  <T heading size={28}>
                    Chatbot
                  </T>
                  <View
                    style={{
                      paddingHorizontal: 8,
                      paddingVertical: 2,
                      borderRadius: 999,
                      backgroundColor: c.accent,
                    }}
                  >
                    <T
                      size={11}
                      style={{ fontFamily: fonts.bold, color: c.onAccent }}
                    >
                      Beta
                    </T>
                  </View>
                </Row>
                <T muted size={12}>
                  AI answers from the data in this analysis
                </T>
              </View>
            </Row>
            <Row style={{ gap: 8 }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Questions"
                accessibilityHint="Opens suggested and common questions"
                onPress={() => setQuestionsOpen(true)}
                style={({ pressed }) => ({
                  width: 44,
                  height: 44,
                  borderRadius: 22,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: c.dataSurface,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <Lightbulb size={20} color={c.ink} />
              </Pressable>
              {started && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Start a new chat"
                  onPress={() => {
                    chatId.current += 1;
                    setMessages([greeting]);
                    setThinking(false);
                    setAiUnavailable(false);
                  }}
                  style={({ pressed }) => ({
                    width: 44,
                    height: 44,
                    borderRadius: 22,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: c.dataSurface,
                    opacity: pressed ? 0.7 : 1,
                  })}
                >
                  <RotateCcw size={19} color={c.ink} />
                </Pressable>
              )}
            </Row>
          </Row>
        </HeaderBand>
        <FocusFade style={{ flex: 1 }}>
          <ScrollView
            ref={scroll}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              paddingHorizontal: 20,
              paddingTop: 4,
              paddingBottom: 16,
              gap: 12,
              flexGrow: 1,
            }}
            scrollEventThrottle={32}
            onScroll={({
              nativeEvent: { contentSize, contentOffset, layoutMeasurement },
            }) => {
              followReplies.current =
                contentSize.height -
                  contentOffset.y -
                  layoutMeasurement.height <
                72;
            }}
            onContentSizeChange={() =>
              started &&
              followReplies.current &&
              scroll.current?.scrollToEnd({ animated: true })
            }
          >
            {messages.map((m, i) => (
              <Bubble key={i} message={m} />
            ))}
            {thinking && <Thinking />}
          </ScrollView>

          {aiUnavailable && (
            <T
              muted
              size={12}
              accessibilityLiveRegion="polite"
              style={{ paddingHorizontal: 20, paddingBottom: 8 }}
            >
              AI unavailable, showing basic answers.
            </T>
          )}
          {/* The text box: pinned under the messages, set apart by a border. */}
          <View
            {...inputTarget}
            style={{
              borderTopWidth: 1,
              borderColor: c.border,
              backgroundColor: c.surface,
            }}
          >
            {!started && starters.length > 0 && (
              <ScrollView
                horizontal
                keyboardShouldPersistTaps="handled"
                showsHorizontalScrollIndicator={false}
                style={{ flexGrow: 0 }}
                contentContainerStyle={{
                  gap: 8,
                  paddingHorizontal: 16,
                  paddingTop: 10,
                }}
              >
                {starters.map((q) => (
                  <Pressable
                    key={q}
                    accessibilityRole="button"
                    accessibilityLabel={`Ask: ${q}`}
                    onPress={() => send(q)}
                    style={({ pressed }) => ({
                      minHeight: 44,
                      maxWidth: 280,
                      paddingHorizontal: 12,
                      paddingVertical: 6,
                      // Long questions wrap at larger text sizes.
                      borderRadius: 22,
                      justifyContent: "center",
                      borderWidth: 1,
                      borderColor: c.inputBorder,
                      backgroundColor: c.dataSurface,
                      opacity: pressed ? 0.7 : 1,
                    })}
                  >
                    <T
                      size={12}

                      style={{ fontFamily: fonts.medium }}
                    >
                      {q}
                    </T>
                  </Pressable>
                ))}
              </ScrollView>
            )}
            <Row
              style={{
                paddingHorizontal: 16,
                paddingTop: 10,
                paddingBottom: 12,
                gap: 10,
              }}
            >
              <Input
                value={draft}
                onChangeText={setDraft}
                placeholder="Ask about the data…"
                style={{ flex: 1 }}
                onSubmitEditing={() => send(draft)}
                returnKeyType="send"
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Send message"
                accessibilityState={{ disabled: !draft.trim() }}
                disabled={!draft.trim()}
                onPress={() => send(draft)}
                style={({ pressed }) => ({
                  width: 50,
                  height: 50,
                  borderRadius: 25,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: draft.trim() ? c.primary : c.dataSurface,
                  opacity: pressed ? 0.75 : 1,
                })}
              >
                <ArrowUp
                  size={21}
                  color={draft.trim() ? c.onPrimary : c.muted}
                />
              </Pressable>
            </Row>
          </View>
        </FocusFade>
      </View>
      <Sheet
        title="Questions"
        visible={questionsOpen}
        onClose={() => setQuestionsOpen(false)}
      >
        <QuestionList
          onAsk={(q) => {
            setQuestionsOpen(false);
            void send(q);
          }}
        />
      </Sheet>
    </KeyboardAvoidingView>
  );
}

function Bubble({ message: m }: { message: Message }) {
  const c = useTheme();
  const user = m.role === "user";
  return (
    <View
      style={{
        alignSelf: user ? "flex-end" : "flex-start",
        maxWidth: "86%",
        gap: 6,
      }}
    >
      <View
        style={{
          paddingHorizontal: 15,
          paddingVertical: 12,
          borderRadius: 22,
          borderBottomLeftRadius: user ? 22 : 6,
          borderBottomRightRadius: user ? 6 : 22,
          backgroundColor: user ? c.primary : c.dataSurface,
        }}
      >
        <T
          size={14}
          style={{ color: user ? c.onPrimary : c.ink, lineHeight: 20 }}
        >
          {m.text}
        </T>
      </View>
      {m.source && (
        <Row
          style={{
            justifyContent: "flex-start",
            gap: 10,
            padding: 12,
            borderRadius: 18,
            borderWidth: 1,
            borderColor: c.border,
          }}
        >
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: 10,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: c.dataSurface,
            }}
          >
            <FileText size={17} color={c.ink} />
          </View>
          <View style={{ flex: 1 }}>
            <T size={13} style={{ fontFamily: fonts.bold }}>
              {m.source}
            </T>
            <T muted size={11}>
              Capacity table and ACOG PDF in Menu
            </T>
          </View>
        </Row>
      )}
      {!!m.sources?.length && <HowIGotThis sources={m.sources} />}
    </View>
  );
}

function HowIGotThis({ sources }: { sources: string[] }) {
  const c = useTheme(),
    [open, setOpen] = useState(false);
  return (
    <View style={{ gap: 4 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={{ minHeight: 44, justifyContent: "center" }}
      >
        <T size={12} style={{ fontFamily: fonts.bold, color: c.primaryText }}>
          {open ? "Hide how I got this" : "How I got this"}
        </T>
      </Pressable>
      {open &&
        sources.map((s) => (
          <T key={s} muted size={12}>
            • {s}
          </T>
        ))}
    </View>
  );
}

/** Animated "Thinking…" bubble while the AI answers. */
function Thinking() {
  const c = useTheme();
  const [pulse] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(pulse, {
        toValue: 1,
        duration: 900,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: Platform.OS !== "web",
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return (
    <View
      accessibilityLiveRegion="polite"
      accessibilityLabel="Thinking"
      style={{
        alignSelf: "flex-start",
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingHorizontal: 15,
        paddingVertical: 12,
        borderRadius: 22,
        borderBottomLeftRadius: 6,
        backgroundColor: c.dataSurface,
      }}
    >
      {[0, 1, 2].map((i) => (
        <Animated.View
          key={i}
          style={{
            width: 7,
            height: 7,
            borderRadius: 4,
            backgroundColor: c.muted,
            opacity: pulse.interpolate({
              inputRange: [0, (i + 1) / 4, 1],
              outputRange: [0.3, 1, 0.3],
            }),
          }}
        />
      ))}
      <T muted size={13}>
        Thinking…
      </T>
    </View>
  );
}
