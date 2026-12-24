import {
  ScrollView,
  Pressable,
  Text,
  StyleSheet,
  View,
} from "react-native";

export type FilterOption<T extends string> = {
  value: T;
  label: string;
};

type Props<T extends string> = {
  options: FilterOption<T>[];
  value: T;
  onChange: (value: T) => void;
};

const PALETTE = {
  lavender: "#c3a2ff",
  lavenderSoft: "#d8c8ff",
  textMuted: "#B8A9D6",
  glassBorder: "rgba(255, 255, 255, 0.16)",
  glassBorderTop: "rgba(255, 255, 255, 0.46)",
  glassSurface: "rgba(255, 255, 255, 0.06)",
};

export default function FilterChips<T extends string>({
  options,
  value,
  onChange,
}: Props<T>) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.container}
    >
      {options.map((option) => {
        const active = value === option.value;

        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            style={[styles.chip, active && styles.activeChip]}
          >
            {active ? (
              <View style={styles.activeSpecular} pointerEvents="none" />
            ) : null}
            <Text style={[styles.text, active && styles.activeText]}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 8,
    paddingBottom: 17,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: PALETTE.glassSurface,
    borderWidth: 1,
    borderColor: PALETTE.glassBorder,
    overflow: "hidden",
  },
  activeChip: {
    backgroundColor: "rgba(168, 85, 247, 0.30)",
    borderColor: "rgba(216, 180, 254, 0.55)",
    borderTopColor: "rgba(255, 255, 255, 0.72)",
  },
  activeSpecular: {
    position: "absolute",
    top: 0,
    left: 10,
    right: 10,
    height: 1,
    backgroundColor: "rgba(255,255,255,0.6)",
  },
  text: {
    color: PALETTE.textMuted,
    fontSize: 10.5,
    fontWeight: "700",
  },
  activeText: {
    color: "#FFFFFF",
    fontWeight: "800",
  },
});
