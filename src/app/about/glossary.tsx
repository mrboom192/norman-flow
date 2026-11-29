import { useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Collapsible, SectionChevron } from "../../components/Collapsible";
import { InfoPage } from "../../components/InfoPage";
import { Input, T } from "../../components/ui";
import {
  glossaryByLetter,
  glossaryCategories,
  type GlossaryCategory,
  type GlossaryEntry,
  searchGlossary,
} from "../../config/glossary";
import { fonts, useTheme } from "../../theme";

/**
 * Plain-English definitions in A–Z order under letter headings, with an A–Z
 * jump bar that pins to the top while scrolling. Searchable by term or
 * definition and filtered by category (still A–Z). Each term is a card that
 * opens to show its definition; while searching, matching cards open.
 */
export default function Glossary() {
  const c = useTheme();
  // Menu search passes what was typed there (?q=), so the match shows here.
  const { q } = useLocalSearchParams<{ q?: string }>();
  const [query, setQuery] = useState(typeof q === "string" ? q : "");
  const [category, setCategory] = useState<GlossaryCategory>();
  const results = searchGlossary(query, category);
  const searching = query.trim().length > 0;
  const groups = glossaryByLetter(results);
  const letters = groups.map((g) => g.letter);

  // A–Z jump bar: inline under the filters, and pinned over the top of the
  // page once it has scrolled past.
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const letterViews = useRef(
    new Map<string, React.ComponentRef<typeof View> | null>(),
  );
  const barView = useRef<React.ComponentRef<typeof View> | null>(null);
  const [barY, setBarY] = useState<number | null>(null);
  const [pinned, setPinned] = useState(false);
  const measureBar = () => {
    const content = scroll.current?.getInnerViewRef?.();
    if (barView.current && content)
      barView.current.measureLayout(content, (_x, y) => setBarY(y));
  };
  const jump = (letter: string) => {
    const view = letterViews.current.get(letter);
    const content = scroll.current?.getInnerViewRef?.();
    if (!view || !content) return;
    view.measureLayout(content, (_x, y) =>
      scroll.current?.scrollTo({ y: Math.max(0, y - barHeight - 8) }),
    );
  };

  return (
    <InfoPage
      title="Glossary"
      intro="The words used in Norman Flow, in plain English, A to Z. Tap a term to see what it means."
      scrollRef={scroll}
      onScroll={(y) => setPinned(barY !== null && y > barY)}
      overlay={
        pinned && letters.length > 1 ? (
          <View
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              backgroundColor: c.background,
              borderBottomWidth: 1,
              borderColor: c.border,
              paddingHorizontal: 12,
            }}
          >
            <JumpBar letters={letters} onJump={jump} />
          </View>
        ) : null
      }
    >
      <View style={{ gap: 10 }}>
        <Input
          search
          placeholder="Search terms…"
          accessibilityLabel="Search terms"
          value={query}
          onChangeText={setQuery}
          autoCorrect={false}
          returnKeyType="search"
        />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 6 }}
          accessibilityLabel="Glossary categories"
        >
          {([undefined, ...glossaryCategories] as const).map((name) => {
            const active = category === name;
            return (
              <Pressable
                key={name ?? "all"}
                accessibilityRole="button"
                accessibilityLabel={name ?? "All terms"}
                accessibilityState={{ selected: active }}
                onPress={() => setCategory(name)}
                style={({ pressed }) => ({
                  minHeight: 44,
                  paddingHorizontal: 14,
                  borderRadius: 999,
                  justifyContent: "center",
                  borderWidth: 1,
                  borderColor: active ? c.primary : c.border,
                  backgroundColor: active ? c.primary : c.surface,
                  opacity: pressed ? 0.75 : 1,
                })}
              >
                <T
                  size={13}
                  style={{
                    fontFamily: fonts.bold,
                    color: active ? c.onPrimary : c.ink,
                  }}
                >
                  {name ?? "All"}
                </T>
              </Pressable>
            );
          })}
        </ScrollView>
        {results.length > 0 && (
          <T muted size={12}>
            {results.length} term{results.length === 1 ? "" : "s"}, A to Z
          </T>
        )}
      </View>

      {letters.length > 1 && (
        <View ref={barView} onLayout={measureBar} collapsable={false}>
          <JumpBar letters={letters} onJump={jump} />
        </View>
      )}

      {results.length === 0 ? (
        <T muted size={14} accessibilityLiveRegion="polite">
          No matches. Try a shorter word, like “capacity”, “crash” or “ward”.
        </T>
      ) : (
        groups.map((group) => (
          <View
            key={group.letter}
            ref={(view) => {
              letterViews.current.set(group.letter, view);
            }}
            collapsable={false}
            style={{ gap: 8 }}
          >
            <T
              heading
              size={20}
              accessibilityRole="header"
              accessibilityLabel={
                group.letter === "#" ? "Numbers" : `Letter ${group.letter}`
              }
              style={{ color: c.primaryText }}
            >
              {group.letter}
            </T>
            {group.entries.map((entry) => (
              <TermCard
                key={entry.term}
                entry={entry}
                // While searching, matches open so the match is visible.
                forceOpen={searching}
              />
            ))}
          </View>
        ))
      )}
    </InfoPage>
  );
}

const barHeight = 52;

/** Tap a letter to jump to its terms. Only letters that have terms. */
function JumpBar({
  letters,
  onJump,
}: {
  letters: string[];
  onJump: (letter: string) => void;
}) {
  const c = useTheme();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityLabel="Jump to a letter"
      contentContainerStyle={{ gap: 2, alignItems: "center" }}
      style={{ height: barHeight }}
    >
      {letters.map((letter) => (
        <Pressable
          key={letter}
          accessibilityRole="button"
          accessibilityLabel={
            letter === "#" ? "Jump to numbers" : `Jump to ${letter}`
          }
          onPress={() => onJump(letter)}
          style={({ pressed }) => ({
            minWidth: 44,
            height: 44,
            borderRadius: 22,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: pressed ? c.primaryTint : "transparent",
          })}
        >
          <T size={15} style={{ fontFamily: fonts.bold, color: c.primaryText }}>
            {letter}
          </T>
        </Pressable>
      ))}
    </ScrollView>
  );
}

function TermCard({
  entry,
  forceOpen,
}: {
  entry: GlossaryEntry;
  forceOpen: boolean;
}) {
  const c = useTheme();
  const [opened, setOpened] = useState(false);
  const open = forceOpen || opened;
  return (
    <View
      style={{
        borderRadius: 16,
        borderWidth: 1,
        borderColor: c.border,
        backgroundColor: c.surface,
        paddingHorizontal: 14,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={entry.term}
        accessibilityHint={
          open ? "Hides the definition" : "Shows the definition"
        }
        accessibilityState={{ expanded: open }}
        onPress={() => setOpened(!open)}
        style={({ pressed }) => ({
          minHeight: 48,
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <T size={15} style={{ flex: 1, fontFamily: fonts.bold }}>
          {entry.term}
        </T>
        <SectionChevron open={open} />
      </Pressable>
      <Collapsible open={open}>
        <T size={14} style={{ lineHeight: 21, paddingBottom: 14 }}>
          {entry.definition}
        </T>
      </Collapsible>
    </View>
  );
}
