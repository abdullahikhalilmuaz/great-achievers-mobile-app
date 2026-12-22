import { Ionicons } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import { Tabs } from "expo-router";
import {
  ComponentProps,
  ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from "react-native-gesture-handler";
import Animated, {
  runOnJS,
  SharedValue,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/* ---------- Change the look here ---------- */
const BACKGROUND = "#120824";
const ACTIVE = "#FFFFFF";
const INACTIVE = "#B4A6D0";
const PILL = "rgba(168,85,247,0.34)";
const BAR_HEIGHT = 66;
const GAP = 4;
const GROW_X = 26;
const GROW_Y = 20;
const ZOOM = 0.2;

const FOLLOW = { damping: 22, stiffness: 260, mass: 0.6 };
const SETTLE = { damping: 15, stiffness: 180, mass: 0.7 };

// These routes remain available to the app but are omitted from the bar.
const HIDDEN_TAB_ROUTES = new Set([
  "result",
  "results",
  "receipt",
  "receipts",
  "timetable",
  "announcement",
  "announcements",
]);

const isHiddenTabRoute = (routeName: string) => {
  const leafName =
    routeName.split("/").pop()?.toLowerCase() ?? routeName.toLowerCase();

  return HIDDEN_TAB_ROUTES.has(leafName);
};

const TABS = [
  { name: "index", title: "Home", icon: "home" },
  { name: "children", title: "Children", icon: "people" },
  { name: "fees", title: "Fees", icon: "wallet" },
  { name: "attendance", title: "Attendance", icon: "calendar" },
  { name: "profile", title: "Profile", icon: "person" },
] as const;

type TabBarProps = Parameters<
  NonNullable<ComponentProps<typeof Tabs>["tabBar"]>
>[0];

type Events = {
  emit: (event: {
    type: "tabPress";
    target: string;
    canPreventDefault: true;
  }) => { defaultPrevented: boolean };
};

type PressApi = {
  navigation?: Events & {
    navigate: (name: string, params?: object) => void;
  };
  emitter?: Events;
  navigateToTab?: (key: string) => void;
};

type Item = {
  key: string;
  label: string;
  icon: (focused: boolean, color: string) => ReactNode;
};

type Drop = {
  left: number;
  top: number;
  width: number;
  height: number;
  zoom: number;
};

const FILL = {
  position: "absolute",
  left: 0,
  right: 0,
  top: 0,
  bottom: 0,
} as const;

/** One full row of icons and labels in a single colour. */
function Row({
  items,
  width,
  color,
  focused,
}: {
  items: Item[];
  width: number;
  color: string;
  focused: boolean;
}) {
  return (
    <View style={[styles.row, { width }]}>
      {items.map((item) => (
        <View key={item.key} style={styles.item}>
          {item.icon(focused, color)}
          <Text
            numberOfLines={1}
            allowFontScaling={false}
            style={[styles.label, { color }]}
          >
            {item.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** The magnified row seen through the glass drop. */
function Magnified({
  side,
  drop,
  x,
  lift,
  speed,
  width,
  children,
}: {
  side: -1 | 0 | 1;
  drop: SharedValue<Drop>;
  x: SharedValue<number>;
  lift: SharedValue<number>;
  speed: SharedValue<number>;
  width: number;
  children: ReactNode;
}) {
  const style = useAnimatedStyle(() => {
    const d = drop.value;
    const shift = side * (lift.value * 1.5 + speed.value * 3);

    return {
      opacity: side === 0 ? 1 : lift.value * 0.55 + speed.value * 0.4,
      transform: [
        {
          translateX:
            d.width / 2 - width / 2 - d.zoom * (x.value - width / 2) + shift,
        },
        { translateY: (d.height - BAR_HEIGHT) / 2 },
        { scale: d.zoom },
      ],
    };
  });

  return (
    <Animated.View style={[styles.layer, style]}>{children}</Animated.View>
  );
}

function LiquidTabBar(props: TabBarProps) {
  const { state, descriptors } = props;
  const insets = useSafeAreaInsets();
  const [width, setWidth] = useState(0);

  // Expo Router registers every file in this Tabs directory.
  // Filter utility pages here without deleting or disabling their routes.
  const visibleRoutes = useMemo(
    () => state.routes.filter((route) => !isHiddenTabRoute(route.name)),
    [state.routes],
  );

  const focusedRouteKey = state.routes[state.index]?.key;

  const focusedVisibleIndex = visibleRoutes.findIndex(
    (route) => route.key === focusedRouteKey,
  );

  // When a hidden utility page is open, keep the resting indicator at Home.
  const selectedIndex = focusedVisibleIndex >= 0 ? focusedVisibleIndex : 0;

  const slot = visibleRoutes.length > 0 ? width / visibleRoutes.length : 0;

  const x = useSharedValue(0);
  const lift = useSharedValue(0);
  const speed = useSharedValue(0);
  const placed = useRef(false);

  // Keep the glass drop aligned with the selected visible tab.
  useEffect(() => {
    if (!slot) return;

    const target = slot * (selectedIndex + 0.5);

    x.value = placed.current ? withSpring(target, SETTLE) : target;
    placed.current = true;
  }, [selectedIndex, slot, x]);

  useAnimatedReaction(
    () => x.value,
    (now, before) => {
      if (before === null) return;

      const next = Math.min(Math.abs(now - before) / 14, 1) * lift.value;

      speed.value = withSequence(
        withTiming(next, { duration: 40 }),
        withTiming(0, { duration: 220 }),
      );
    },
  );

  const drop = useDerivedValue<Drop>(() => {
    const w = slot - GAP * 2 + lift.value * GROW_X + speed.value * 18;
    const h = BAR_HEIGHT - GAP * 2 + lift.value * GROW_Y - speed.value * 10;

    return {
      left: x.value - w / 2,
      top: (BAR_HEIGHT - h) / 2,
      width: w,
      height: h,
      zoom: 1 + lift.value * ZOOM,
    };
  }, [slot]);

  const select = (index: number) => {
    const route = visibleRoutes[index];
    if (!route) return;

    const { navigation, emitter, navigateToTab } = props as unknown as PressApi;

    const eventSource = emitter ?? navigation;
    if (!eventSource) return;

    const event = eventSource.emit({
      type: "tabPress",
      target: route.key,
      canPreventDefault: true,
    });

    if (event.defaultPrevented) {
      x.value = withSpring(slot * (selectedIndex + 0.5), SETTLE);
    } else if (index !== selectedIndex) {
      if (navigateToTab) {
        navigateToTab(route.key);
      } else {
        navigation?.navigate(route.name, route.params);
      }
    }
  };

  // Tap, or press and slide across the visible navigation items.
  const gesture = Gesture.Pan()
    .minDistance(0)
    .onBegin((event) => {
      if (!slot) return;

      const to = Math.min(Math.max(event.x, slot / 2), width - slot / 2);

      lift.value = withSpring(1, FOLLOW);
      x.value = withSpring(to, FOLLOW);
    })
    .onUpdate((event) => {
      if (!slot) return;

      x.value = withSpring(
        Math.min(Math.max(event.x, slot / 2), width - slot / 2),
        FOLLOW,
      );
    })
    .onFinalize((event) => {
      if (!slot || visibleRoutes.length === 0) return;

      const index = Math.min(
        Math.max(Math.floor(event.x / slot), 0),
        visibleRoutes.length - 1,
      );

      x.value = withSpring(slot * (index + 0.5), SETTLE);

      lift.value = withSequence(
        withTiming(1, { duration: 170 }),
        withSpring(0, SETTLE),
      );

      runOnJS(select)(index);
    });

  const items: Item[] = visibleRoutes.map((route) => {
    const { options } = descriptors[route.key];

    return {
      key: route.key,
      label: typeof options.title === "string" ? options.title : route.name,
      icon: (focused, color) =>
        options.tabBarIcon?.({ focused, color, size: 23 }),
    };
  });

  const barStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + lift.value * 0.025 }],
  }));

  const leftClip = useAnimatedStyle(() => ({
    transform: [{ translateX: drop.value.left - width }],
  }));

  const leftRow = useAnimatedStyle(() => ({
    transform: [{ translateX: width - drop.value.left }],
  }));

  const rightClip = useAnimatedStyle(() => ({
    transform: [{ translateX: drop.value.left + drop.value.width }],
  }));

  const rightRow = useAnimatedStyle(() => ({
    transform: [{ translateX: -(drop.value.left + drop.value.width) }],
  }));

  const dropStyle = useAnimatedStyle(() => ({
    width: drop.value.width,
    height: drop.value.height,
    borderRadius: drop.value.height / 2,
    transform: [
      { translateX: drop.value.left },
      { translateY: drop.value.top },
    ],
  }));

  const restingStyle = useAnimatedStyle(() => ({
    opacity: 1 - lift.value,
  }));

  const liftedStyle = useAnimatedStyle(() => ({
    opacity: lift.value,
  }));

  const roundStyle = useAnimatedStyle(() => ({
    borderRadius: drop.value.height / 2,
  }));

  const inactiveRow = (
    <Row items={items} width={width} color={INACTIVE} focused={false} />
  );

  const magnified = { drop, x, lift, speed, width };

  return (
    <View
      pointerEvents="box-none"
      style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, 10) }]}
    >
      <Animated.View
        style={[styles.bar, barStyle]}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      >
        <View style={styles.glass}>
          <BlurView
            intensity={40}
            tint="dark"
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.glassTint} />
          <View style={styles.glassRim} />
        </View>

        {width > 0 && items.length > 0 && (
          <>
            <Animated.View style={[styles.clip, { width }, leftClip]}>
              <Animated.View style={leftRow}>{inactiveRow}</Animated.View>
            </Animated.View>

            <Animated.View style={[styles.clip, { width }, rightClip]}>
              <Animated.View style={rightRow}>{inactiveRow}</Animated.View>
            </Animated.View>

            <Animated.View
              pointerEvents="none"
              style={[styles.drop, dropStyle]}
            >
              <Animated.View
                style={[styles.fill, styles.restingFill, restingStyle]}
              />

              <Animated.View
                style={[styles.fill, styles.liftedFill, liftedStyle]}
              />

              <Magnified side={-1} {...magnified}>
                <Row items={items} width={width} color="#FF2E88" focused />
              </Magnified>

              <Magnified side={1} {...magnified}>
                <Row items={items} width={width} color="#2EE6FF" focused />
              </Magnified>

              <Magnified side={0} {...magnified}>
                <Row items={items} width={width} color={ACTIVE} focused />
              </Magnified>

              <Animated.View style={[styles.fill, styles.rim, roundStyle]} />

              <Animated.View
                style={[styles.fill, styles.innerRim, roundStyle, liftedStyle]}
              />
            </Animated.View>

            {/* Touch layer on top */}
            <GestureDetector gesture={gesture}>
              <View style={[StyleSheet.absoluteFill, styles.row]}>
                {items.map((item, index) => (
                  <View
                    key={item.key}
                    accessible
                    accessibilityRole="tab"
                    accessibilityLabel={item.label}
                    accessibilityState={{ selected: index === selectedIndex }}
                    accessibilityActions={[{ name: "activate" }]}
                    onAccessibilityAction={() => select(index)}
                    style={styles.item}
                  />
                ))}
              </View>
            </GestureDetector>
          </>
        )}
      </Animated.View>
    </View>
  );
}

