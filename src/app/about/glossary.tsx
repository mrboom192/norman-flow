import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Collapsible, SectionChevron } from "../../components/Collapsible";
import { InfoPage } from "../../components/InfoPage";
import { Input, T } from "../../components/ui";
import {
  glossaryCategories,
  type GlossaryCategory,
  type GlossaryEntry,
  searchGlossary,
} from "../../config/glossary";
import { fonts, useTheme } from "../../theme";

/**
 * Plain-English definitions, searchable by term or definition and filtered
 * by category. Each term is a card that opens to show its definition; while
 * searching, matching cards open so the matching words show.
 */
export default function Glossary() {
  const c = useTheme();
  // Menu search passes what was typed there (?q=), so the match shows here.
  const { q } = useLocalSearchParams<{ q?: string }>();
  const [query, setQuery] = useState(typeof q === "string" ? q : "");
  const [category, setCategory] = useState<GlossaryCategory>();
  const results = searchGlossary(query, category);
  const searching = query.trim().length > 0;
  const groups = glossaryCategories
    .map((name) => ({
      name,
      entries: results.filter((e) => e.category === name),
    }))
    .filter((g) => g.entries.length);

  return (
    <InfoPage
      title="Glossary"
      intro="The words used in Norman Flow, in plain English. Tap a term to see what it means."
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
                  minHeight: 40,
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
            {results.length} term{results.length === 1 ? "" : "s"}
          </T>
        )}
      </View>

      {results.length === 0 ? (
        <T muted size={14} accessibilityLiveRegion="polite">
          No matches. Try a shorter word, like “capacity”, “crash” or “ward”.
        </T>
      ) : (
        groups.map((group) => (
          <View key={group.name} style={{ gap: 8 }}>
            {!category && (
              <T heading size={18}>
                {group.name}
              </T>
            )}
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
