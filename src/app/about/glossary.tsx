import { TourSpot } from "../../components/TourSpot";
import { useLocalSearchParams } from "expo-router";
import { useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { BleedScroll } from "../../components/ChipRow";
import {
  highlightStyle,
  useScrollHighlight,
} from "../../components/useScrollHighlight";
import { Collapsible, SectionChevron } from "../../components/Collapsible";
import { InfoPage } from "../../components/InfoPage";
import { FullSection, Input, T } from "../../components/ui";
import {
  glossaryByLetter,
  fillGlossary,
  glossaryTitle,
  glossaryCategories,
  type GlossaryCategory,
  type GlossaryEntry,
  searchGlossary,
} from "../../config/glossary";
import { fillWatchLine } from "../../config/watchLine";
import { useFlow, useWatchLine } from "../../store/useFlow";
import { glossaryNumbers } from "../../analysis/glossaryNumbers";
import { crashDatesOf, rankingCountYears } from "../../services/dataset";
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
  // A chatbot link (?term=V/C ratio) opens that term, scrolls to it and
  // highlights it.
  const { q, term } = useLocalSearchParams<{ q?: string; term?: string }>();
  const [query, setQuery] = useState(typeof q === "string" ? q : "");
  const [category, setCategory] = useState<GlossaryCategory>();
  const results = searchGlossary(query, category);
  const searching = query.trim().length > 0;
  const groups = glossaryByLetter(results);
  const letters = groups.map((g) => g.letter);

  // A–Z jump bar, inline under the filters (it scrolls with the page).
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const linked = typeof term === "string" ? term : undefined;
  const { register, lit } = useScrollHighlight(scroll, linked);
  const letterViews = useRef(
    new Map<string, React.ComponentRef<typeof View> | null>(),
  );
  const jump = (letter: string) => {
    const view = letterViews.current.get(letter);
    const content = scroll.current?.getInnerViewRef?.();
    if (!view || !content) return;
    view.measureLayout(content, (_x, y) =>
      scroll.current?.scrollTo({ y: Math.max(0, y - 12) }),
    );
  };

  return (
    <InfoPage
      title="Glossary"
      intro="The words used in Norman Flow, in plain English, A to Z. Tap a term to see what it means."
      scrollRef={scroll}
    >
      <View style={{ gap: 10 }}>
        <TourSpot id="glossary-search">
          <Input
            search
            placeholder="Search terms…"
            accessibilityLabel="Search terms"
            value={query}
            onChangeText={setQuery}
            autoCorrect={false}
            returnKeyType="search"
          />
        </TourSpot>
        <BleedScroll label="Glossary categories">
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
                  borderColor: active ? c.primaryOutline : c.border,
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
        </BleedScroll>
        {results.length > 0 && (
          <T muted size={12}>
            {results.length} term{results.length === 1 ? "" : "s"}, A to Z
          </T>
        )}
      </View>

      {letters.length > 1 && (
        <View>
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
            style={{ gap: 0 }}
          >
            <T
              heading
              size={20}
              accessibilityRole="header"
              accessibilityLabel={
                group.letter === "#" ? "Numbers" : `Letter ${group.letter}`
              }
              style={{ color: c.primaryText, marginBottom: 8 }}
            >
              {group.letter}
            </T>
            {group.entries.map((entry) => (
              <View
                key={entry.term}
                ref={register(entry.term)}
                collapsable={false}
              >
                <TermCard
                  entry={entry}
                  // While searching, matches open so the match is visible;
                  // a linked term opens too.
                  forceOpen={searching || entry.term === linked}
                  highlighted={lit === entry.term}
                />
              </View>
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
    <BleedScroll
      label="Jump to a letter"
      gap={2}
      contentStyle={{ alignItems: "center" }}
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
    </BleedScroll>
  );
}

function TermCard({
  entry,
  forceOpen,
  highlighted = false,
}: {
  entry: GlossaryEntry;
  forceOpen: boolean;
  highlighted?: boolean;
}) {
  const c = useTheme();
  const watchLine = useWatchLine();
  // Numbers in definitions follow the loaded data.
  const loaded = useFlow((s) => s.results);
  const files = useFlow((s) => s.files);
  const numbers = useMemo(
    () =>
      glossaryNumbers(loaded, {
        countYears: rankingCountYears(files),
        crashDates: crashDatesOf(files),
      }),
    [loaded, files],
  );
  const [opened, setOpened] = useState(false);
  const open = forceOpen || opened;
  return (
    // A full-width row with a straight divider below (not a separate box).
    <FullSection
      testID={`term-${entry.term}`}
      style={{
        paddingVertical: 0,
        gap: 0,
        borderTopWidth: 0,
        ...(highlighted && highlightStyle(c)),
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
          {glossaryTitle(entry.term)}
        </T>
        <SectionChevron open={open} />
      </Pressable>
      <Collapsible open={open}>
        <T size={14} style={{ lineHeight: 21, paddingBottom: 14 }}>
          {fillGlossary(fillWatchLine(entry.definition, watchLine), numbers)}
        </T>
      </Collapsible>
    </FullSection>
  );
}
