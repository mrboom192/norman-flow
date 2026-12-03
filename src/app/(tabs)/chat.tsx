import {
  desktopContentWidth,
  useDesktopLayout,
} from "../../components/desktopLayout";
import { router, useLocalSearchParams } from "expo-router";
import {
  ArrowRight,
  ArrowUp,
  FileText,
  Lightbulb,
  ListOrdered,
  MapPin,
  MessagesSquare,
  RotateCcw,
  type LucideIcon,
} from "lucide-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Image,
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
import {
  answerBlocks,
  rankTarget,
  type AnswerBlock,
} from "../../analysis/chatRoads";
import { prettifyRoadNames, segmentNames } from "../../analysis/roads";
import type { RankKind } from "../../analysis/types";
import { pageLinks, type PageLink } from "../../analysis/chatLinks";
import {
  answerSources,
  linkifyText,
  type SourceRow,
} from "../../analysis/chatDeepLinks";
import { dotted, openExplain } from "../../components/ExplainMetric";
import { openRoad } from "../../services/roadLinks";
import { useTabScrollTop } from "../../services/tabScroll";
import { askChat, fallbackNote } from "../../services/aiChat";
import { dismissKeyboard, keepInputFocus } from "../../services/keyboard";
import { describeDataset, rankingCountYears } from "../../services/dataset";
import { useTourTarget } from "../../components/tourTargets";
import { QuestionList, useDataQuestions } from "../../components/ChatQuestions";
import { TourSpot } from "../../components/TourSpot";
import { Sheet } from "../../components/Sheet";
import { ChatsSheet } from "../../components/ChatHistory";
import {
  chatTitle,
  newChatId,
  type ChatRecord,
  type StoredMessage,
  useChats,
} from "../../services/chatHistory";
import { keepChat, syncChatsFor } from "../../services/cloud/chats";
import { HeaderButtons } from "../../components/HeaderButtons";
import { FocusFade } from "../../components/motion";
import {
  HeaderBand,
  Input,
  nativeLabel,
  Row,
  T,
  WebOnlyText,
  boxRadius,
} from "../../components/ui";
import { suggestedFaqs } from "../../config/faq";
import { combine, effectiveWatchLine, isAdminState, useFlow, useIsAdmin } from "../../store/useFlow";
import { fonts, useTheme } from "../../theme";

/** The app icon for the header (132 px, shown at 44). */
const appIconSmall = require("../../../assets/images/app-icon-small.png");

type Message = {
  role: "bot" | "user";
  text: string;
  source?: string;
  /** "How I got this": the data used, and files, fields or pages. */
  sources?: string[];
  /** "How I got this" rows that open the exact source (Data page, Sources entry, Glossary term). */
  sourceRows?: SourceRow[];
  /** The answer split into text and named roads (each with buttons). */
  blocks?: AnswerBlock[];
  /** Buttons to app pages ("Open the Excel tool"). */
  links?: PageLink[];
  /** Which ranking and ward "View in Rankings" opens. */
  target?: { kind?: RankKind; ward: number | "all" };
};

const greeting: Message = {
  role: "bot",
  text: "Hi! Ask me about the data or how to find certain things in the app.",
};

