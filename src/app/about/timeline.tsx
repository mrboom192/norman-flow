import { TourSpot } from "../../components/TourSpot";
import { View } from "react-native";
import { InfoPage, InfoSection, PointCard } from "../../components/InfoPage";
import { T } from "../../components/ui";
import {
  DATE_PLACEHOLDER,
  ideasDocPlaceholder,
  lessons,
  timeline,
} from "../../config/aboutPages";
import { fonts, useTheme } from "../../theme";

/** How the project went and what we learned. Wording: src/config/aboutPages.ts. */
export default function Timeline() {
  const c = useTheme();
  return (
    <InfoPage
      title="Timeline & lessons learned"
      intro="The steps we took, in order, and what each one taught us. Dates marked “Add date” are still to be filled in."
    >
      <TourSpot id="timeline-list">
        <InfoSection title="Timeline">
          <View>
            {timeline.map((step, i) => {
              const missing = step.date === DATE_PLACEHOLDER;
              const last = i === timeline.length - 1;
              return (
                <View
                  key={step.title}
                  style={{ flexDirection: "row", gap: 14 }}
                >
                  <View style={{ alignItems: "center", width: 16 }}>
                    <View
                      style={{
                        width: 14,
                        height: 14,
                        borderRadius: 7,
                        marginTop: 4,
                        backgroundColor: missing ? c.surface : c.primary,
                        borderWidth: 2,
                        borderColor: c.primaryOutline,
                      }}
                    />
                    {!last && (
                      <View
                        style={{ flex: 1, width: 2, backgroundColor: c.border }}
                      />
                    )}
                  </View>
                  <View
                    style={{ flex: 1, gap: 4, paddingBottom: last ? 0 : 20 }}
                  >
                    <T
                      size={12}
                      accessibilityLabel={
                        missing ? "Date still to be added" : step.date
                      }
                      style={{
                        alignSelf: "flex-start",
                        fontFamily: fonts.bold,
                        color: missing ? c.orange : c.primaryText,
                        ...(missing && {
                          paddingHorizontal: 8,
                          paddingVertical: 2,
                          borderRadius: 8,
                          borderWidth: 1,
                          borderStyle: "dashed",
                          borderColor: c.orange,
                        }),
                      }}
                    >
                      {step.date}
                    </T>
                    <T size={15} style={{ fontFamily: fonts.bold }}>
                      {step.title}
                    </T>
                    <T size={14} style={{ lineHeight: 20 }}>
                      {step.body}
                    </T>
                    {step.dateSource && (
                      <T muted size={11}>
                        Date from: {step.dateSource}
                      </T>
                    )}
                  </View>
                </View>
              );
            })}
          </View>
        </InfoSection>
      </TourSpot>
      <InfoSection title="Lessons learned">
        {lessons.map((l, i) => (
          <PointCard
            key={l.title}
            index={i + 1}
            title={l.title}
            body={l.body}
          />
        ))}
        <T
          size={13}
          style={{
            lineHeight: 19,
            padding: 14,
            borderRadius: 16,
            borderWidth: 1,
            borderStyle: "dashed",
            borderColor: c.orange,
            color: c.orange,
            fontFamily: fonts.bold,
          }}
        >
          {ideasDocPlaceholder}
        </T>
      </InfoSection>
    </InfoPage>
  );
}