export default function TabLayout() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <Tabs
        tabBar={(props) => <LiquidTabBar {...props} />}
        screenOptions={{
          headerShown: false,
          sceneStyle: { backgroundColor: BACKGROUND },
        }}
      >
        {TABS.map((tab) => (
          <Tabs.Screen
            key={tab.name}
            name={tab.name}
            options={{
              title: tab.title,
              tabBarIcon: ({ color, size, focused }) => (
                <Ionicons
                  name={focused ? tab.icon : `${tab.icon}-outline`}
                  size={size}
                  color={color as string}
                />
              ),
            }}
          />
        ))}
      </Tabs>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: BACKGROUND },

  wrap: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 14,
    paddingTop: 12,
  },

  bar: { height: BAR_HEIGHT },

  glass: {
    ...FILL,
    borderRadius: BAR_HEIGHT / 2,
    overflow: "hidden",
  },

  glassTint: {
    ...FILL,
    backgroundColor:
      Platform.OS === "android"
        ? "rgba(34,20,62,0.72)"
        : "rgba(62,42,104,0.34)",
  },

  glassRim: {
    ...FILL,
    borderRadius: BAR_HEIGHT / 2,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.14)",
    borderTopColor: "rgba(255,255,255,0.40)",
  },

  row: { flexDirection: "row", height: BAR_HEIGHT },

  item: { flex: 1, alignItems: "center", justifyContent: "center" },

  label: { marginTop: 3, fontSize: 10, fontWeight: "700" },

  clip: {
    position: "absolute",
    left: 0,
    top: 0,
    height: BAR_HEIGHT,
    overflow: "hidden",
  },

  drop: { position: "absolute", left: 0, top: 0, overflow: "hidden" },

  layer: { position: "absolute", left: 0, top: 0 },

  fill: { ...FILL },

  restingFill: { backgroundColor: PILL },

  liftedFill: { backgroundColor: "rgba(255,255,255,0.07)" },

  rim: {
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.22)",
    borderTopColor: "rgba(255,255,255,0.65)",
    borderBottomColor: "rgba(255,255,255,0.40)",
  },

  innerRim: {
    margin: 2,
    borderWidth: 2,
    borderColor: "rgba(216,180,254,0.20)",
  },
});