export default function Chat() {
  const desktop = useDesktopLayout();
  const c = useTheme(),
    results = useFlow((s) => s.results),
    files = useFlow((s) => s.files),
    settings = useFlow((s) => s.settings),
    loadedVersion = useFlow((s) =>
      [...s.savedVersions, ...s.cloudVersions].find(
        (v) => v.id === s.activeVersionId,
      ),
    ),
    [thinking, setThinking] = useState(false),
    [fallback, setFallback] = useState<"offline" | "ai" | null>(null),
    params = useLocalSearchParams<{ question?: string; ask?: string }>(),
    [draft, setDraft] = useState(""),
    [messages, setMessages] = useState<Message[]>([greeting]),
    [questionsOpen, setQuestionsOpen] = useState(false),
    [chatsOpen, setChatsOpen] = useState(false),
    [saveError, setSaveError] = useState(""),
    scroll = useRef<React.ComponentRef<typeof ScrollView>>(null),
    last = useRef("");
  useTabScrollTop("/chat", scroll);
  const followReplies = useRef(true);
  // Changes on "Start a new chat", so a reply still on its way is dropped.
  const chatId = useRef(0);
  const inputTarget = useTourTarget("chat-input");
  const historyTarget = useTourTarget("chat-history");
  // Questions answered from the loaded analysis, so they always have real results.
  const inputs = useMemo(() => combine(files), [files]);
  const crashes = useMemo(
    () => computeCrashStats(inputs, results, policeLocationSplit(files)),
    [files, inputs, results],
  );
  const dataQuestions = useDataQuestions();
  // Three short starters while the chat is empty: one about the data, two
  // common questions.
  // Never a hidden question (e.g. "Can you see my password?").
  const isAdmin = useIsAdmin();
  const faqs = suggestedFaqs(isAdmin);
  const starters = [
    dataQuestions[0],
    faqs[0]?.question,
    faqs[1]?.question,
  ].filter((q): q is string => Boolean(q));
  const started = messages.length > 1;
  const chatsError = useChats((s) => s.error);
  const chatsLoading = useChats((s) => s.loading);
  const typing = useChats((s) => s.typing);
  const keyboardInset = useKeyboardInset(typing);
  // The chat list follows whoever is signed in (account chats from Supabase,
  // or this visit's guest chats).
  const userId = useFlow((s) => s.cloudUser?.id ?? null);
  useEffect(() => {
    void syncChatsFor(userId);
  }, [userId]);
  // Keep the newest message in view when the keyboard opens or closes.
  useEffect(() => {
    const t = setTimeout(
      () => scroll.current?.scrollToEnd({ animated: true }),
      250,
    );
    return () => clearTimeout(t);
  }, [typing, keyboardInset]);
  function newChat() {
    chatId.current += 1;
    setMessages([greeting]);
    setThinking(false);
    setFallback(null);
    setSaveError("");
    useChats.setState({ activeId: null });
  }
  function openChat(chat: ChatRecord) {
    chatId.current += 1;
    setMessages([greeting, ...(chat.messages as Message[])]);
    setThinking(false);
    setFallback(null);
    setSaveError("");
    useChats.setState({ activeId: chat.id });
    followReplies.current = true;
    setTimeout(() => scroll.current?.scrollToEnd({ animated: false }), 50);
  }
  /** Saves the conversation as a chat (to the account when signed in). */
  function saveChat(all: Message[]) {
    const { activeId, chats } = useChats.getState();
    const existing = chats.find((x) => x.id === activeId);
    const now = new Date().toISOString();
    const asked = all.filter((m) => m.role === "user");
    const record: ChatRecord = {
      id: existing?.id ?? newChatId(),
      title: existing?.title ?? chatTitle(asked[0]?.text ?? ""),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      messages: all.slice(1) as unknown as StoredMessage[],
    };
    setSaveError("");
    keepChat(record).catch((e) =>
      setSaveError(e instanceof Error ? e.message : String(e)),
    );
  }

  // Set at once on a send, so a quick second tap (before the next render)
  // can't send the message twice.
  const sending = useRef(false);
  async function send(text: string) {
    const question = text.trim();
    if (!question || thinking || sending.current) return;
    sending.current = true;
    followReplies.current = true;
    const history = messages.slice(1).map(({ role, text }) => ({ role, text }));
    const chat = chatId.current;
    const asked: Message[] = [...messages, { role: "user", text: question }];
    setMessages(asked);
    // Clear the box, then close the keyboard so the answer is visible.
    setDraft("");
    dismissKeyboard();
    setThinking(true);
    // The data this answer uses: whatever is loaded right now (bundled FY26,
    // an import, a restore or a saved version).
    const dataset = describeDataset(results, files, settings);
    const dataUsed = loadedVersion
      ? `Saved version: ${loadedVersion.name}`
      : dataset.viewing
          .replace(/^Viewing /, "")
          .replace(/^\w/, (x) => x.toUpperCase())
          .replace(/\.$/, "");
    // The watch line in use (the user's setting) at the time of asking.
    const watchLine = effectiveWatchLine(useFlow.getState());
    // City admins can be pointed to admin-only pages; nobody else.
    const admin = isAdminState(useFlow.getState());
    // Offline: answer from the app's data without trying the AI.
    const offline = useFlow.getState().online === false;
    const countYears = rankingCountYears(files);
    // Whatever happens, the next message can be sent.
    let answer: Awaited<ReturnType<typeof askChat>>;
    try {
      answer = await askChat({
        question,
        history,
        results,
        offline,
        data: { inputs, watchLine, admin, countYears },
        context: buildChatContext({
          countYears,
          inputs,
          results,
          crashes,
          watchLine,
          admin,
          dataset: [`Data in use: ${dataUsed}.`, dataset.header, dataset.whatIf]
            .filter(Boolean)
            .join(" "),
        }),
      });
    } finally {
      sending.current = false;
    }
    // "Start a new chat" while waiting: drop the old chat's reply.
    if (chat !== chatId.current) return;
    setFallback(
      answer.mode === "ai"
        ? null
        : offline ||
            (typeof navigator !== "undefined" && navigator.onLine === false)
          ? "offline"
          : "ai",
    );
    // Segment keys become "Road (From → To)"; named roads get their own line.
    const names = segmentNames(inputs.segments);
    const segments = results?.segments ?? inputs.segments;
    const blocks = answerBlocks(answer.text, segments).map((b) =>
      b.type === "text"
        ? { ...b, text: prettifyRoadNames(b.text, names) }
        : { ...b, detail: b.detail && prettifyRoadNames(b.detail, names) },
    );
    const reply: Message = {
      role: "bot",
      text: blocks
        .map((b) =>
          b.type === "text"
            ? b.text
            : `• ${b.label}${b.detail ? `: ${b.detail}` : ""}`,
        )
        .join("\n"),
      blocks,
      target: rankTarget(question, answer.text),
      links: pageLinks(question, answer.text, admin),
      source: answer.source,
      sources: [
        `Data used: ${dataUsed}${dataset.whatIf ? ` (${dataset.whatIf})` : ""}`,
        ...(answer.mode === "basic"
          ? ["Built-in answers from the loaded rankings"]
          : (answer.sources ?? [])),
      ],
      sourceRows: answerSources({
        question,
        answer: answer.text,
        notes: answer.sources,
      }),
    };
    const all = [...asked, reply];
    setMessages(all);
    setThinking(false);
    saveChat(all);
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
      {/* Web on phones: room for the on-screen keyboard, so the text box
          sits right above it (the tab bar hides while typing). */}
      <View
        style={{
          flex: 1,
          minWidth: 0,
          paddingBottom: keyboardInset,
          ...(desktop && {
            backgroundColor: c.surface,
            borderRadius: boxRadius,
            borderWidth: 1,
            borderColor: c.divider,
            boxShadow: c.cardShadow,
            overflow: "hidden",
          }),
        }}
      >
        <View style={{ flex: 1 }}>
          <ScrollView
            ref={scroll}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingBottom: 16, flexGrow: 1 }}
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
            {/* The header scrolls away with the messages: nothing is pinned. */}
            <HeaderBand bleed={0} top={0} style={{ paddingBottom: 0 }}>
              <Row
                style={{
                  paddingHorizontal: 16,
                  paddingTop: 20,
                  paddingBottom: 10,
                }}
              >
                <Row
                  style={{
                    flex: 1,
                    minWidth: 0,
                    justifyContent: "flex-start",
                    gap: 12,
                  }}
                >
                  {/* The app icon, rounded, same size as the old tile. The
                      Chatbot tab icon in the tab bar is unchanged. */}
                  <Image
                    testID="chat-header-icon"
                    source={appIconSmall}
                    accessibilityIgnoresInvertColors
                    style={{ height: 44, width: 44, borderRadius: 14 }}
                  />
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
                      Ask about the data or how to find things in the app.
                    </T>
                  </View>
                </Row>
                <HeaderButtons onHeader={!desktop} />
              </Row>
              {/* The chat's own actions, as labeled pills under the title. */}
              <Row
                style={{
                  justifyContent: "flex-start",
                  gap: 8,
                  paddingHorizontal: 16,
                  paddingBottom: 12,
                }}
              >
                <TourSpot id="chat-questions">
                <Pressable
                  accessibilityRole="button"
                  accessibilityHint="Opens suggested and common questions"
                  onPress={() => setQuestionsOpen(true)}
                  style={({ pressed }) => ({
                    minHeight: 44,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 6,
                    paddingHorizontal: 14,
                    borderRadius: 22,
                    backgroundColor: c.dataSurface,
                    opacity: pressed ? 0.7 : 1,
                  })}
                >
                  <Lightbulb size={18} color={c.ink} />
                  <T size={13} style={{ fontFamily: fonts.bold, color: c.ink }}>
                    Questions
                  </T>
                </Pressable>
                </TourSpot>
                <Pressable
                  {...historyTarget}
                  accessibilityRole="button"
                  accessibilityHint="Opens your past chats"
                  onPress={() => {
                    setChatsOpen(true);
                    // Signed in: refresh the list from the account.
                    if (userId) void syncChatsFor(userId);
                  }}
                  style={({ pressed }) => ({
                    minHeight: 44,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 6,
                    paddingHorizontal: 14,
                    borderRadius: 22,
                    backgroundColor: c.dataSurface,
                    opacity: pressed ? 0.7 : 1,
                  })}
                >
                  <MessagesSquare size={18} color={c.ink} />
                  <T size={13} style={{ fontFamily: fonts.bold, color: c.ink }}>
                    Chats
                  </T>
                </Pressable>
                {started && (
                  <Pressable
                    accessibilityRole="button"
                    onPress={newChat}
                    style={({ pressed }) => ({
                      minHeight: 44,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 6,
                      paddingHorizontal: 14,
                      borderRadius: 22,
                      backgroundColor: c.dataSurface,
                      opacity: pressed ? 0.7 : 1,
                    })}
                  >
                    <RotateCcw size={17} color={c.ink} />
                    <T
                      size={13}
                      style={{ fontFamily: fonts.bold, color: c.ink }}
                    >
                      New chat
                    </T>
                  </Pressable>
                )}
              </Row>
            </HeaderBand>
            <FocusFade
              // 20px between the header and the first bubble.
              style={{ paddingHorizontal: 16, paddingTop: 20, gap: 12 }}
            >
              {messages.map((m, i) => (
                <Bubble key={i} message={m} />
              ))}
              {thinking && <Thinking />}
              {!!saveError && (
                <T
                  size={12}
                  accessibilityRole="alert"
                  style={{ color: c.dangerText, fontFamily: fonts.medium }}
                >
                  {saveError}
                </T>
              )}
            </FocusFade>
          </ScrollView>

          {fallback && (
            <T
              muted
              size={12}
              testID="chat-fallback"
              accessibilityLiveRegion="polite"
              style={{ paddingHorizontal: 16, paddingBottom: 8 }}
            >
              {fallbackNote[fallback]}
            </T>
          )}
          {/* The text box: pinned under the messages, set apart by a border. */}
          <View
            {...inputTarget}
            // The install banner sits above this block (text box and
            // suggested questions) on this page, so it never covers it.
            onLayout={(e) => {
              inputTarget.onLayout(e);
              useChats.setState({
                inputHeight: Math.round(e.nativeEvent.layout.height),
              });
            }}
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
                      backgroundColor: c.surface,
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
                placeholder="Ask about the data or the app…"
                style={{ flex: 1 }}
                onSubmitEditing={() => send(draft)}
                // Send clears the box and closes the keyboard itself.
                blurOnSubmit={false}
                returnKeyType="send"
                // Phones: the tab bar hides while the keyboard is open.
                onFocus={() => {
                  if (!desktop) useChats.setState({ typing: true });
                }}
                onBlur={() => useChats.setState({ typing: false })}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Send message"
                accessibilityState={{ disabled: !draft.trim() || thinking }}
                disabled={!draft.trim() || thinking}
                testID="chat-send"
                // iPhone: the tap goes to Send instead of first closing the
                // keyboard (one tap sends).
                {...keepInputFocus}
                onPress={() => send(draft)}
                style={({ pressed }) => ({
                  width: 50,
                  height: 50,
                  borderRadius: 25,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor:
                    draft.trim() && !thinking ? c.primary : c.dataSurface,
                  opacity: pressed ? 0.75 : 1,
                })}
              >
                <ArrowUp
                  size={21}
                  color={draft.trim() && !thinking ? c.onPrimary : c.muted}
                />
              </Pressable>
            </Row>
          </View>
        </View>
      </View>
      <ChatsSheet
        visible={chatsOpen}
        onClose={() => setChatsOpen(false)}
        onOpen={openChat}
        onNew={newChat}
        error={chatsError}
        loading={chatsLoading}
      />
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
          // Bot answers: white with a thin border (no tinted fill).
          backgroundColor: user ? c.primary : c.surface,
          borderWidth: user ? 0 : 1,
          borderColor: c.divider,
        }}
      >
        {m.blocks ? (
          <View style={{ gap: 10 }}>
            {m.blocks.map((b, i) =>
              b.type === "text" ? (
                <LinkedText
                  key={i}
                  text={b.text}
                  roads={roadsIn(m.blocks!)}
                  list={m.target?.kind}
                />
              ) : (
                <RoadItem key={`${b.id}-${i}`} block={b} target={m.target} />
              ),
            )}
          </View>
        ) : (
          <T
            size={14}
            style={{ color: user ? c.onPrimary : c.ink, lineHeight: 20 }}
          >
            {m.text}
          </T>
        )}
      </View>
      {!!m.links?.length && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {m.links.map((l) => (
            <RoadAction
              key={l.path}
              icon={ArrowRight}
              label={l.label}
              onPress={() => router.push(l.path as never)}
            />
          ))}
        </View>
      )}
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
      {!!m.sources?.length && (
        <HowIGotThis sources={m.sources} rows={m.sourceRows} />
      )}
    </View>
  );
}

/**
 * One named road in an answer: its name (opens the road page), the numbers
 * the answer gave, and View in Rankings / View on map.
 */
function RoadItem({
  block,
  target,
}: {
  block: Extract<AnswerBlock, { type: "road" }>;
  target?: Message["target"];
}) {
  const c = useTheme();
  const viewInRankings = () => {
    const state = useFlow.getState();
    const segment = state.results?.segments.find((s) => s.id === block.id);
    const asked = target?.ward ?? "all";
    // A ward the road isn't in falls back to citywide.
    const ward =
      asked !== "all" && segment?.wards.includes(asked) ? asked : "all";
    state.set({
      ...(ward !== "all" && { ward }),
      rankFocus: {
        id: block.id,
        ward,
        kind: target?.kind,
        brief: true,
        key: (state.rankFocus?.key ?? 0) + 1,
      },
    });
    router.navigate("/ranks");
  };
  const viewOnMap = () => {
    useFlow.getState().set({ selected: block.id });
    router.push("/search");
  };
  return (
    <View style={{ flexDirection: "row", gap: 8 }}>
      <T size={14} style={{ lineHeight: 44 }} aria-hidden>
        •
      </T>
      <View style={{ flex: 1, gap: 2 }}>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={nativeLabel(`${block.label}. Opens road details`)}
          onPress={() => openRoad(block.id)}
          style={({ pressed }) => ({
            minHeight: 44,
            justifyContent: "center",
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <T
            size={14}
            style={{
              fontFamily: fonts.bold,
              color: c.primaryText,
              textDecorationLine: "underline",
              lineHeight: 20,
            }}
          >
            {block.label}
            <WebOnlyText>. Opens road details</WebOnlyText>
          </T>
        </Pressable>
        {!!block.detail && (
          <LinkedText
            text={block.detail}
            roads={[]}
            list={target?.kind}
            road={block.id}
            size={13}
          />
        )}
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            gap: 8,
            marginTop: 6,
          }}
        >
          <RoadAction
            icon={ListOrdered}
            label="View in Rankings"
            road={block.label}
            onPress={viewInRankings}
          />
          <RoadAction
            icon={MapPin}
            label="View on map"
            road={block.label}
            onPress={viewOnMap}
          />
        </View>
      </View>
    </View>
  );
}

function RoadAction({
  icon: Icon,
  label,
  road,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  /** Which road, for screen readers ("View on map: Lindsey St (…)"). */
  road?: string;
  onPress: () => void;
}) {
  const c = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      // Screen readers hear which road ("View in Rankings: Lindsey St (…)").
      accessibilityLabel={nativeLabel(road ? `${label}: ${road}` : label)}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 44,
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        paddingHorizontal: 14,
        borderRadius: 22,
        borderWidth: 1,
        borderColor: c.inputBorder,
        backgroundColor: c.surface,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Icon size={16} color={c.ink} />
      <T size={13} style={{ fontFamily: fonts.bold }}>
        {label}
        {!!road && <WebOnlyText>{`: ${road}`}</WebOnlyText>}
      </T>
    </Pressable>
  );
}

function HowIGotThis({
  sources,
  rows = [],
}: {
  sources: string[];
  /** Each source as a row that opens the exact place. */
  rows?: SourceRow[];
}) {
  const c = useTheme(),
    [open, setOpen] = useState(false);
  // "Data used: …" always first; then each source as a row that opens it
  // (or, when none was found, the AI's own notes).
  const [dataUsed, ...notes] = sources;
  return (
    <View style={{ gap: 4 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        aria-expanded={open}
        onPress={() => setOpen(!open)}
        style={{ minHeight: 44, justifyContent: "center" }}
      >
        <T size={12} style={{ fontFamily: fonts.bold, color: c.primaryText }}>
          {open ? "Hide how I got this" : "How I got this"}
        </T>
      </Pressable>
      {open && (
        <View testID="how-i-got-this" style={{ gap: 6 }}>
          {!!dataUsed && (
            <T muted size={12}>
              {dataUsed}
            </T>
          )}
          {rows.map((r) => (
            <Pressable
              key={r.path}
              accessibilityRole="link"
              onPress={() => router.push(r.path as never)}
              style={({ pressed }) => ({
                minHeight: 44,
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                paddingHorizontal: 12,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: c.divider,
                backgroundColor: c.surface,
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <T size={12} style={{ flex: 1, color: c.ink, lineHeight: 17 }}>
                <T size={12} style={{ fontFamily: fonts.bold }}>
                  {r.label}
                </T>
                {`: ${r.place}`}
              </T>
              <ArrowRight size={15} color={c.primaryText} />
            </Pressable>
          ))}
          {/* The AI's own notes only when no row covers the answer. */}
          {(rows.length ? [] : notes).map((n) => (
              <T key={n} muted size={12}>
                • {n}
              </T>
            ))}
        </View>
      )}
    </View>
  );
}

/** The roads an answer names, for linking their names in its text. */
function roadsIn(blocks: AnswerBlock[]) {
  return blocks.flatMap((b) =>
    b.type === "road" ? [{ id: b.id, label: b.label }] : [],
  );
}

/**
 * Answer text with its road names, "Ward N", page names, V/C ratios and crash
 * counts tappable: names open their page, numbers open their explanation.
 */
function LinkedText({
  text,
  roads,
  list,
  road,
  size = 14,
}: {
  text: string;
  roads: { id: string; label: string }[];
  list?: RankKind;
  /** The road the numbers belong to (a road's own line). */
  road?: string;
  size?: number;
}) {
  const c = useTheme();
  const pieces = linkifyText(text, roads, list);
  return (
    <T size={size} style={{ color: c.ink, lineHeight: size + 6 }}>
      {pieces.map((p, i) =>
        "path" in p ? (
          <T
            key={i}
            size={size}
            accessibilityRole="link"
            onPress={() => router.push(p.path as never)}
            style={{
              color: c.primaryText,
              fontFamily: fonts.bold,
              textDecorationLine: "underline",
            }}
          >
            {p.text}
          </T>
        ) : "explain" in p ? (
          <T
            key={i}
            size={size}
            accessibilityRole="button"
            accessibilityHint="Opens an explanation"
            onPress={() => openExplain(p.explain.kind, p.explain.id ?? road)}
            style={{ fontFamily: fonts.bold, ...dotted(c.muted) }}
          >
            {p.text}
          </T>
        ) : (
          p.text
        ),
      )}
    </T>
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
        backgroundColor: c.surface,
        borderWidth: 1,
        borderColor: c.divider,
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

/**
 * Web on phones: how much of the screen the on-screen keyboard covers, from
 * the visual viewport, while the chat box has focus (0 otherwise).
 */
function useKeyboardInset(active: boolean) {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const vv = typeof window !== "undefined" ? window.visualViewport : null;
    if (Platform.OS !== "web" || !vv || !active) return;
    const measure = () => {
      // iOS scrolls the page to show the box; the padding does that instead,
      // so put the page back first, then measure what the keyboard covers.
      if (window.scrollY || document.documentElement.scrollTop)
        window.scrollTo(0, 0);
      // The app's own height: in the installed iPhone app it's stretched to
      // the full screen (appHeight.ts), taller than innerHeight there.
      const appHeight = Math.max(
        window.innerHeight,
        document.documentElement.clientHeight,
      );
      const covered = Math.max(
        0,
        appHeight - vv.height - Math.max(0, vv.offsetTop),
      );
      return covered < 80 ? 0 : Math.round(covered);
    };
    const update = () => setInset(measure());
    // On the first tap iOS opens the keyboard and scrolls the page over a few
    // hundred milliseconds, and doesn't always send a last resize event, so
    // keep measuring each frame until the value has settled (or 1.5 s).
    let frame = 0;
    let last = -1;
    let steady = 0;
    const started = performance.now();
    const settle = () => {
      const next = measure();
      setInset(next);
      steady = next === last && !window.scrollY ? steady + 1 : 0;
      last = next;
      if (steady < 8 && performance.now() - started < 1500)
        frame = requestAnimationFrame(settle);
    };
    frame = requestAnimationFrame(settle);
    // Background tabs pause animation frames; a timer catches up.
    const late = setTimeout(update, 600);
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    window.addEventListener("scroll", update);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(late);
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
      window.removeEventListener("scroll", update);
    };
  }, [active]);
  return active ? inset : 0;
}
