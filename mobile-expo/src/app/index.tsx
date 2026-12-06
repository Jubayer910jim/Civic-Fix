import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import * as Notifications from "expo-notifications";
import Constants from "expo-constants";
import * as Device from "expo-device";
import * as SecureStore from "expo-secure-store";
import { Image } from "expo-image";
import { StatusBar } from "expo-status-bar";
import { createContext, Fragment, useContext, useEffect, useMemo, useRef, useState, type ComponentProps } from "react";
import {
  Animated,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable as NativePressable,
  ScrollView,
  StyleSheet,
  Text as NativeText,
  TextInput as NativeTextInput,
  View as NativeView
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import { absoluteUrl, api, clearToken, readToken, saveToken } from "@/lib/api";
import { Language, t } from "@/lib/language";

// React Native 0.88's ref types currently conflict with react-native-webview's
// forwarded ref declarations; runtime behavior remains the library component.
const WebViewCompat: any = WebView;

type Page = "home" | "report" | "reports" | "nearby" | "profile" | "leaderboard" | "notifications";
type User = { user_id: number; full_name: string; email?: string | null; phone?: string | null; role: string };
type Report = {
  report_id: number; tracking_code?: string; title: string; description?: string; category_name?: string;
  category?: string; location_address?: string; location?: string; image_path?: string; status: string;
  created_at?: string; distance_km?: number; comment_count?: number; latitude?: number | string; longitude?: number | string; images?: { image_path?: string; image_url?: string }[];
};
type Profile = { user_id: number; full_name: string; email?: string | null; phone?: string | null; city?: string | null; profile_image?: string | null; auth_provider?: string };
type Stats = { total_reports: number; progress_reports: number; resolved_reports: number };
type Comment = { comment_id: number; comment_text: string; created_at: string; author: string };
type Leader = { rank: number; name: string; points: number; legitimateReports: number; isCurrentUser: boolean };
type CitizenNotification = { notification_id: number; report_id: number | null; event_type: string; title: string; body: string; is_read: number; created_at: string };

const C = { ink: "#17352f", muted: "#71827d", green: "#087c78", greenDark: "#066460", pale: "#e5f4ef", bg: "#f5f8f6", white: "#ffffff", line: "#e4ebe7", yellow: "#f4b44c", red: "#c34c45", blue: "#477d9a" };
const ThemeContext = createContext(false);
const darkColors = {
  surface: "#1c2a30", raised: "#24343a", background: "#101b20", text: "#edf5f1", muted: "#a7b8b1", line: "#33464c", accentSurface: "#193c36", warmSurface: "#3a3324"
};
const darkBackgroundMap: Record<string, string> = {
  [C.white]: darkColors.surface, "#fff": darkColors.surface, "#fbfcfb": "#17252b", "#fbfefd": "#172822",
  [C.bg]: darkColors.background, "#f4f8f5": darkColors.background, "#f0f5f2": darkColors.raised, "#f2f6f4": darkColors.raised,
  "#f3f7f5": darkColors.raised, [C.pale]: darkColors.accentSurface, "#e5f4ef": darkColors.accentSurface,
  "#edf6f2": "#203632", "#f7fbf9": darkColors.raised, "#fff7e9": darkColors.warmSurface,
  "#f6f9f7": darkColors.raised, "#f0faf5": "#1b3931", "#f1f5f3": darkColors.raised
};
const darkTextMap: Record<string, string> = {
  [C.ink]: darkColors.text, [C.muted]: darkColors.muted, [C.greenDark]: "#6bd2b1",
  "#536b62": "#c2cfca", "#53665f": "#c2cfca", "#62746e": "#bbc9c4", "#71827d": darkColors.muted,
  "#77a596": "#91c7b4", "#92a29c": "#91a49e"
};

function themedStyle(style: unknown, dark: boolean, kind: "view" | "text" | "input"): any {
  if (!dark || !style) return style;
  const flat = StyleSheet.flatten(style as never) as Record<string, unknown> | undefined;
  if (!flat) return style;
  const overrides: Record<string, unknown> = {};
  if (kind === "text" || kind === "input") {
    if (typeof flat.color === "string" && darkTextMap[flat.color]) overrides.color = darkTextMap[flat.color];
  }
  if (kind === "view" || kind === "input") {
    if (typeof flat.backgroundColor === "string" && darkBackgroundMap[flat.backgroundColor]) overrides.backgroundColor = darkBackgroundMap[flat.backgroundColor];
    for (const key of ["borderColor", "borderTopColor", "borderBottomColor", "borderLeftColor", "borderRightColor"]) {
      const color = flat[key];
      if (typeof color === "string" && (color === C.line || color === "#edf1ef" || color === "#e4ebe7")) overrides[key] = darkColors.line;
    }
  }
  return Object.keys(overrides).length ? [style, overrides] : style;
}

function View(props: ComponentProps<typeof NativeView>) {
  const dark = useContext(ThemeContext);
  return <NativeView {...props} style={themedStyle(props.style, dark, "view")} />;
}
function Text(props: ComponentProps<typeof NativeText>) {
  const dark = useContext(ThemeContext);
  return <NativeText {...props} style={themedStyle(props.style, dark, "text")} />;
}
function TextInput(props: ComponentProps<typeof NativeTextInput>) {
  const dark = useContext(ThemeContext);
  return <NativeTextInput {...props} placeholderTextColor={dark ? "#8da39a" : props.placeholderTextColor} style={themedStyle(props.style, dark, "input")} />;
}
function Pressable(props: ComponentProps<typeof NativePressable>) {
  const dark = useContext(ThemeContext);
  const renderStyle = props.style;
  const style = typeof renderStyle === "function"
    ? (state: any) => themedStyle(renderStyle(state), dark, "view")
    : themedStyle(renderStyle, dark, "view");
  return <NativePressable {...props} style={style as ComponentProps<typeof NativePressable>["style"]} />;
}
const CATEGORIES = ["Road Damage", "Water Supply", "Electricity", "Drainage", "Garbage", "Street Light", "Sewage", "Public Property", "Other"];
const RADII = [5, 10, 25, 50];

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true
  })
});

function ActionButton({ title, onPress, secondary = false, disabled = false, small = false, busy = false }: { title: string; onPress: () => void; secondary?: boolean; disabled?: boolean; small?: boolean; busy?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled || busy} style={({ pressed }) => [styles.button, secondary && styles.buttonSecondary, small && styles.buttonSmall, (pressed || disabled || busy) && styles.buttonPressed]}>
      {busy ? <ActivityIndicator color={secondary ? C.green : C.white} size="small" /> : <Text style={[styles.buttonText, secondary && styles.buttonSecondaryText, small && styles.buttonSmallText]}>{title}</Text>}
    </Pressable>
  );
}

function Field({ label, value, onChangeText, placeholder, secureTextEntry, keyboardType, multiline, autoCapitalize = "sentences", maxLength }: {
  label: string; value: string; onChangeText: (value: string) => void; placeholder?: string; secureTextEntry?: boolean;
  keyboardType?: "default" | "email-address" | "phone-pad" | "numeric"; multiline?: boolean; autoCapitalize?: "none" | "sentences" | "words"; maxLength?: number;
}) {
  return (
    <View style={styles.fieldWrap}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder || label}
        placeholderTextColor="#98a8a2"
        secureTextEntry={secureTextEntry}
        keyboardType={keyboardType || "default"}
        multiline={multiline}
        textAlignVertical={multiline ? "top" : "center"}
        autoCapitalize={autoCapitalize}
        maxLength={maxLength}
        style={[styles.input, multiline && styles.inputMultiline]}
      />
    </View>
  );
}

function Chip({ title, selected, onPress }: { title: string; selected: boolean; onPress: () => void }) {
  return <Pressable onPress={onPress} style={[styles.chip, selected && styles.chipSelected]}><Text style={[styles.chipText, selected && styles.chipTextSelected]}>{title}</Text></Pressable>;
}

function statusColor(status: string) {
  const normalized = status.toLowerCase();
  if (normalized.includes("resolved")) return "#27805d";
  if (normalized.includes("progress")) return C.blue;
  if (normalized.includes("reject")) return C.red;
  return "#a16a16";
}

const ACTIVE_REPORT_STATUSES = new Set(["submitted", "pending", "under_review", "forwarded", "in_progress", "reopened", "on_hold"]);
const RESOLVED_REPORT_STATUSES = new Set(["resolved", "closed"]);

function reportMatchesFilter(status: string, filter: string) {
  const normalized = status.toLowerCase();
  if (filter === "all") return true;
  if (filter === "submitted") return normalized === "submitted" || normalized === "pending";
  if (filter === "in_progress") return ACTIVE_REPORT_STATUSES.has(normalized);
  if (filter === "resolved") return RESOLVED_REPORT_STATUSES.has(normalized);
  return normalized === filter;
}

function reportTimelineStage(status: string) {
  const normalized = status.toLowerCase();
  if (normalized === "rejected") return { stage: 3, rejected: true };
  if (RESOLVED_REPORT_STATUSES.has(normalized)) return { stage: 3, rejected: false };
  if (["in_progress", "reopened", "on_hold"].includes(normalized)) return { stage: 2, rejected: false };
  if (normalized === "forwarded") return { stage: 1, rejected: false };
  return { stage: 0, rejected: false };
}

function displayDate(value?: string) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

function makeMapHtml(reports: Report[], center: { latitude: number; longitude: number }) {
  const markers = reports.filter(r => Number.isFinite(Number(r.latitude)) && Number.isFinite(Number(r.longitude))).map(r => ({
    id: r.report_id, lat: Number(r.latitude), lng: Number(r.longitude),
    title: String(r.title || "Community report").slice(0, 70),
    location: String(r.location_address || r.location || "").slice(0, 180)
  }));
  const payload = JSON.stringify({ center, markers }).replace(/</g, "\\u003c");
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1"><link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"><style>*{box-sizing:border-box}html,body,#map{height:100%;margin:0;font-family:system-ui;background:#e9f2ef}.leaflet-control-attribution{font-size:9px}.leaflet-popup-content{line-height:1.45}.popup-title{font-weight:800;color:#17352f}.popup-location{color:#60756d;margin-top:3px;font-size:12px}</style></head><body><div id="map"></div><script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script><script>const payload=${payload},center=payload.center,reports=payload.markers,markerIndex=Object.create(null);const map=L.map('map',{zoomControl:false}).setView([center.latitude,center.longitude],13);L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'}).addTo(map);L.circleMarker([center.latitude,center.longitude],{radius:8,color:'#087c78',fillColor:'#087c78',fillOpacity:1}).addTo(map).bindPopup('Your location');reports.forEach(r=>{const marker=L.circleMarker([r.lat,r.lng],{radius:8,color:'#ef8b42',fillColor:'#ef8b42',fillOpacity:.95,weight:3}).addTo(map);const popup=document.createElement('div'),title=document.createElement('div');title.className='popup-title';title.textContent=r.title;popup.appendChild(title);if(r.location){const location=document.createElement('div');location.className='popup-location';location.textContent=r.location;popup.appendChild(location)}marker.bindPopup(popup);marker.on('click',()=>{if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage(JSON.stringify({reportId:r.id}))});markerIndex[String(r.id)]=marker});window.focusCivicReport=function(id){const marker=markerIndex[String(id)];if(!marker)return false;map.setView(marker.getLatLng(),Math.max(map.getZoom(),16),{animate:true});marker.openPopup();return true};</script></body></html>`;
}

export default function CitizenApp() {
  const insets = useSafeAreaInsets();
  const [language, setLanguage] = useState<Language>("en");
  const tx = (key: Parameters<typeof t>[1]) => t(language, key);
  const [booting, setBooting] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [showLanding, setShowLanding] = useState(true);
  const [darkMode, setDarkMode] = useState(false);
  const [pushReady, setPushReady] = useState(false);
  const [notifications, setNotifications] = useState<CitizenNotification[]>([]);
  const [activityToast, setActivityToast] = useState<CitizenNotification | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pushRegisteredUser = useRef<number | null>(null);
  const notificationSnapshot = useRef<Set<number>>(new Set());
  const pageMotion = useRef(new Animated.Value(1)).current;
  const landingMotion = useRef(new Animated.Value(0)).current;
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [stats, setStats] = useState<Stats>({ total_reports: 0, progress_reports: 0, resolved_reports: 0 });
  const [reports, setReports] = useState<Report[]>([]);
  const [nearby, setNearby] = useState<Report[]>([]);
  const [focusedNearbyReportId, setFocusedNearbyReportId] = useState<number | null>(null);
  const [leaders, setLeaders] = useState<Leader[]>([]);
  const [page, setPage] = useState<Page>("home");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  function showActivityToast(item: CitizenNotification) {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setActivityToast(item);
    toastTimer.current = setTimeout(() => setActivityToast(null), 6500);
  }

  function applyReportList(nextReports: Report[]) {
    setReports(nextReports);
    setStats({
      total_reports: nextReports.length,
      progress_reports: nextReports.filter(report => ACTIVE_REPORT_STATUSES.has(report.status.toLowerCase())).length,
      resolved_reports: nextReports.filter(report => RESOLVED_REPORT_STATUSES.has(report.status.toLowerCase())).length
    });
  }

  useEffect(() => () => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
  }, []);

  const [authMode, setAuthMode] = useState<"login" | "register" | "otp">("login");
  const [method, setMethod] = useState<"email" | "phone">("email");
  const [name, setName] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [registrationToken, setRegistrationToken] = useState("");
  const [otpDestination, setOtpDestination] = useState("");

  const [reportTitle, setReportTitle] = useState("");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [address, setAddress] = useState("");
  const [coordinates, setCoordinates] = useState<{ latitude: number; longitude: number } | null>(null);
  const [photos, setPhotos] = useState<ImagePicker.ImagePickerAsset[]>([]);
  const [radiusKm, setRadiusKm] = useState(10);
  const [nearbyCenter, setNearbyCenter] = useState<{ latitude: number; longitude: number } | null>(null);
  const [commentsFor, setCommentsFor] = useState<number | null>(null);
  const [comments, setComments] = useState<Record<number, Comment[]>>({});
  const [commentDraft, setCommentDraft] = useState("");
  const [profileDraft, setProfileDraft] = useState({ full_name: "", email: "", phone: "", city: "" });
  const [profilePhoto, setProfilePhoto] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [reportFilter, setReportFilter] = useState("all");
  const nearbyMapRef = useRef<any>(null);
  const portalScrollRef = useRef<any>(null);
  const [nearbyMapY, setNearbyMapY] = useState(0);

  useEffect(() => {
    void SecureStore.getItemAsync("civic-fix-dark-mode")
      .then(value => { if (value !== null) setDarkMode(value === "true"); })
      .catch(() => {});
  }, []);

  function toggleDarkMode() {
    setDarkMode(value => {
      const next = !value;
      void SecureStore.setItemAsync("civic-fix-dark-mode", String(next)).catch(() => {});
      return next;
    });
  }

  function focusNearbyReport(reportId: number) {
    setFocusedNearbyReportId(reportId);
    portalScrollRef.current?.scrollTo({ y: Math.max(0, nearbyMapY - 16), animated: true });
    nearbyMapRef.current?.injectJavaScript(`window.focusCivicReport && window.focusCivicReport(${JSON.stringify(String(reportId))}); true;`);
  }

  useEffect(() => {
    if (!showLanding || booting || authenticated) return;
    landingMotion.setValue(0);
    Animated.timing(landingMotion, { toValue: 1, duration: 650, useNativeDriver: true }).start();
  }, [showLanding, booting, authenticated, landingMotion]);

  useEffect(() => {
    pageMotion.setValue(0);
    Animated.timing(pageMotion, { toValue: 1, duration: 280, useNativeDriver: true }).start();
  }, [page, pageMotion]);

  async function loadPortalData() {
    const results = await Promise.allSettled([
      api<{ profile: Profile }>("/api/citizen/profile"),
      api<{ reports: Report[] }>("/api/citizen/reports")
    ]);
    if (results[0].status === "fulfilled") {
      const p = results[0].value.profile;
      setProfile(p);
      setProfileDraft({ full_name: p.full_name || "", email: p.email || "", phone: p.phone || "", city: p.city || "" });
    }
    if (results[1].status === "fulfilled") {
      const nextReports = results[1].value.reports || [];
      applyReportList(nextReports);
    }
    else if (results[1].status === "rejected") throw results[1].reason;
    const rejected = results.find(r => r.status === "rejected") as PromiseRejectedResult | undefined;
    if (rejected && rejected.reason instanceof Error && /reach Civic Fix|session expired/i.test(rejected.reason.message)) throw rejected.reason;
  }

  async function loadNotifications() {
    const result = await api<{ notifications: CitizenNotification[] }>("/api/citizen/notifications");
    const loaded = result.notifications || [];
    notificationSnapshot.current = new Set(loaded.map(item => item.notification_id));
    setNotifications(loaded);
  }

  async function markNotificationRead(notificationId: number) {
    try {
      await api(`/api/citizen/notifications/${notificationId}/read`, { method: "PATCH", body: {} });
      setNotifications(current => current.map(item => item.notification_id === notificationId ? { ...item, is_read: 1 } : item));
    } catch (error) { handleError(error); }
  }

  async function markAllNotificationsRead() {
    try {
      await api("/api/citizen/notifications/read-all", { method: "PATCH", body: {} });
      setNotifications(current => current.map(item => ({ ...item, is_read: 1 })));
    } catch (error) { handleError(error); }
  }

  async function registerPushNotifications() {
    if (Platform.OS === "web") return;
    try {
      if (Platform.OS === "android") {
        await Notifications.setNotificationChannelAsync("report-activity", {
          name: language === "bn" ? "রিপোর্ট আপডেট" : "Report updates",
          importance: Notifications.AndroidImportance.HIGH,
          sound: "default",
          vibrationPattern: [0, 220, 120, 220],
          lightColor: "#19a78b"
        });
      }
      const current = await Notifications.getPermissionsAsync();
      const permission = current.status === "granted" ? current : await Notifications.requestPermissionsAsync();
      if (permission.status !== "granted") return;
      if (Constants.appOwnership === "expo") return;
      const projectId = Constants.expoConfig?.extra?.eas?.projectId || Constants.easConfig?.projectId;
      if (!projectId) {
        setNotice(tx("pushBuildNeeded"));
        return;
      }
      const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
      await api("/api/citizen/push-token", { method: "POST", body: { token, platform: Platform.OS } });
      await SecureStore.setItemAsync("civic-fix-push-token", token);
      setPushReady(true);
    } catch (error) {
      console.warn("Could not register report notifications:", error);
    }
  }

  async function pollNotificationFeed() {
    try {
      const result = await api<{ notifications: CitizenNotification[] }>("/api/citizen/notifications");
      const loaded = result.notifications || [];
      const unseen = loaded.filter(item => !notificationSnapshot.current.has(item.notification_id));
      notificationSnapshot.current = new Set(loaded.map(item => item.notification_id));
      setNotifications(loaded);
      if (unseen.length) showActivityToast(unseen[0]);
      if (pushReady) return;
      for (const item of unseen) {
        await Notifications.scheduleNotificationAsync({
          content: { title: item.title, body: item.body, sound: "default", data: { reportId: item.report_id, eventType: item.event_type } },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 1, channelId: "report-activity" }
        }).catch(() => {});
      }
    } catch { /* Notification polling is best effort while offline. */ }
  }

  useEffect(() => {
    if (!authenticated || !user || pushRegisteredUser.current === user.user_id) return;
    pushRegisteredUser.current = user.user_id;
    void loadNotifications().catch(() => {});
    void registerPushNotifications();
  }, [authenticated, user?.user_id]);

  useEffect(() => {
    if (!authenticated || pushReady) return;
    const timer = setInterval(() => { void pollNotificationFeed(); }, 45000);
    return () => clearInterval(timer);
  }, [authenticated, pushReady, language]);

  useEffect(() => {
    const received = Notifications.addNotificationReceivedListener(notification => {
      const title = notification.request.content.title || tx("reportUpdateTitle");
      const body = notification.request.content.body || "";
      const reportId = Number(notification.request.content.data?.reportId) || null;
      showActivityToast({ notification_id: Date.now(), report_id: reportId, event_type: String(notification.request.content.data?.eventType || "report_update"), title, body, is_read: 0, created_at: new Date().toISOString() });
      void api<{ notifications: CitizenNotification[] }>("/api/citizen/notifications").then(result => {
        const loaded = result.notifications || [];
        notificationSnapshot.current = new Set(loaded.map(item => item.notification_id));
        setNotifications(loaded);
      }).catch(() => {});
      void api<{ reports: Report[] }>("/api/citizen/reports").then(result => applyReportList(result.reports || [])).catch(() => {});
    });
    const response = Notifications.addNotificationResponseReceivedListener(() => {
      setPage("notifications");
      void api<{ notifications: CitizenNotification[] }>("/api/citizen/notifications").then(result => {
        const loaded = result.notifications || [];
        notificationSnapshot.current = new Set(loaded.map(item => item.notification_id));
        setNotifications(loaded);
      }).catch(() => {});
    });
    return () => { received.remove(); response.remove(); };
  }, [language]);

  async function enterPortal(nextUser?: User) {
    const currentUser = nextUser || (await api<{ user: User }>("/api/auth/me")).user;
    if (currentUser.role !== "citizen") {
      await clearToken();
      throw new Error(tx("adminOnly"));
    }
    setUser(currentUser);
    setAuthenticated(true);
    setPage("home");
    await loadPortalData();
  }

  useEffect(() => {
    (async () => {
      try {
        const saved = await readToken();
        if (saved) await enterPortal();
      } catch {
        await clearToken();
        setAuthenticated(false);
      } finally {
        setBooting(false);
      }
    })();
  }, []);

  function handleError(error: unknown) {
    const message = error instanceof Error ? error.message : "Something went wrong. Please try again.";
    setNotice(message);
    if (Platform.OS !== "web") Alert.alert("Civic Fix", message);
  }

  async function authenticate() {
    if (authMode === "register") {
      if (name.trim().length < 2) return handleError(new Error(tx("nameRequired")));
      if (method === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier.trim())) return handleError(new Error(tx("invalidEmail")));
      const phoneDigits = identifier.replace(/\D/g, "");
      const nationalPhone = phoneDigits.startsWith("880") ? phoneDigits.slice(3) : phoneDigits.startsWith("0") ? phoneDigits.slice(1) : phoneDigits;
      if (method === "phone" && !/^1[3-9]\d{8}$/.test(nationalPhone)) return handleError(new Error(tx("invalidPhone")));
      if (password.length < 8) return handleError(new Error(tx("passwordShort")));
      if (password !== confirmPassword) return handleError(new Error(tx("passwordMismatch")));
    } else if (!identifier.trim() || !password) {
      return handleError(new Error(tx("credentialsRequired")));
    }
    setBusy(true);
    setNotice("");
    try {
      if (authMode === "login") {
        const result = await api<{ mobileToken?: string; user: User }>("/api/auth/login", {
          body: { method, email: method === "email" ? identifier : undefined, phone: method === "phone" ? identifier : undefined, password }
        });
        if (!result.mobileToken) throw new Error("The server did not issue an app session. Restart the updated Civic Fix server and try again.");
        await saveToken(result.mobileToken);
        await enterPortal(result.user);
      } else {
        const result = await api<{ mobileToken?: string; registrationToken?: string; destination?: string }>("/api/auth/register", {
          body: { method, fullName: name, email: method === "email" ? identifier : undefined, phone: method === "phone" ? identifier : undefined, password }
        });
        if (result.mobileToken) {
          await saveToken(result.mobileToken);
          await enterPortal();
        } else if (result.registrationToken) {
          setRegistrationToken(result.registrationToken);
          setOtpDestination(result.destination || identifier);
          setOtp("");
          setAuthMode("otp");
          setNotice(tx("emailOtpNote"));
        } else {
          throw new Error("The server did not return an app registration challenge.");
        }
      }
    } catch (error) { handleError(error); }
    finally { setBusy(false); }
  }

  async function verifyRegistration() {
    setBusy(true);
    setNotice("");
    try {
      const result = await api<{ mobileToken?: string }>("/api/auth/verify-otp", {
        body: { otp, method: "email" }, registrationToken
      });
      if (!result.mobileToken) throw new Error("The server did not issue an app session. Restart the updated Civic Fix server and try again.");
      await saveToken(result.mobileToken);
      setAuthenticated(true);
      await enterPortal();
    } catch (error) { handleError(error); }
    finally { setBusy(false); }
  }

  async function resendOtp() {
    setBusy(true);
    try {
      await api("/api/auth/resend-otp", { method: "POST", body: {}, registrationToken });
      setNotice(tx("emailOtpNote"));
    } catch (error) { handleError(error); }
    finally { setBusy(false); }
  }

  async function signOut() {
    const pushToken = await SecureStore.getItemAsync("civic-fix-push-token").catch(() => null);
    if (pushToken) {
      try { await api("/api/citizen/push-token", { method: "DELETE", body: { token: pushToken } }); } catch { /* Continue signing out if notifications are unavailable. */ }
      await SecureStore.deleteItemAsync("civic-fix-push-token").catch(() => {});
    }
    try { await api("/api/auth/logout", { method: "POST", body: {} }); } catch { /* local sign out still clears the app token */ }
    await clearToken();
    pushRegisteredUser.current = null;
    setPushReady(false);
    setAuthenticated(false);
    setShowLanding(true);
    setUser(null);
    setProfile(null);
    applyReportList([]);
    setPage("home");
    setAuthMode("login");
  }

  async function refreshPortal() {
    setBusy(true);
    try { await loadPortalData(); setNotice(""); }
    catch (error) { handleError(error); }
    finally { setBusy(false); }
  }

  async function pickPhotos() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) return handleError(new Error("Allow photo access to attach images to a report."));
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsMultipleSelection: true, selectionLimit: Math.max(1, 3 - photos.length), quality: 0.82 });
    if (!result.canceled) setPhotos(current => [...current, ...result.assets].slice(0, 3));
  }

  async function getCurrentLocation(target: "report" | "nearby") {
    setBusy(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") throw new Error("Location permission is needed for nearby reports.");
      const current = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const point = { latitude: current.coords.latitude, longitude: current.coords.longitude };
      if (target === "report") {
        setCoordinates(point);
        if (!address) setAddress(`${point.latitude.toFixed(5)}, ${point.longitude.toFixed(5)}`);
      } else {
        setNearbyCenter(point);
        await loadNearby(point, radiusKm);
      }
    } catch (error) { handleError(error); }
    finally { setBusy(false); }
  }

  async function searchAddress() {
    if (address.trim().length < 3) return handleError(new Error("Enter at least 3 characters of an address to search."));
    setBusy(true);
    try {
      const result = await api<{ place: { lat: number; lon: number; display_name?: string } | null }>(`/api/citizen/geocode?q=${encodeURIComponent(address.trim())}`);
      if (!result.place) throw new Error("No matching place was found. You can keep the address without coordinates.");
      setCoordinates({ latitude: result.place.lat, longitude: result.place.lon });
      setAddress(result.place.display_name || address);
      setNotice("Location found and coordinates added.");
    } catch (error) { handleError(error); }
    finally { setBusy(false); }
  }

  async function submitReport() {
    if (!reportTitle.trim() || !category || description.trim().length < 20 || !address.trim()) {
      return handleError(new Error("Add a title, category, location, and a description of at least 20 characters."));
    }
    setBusy(true);
    try {
      const form = new FormData();
      form.append("title", reportTitle.trim());
      form.append("category", category);
      form.append("description", description.trim());
      form.append("location", address.trim());
      if (coordinates) {
        form.append("latitude", String(coordinates.latitude));
        form.append("longitude", String(coordinates.longitude));
      }
      photos.forEach((photo, index) => form.append("images", {
        uri: photo.uri,
        name: photo.fileName || `civic-report-${Date.now()}-${index}.jpg`,
        type: photo.mimeType || "image/jpeg"
      } as any));
      const submitted = await api<{ report: Report }>("/api/citizen/reports", { method: "POST", formData: form });
      if (!pushReady && Platform.OS !== "web") {
        await Notifications.scheduleNotificationAsync({
          content: { title: tx("reportSubmittedTitle"), body: tx("reportSubmittedBody").replace("{code}", submitted.report?.tracking_code || "Civic Fix"), sound: "default", data: { reportId: submitted.report?.report_id } },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 1, channelId: "report-activity" }
        }).catch(() => {});
      }
      setReportTitle(""); setCategory(""); setDescription(""); setAddress(""); setCoordinates(null); setPhotos([]);
      await loadPortalData();
      setPage("reports");
      setNotice(tx("reportSent"));
      showActivityToast({ notification_id: Date.now(), report_id: submitted.report?.report_id || null, event_type: "report_submitted", title: tx("reportSubmittedTitle"), body: tx("reportSubmittedBody").replace("{code}", submitted.report?.tracking_code || "Civic Fix"), is_read: 0, created_at: new Date().toISOString() });
    } catch (error) { handleError(error); }
    finally { setBusy(false); }
  }

  async function loadNearby(point = nearbyCenter, radius = radiusKm) {
    if (!point) return handleError(new Error("Choose your location to see nearby reports."));
    setBusy(true);
    setFocusedNearbyReportId(null);
    try {
      const query = `lat=${point.latitude}&lng=${point.longitude}&radiusKm=${radius}`;
      const result = await api<{ reports: Report[] }>(`/api/citizen/newsfeed?${query}`);
      setNearby(result.reports || []);
    } catch (error) { handleError(error); }
    finally { setBusy(false); }
  }

  async function openComments(reportId: number) {
    if (commentsFor === reportId) { setCommentsFor(null); return; }
    setCommentsFor(reportId);
    if (comments[reportId]) return;
    try {
      const result = await api<{ comments: Comment[] }>(`/api/citizen/reports/${reportId}/comments`);
      setComments(current => ({ ...current, [reportId]: result.comments || [] }));
    } catch (error) { handleError(error); }
  }

  async function postComment(reportId: number) {
    if (!commentDraft.trim()) return;
    try {
      const result = await api<{ comment: Comment }>(`/api/citizen/reports/${reportId}/comments`, { body: { comment: commentDraft.trim() } });
      setComments(current => ({ ...current, [reportId]: [...(current[reportId] || []), result.comment] }));
      setCommentDraft("");
      setNearby(current => current.map(r => r.report_id === reportId ? { ...r, comment_count: (r.comment_count || 0) + 1 } : r));
    } catch (error) { handleError(error); }
  }

  async function saveProfile() {
    setBusy(true);
    try {
      let result: { profile: Profile };
      if (profilePhoto) {
        const form = new FormData();
        Object.entries(profileDraft).forEach(([key, value]) => form.append(key, value));
        form.append("profileImage", { uri: profilePhoto.uri, name: profilePhoto.fileName || "profile.jpg", type: profilePhoto.mimeType || "image/jpeg" } as any);
        result = await api("/api/citizen/profile", { method: "PUT", formData: form });
      } else {
        result = await api("/api/citizen/profile", { method: "PUT", body: profileDraft });
      }
      setProfile(result.profile);
      setProfilePhoto(null);
      setNotice(tx("profileSaved"));
    } catch (error) { handleError(error); }
    finally { setBusy(false); }
  }

  async function loadLeaderboard() {
    setBusy(true);
    try {
      const result = await api<{ leaderboard: Leader[] }>("/api/citizen/leaderboard");
      setLeaders(result.leaderboard || []);
      setPage("leaderboard");
    } catch (error) { handleError(error); }
    finally { setBusy(false); }
  }

  const filteredReports = useMemo(() => reports.filter(report => reportMatchesFilter(report.status, reportFilter)), [reports, reportFilter]);
  const nearbyMapSource = useMemo(() => nearbyCenter ? { html: makeMapHtml(nearby, nearbyCenter) } : null, [nearby, nearbyCenter]);

  if (booting) return <SafeAreaView style={styles.loadingScreen}><ActivityIndicator color={C.green} size="large" /><Text style={styles.loadingText}>{tx("loading")}</Text></SafeAreaView>;
  if (!authenticated && showLanding) {
    const landingColors = darkMode
      ? { background: "#101b20", surface: "#1b292e", text: "#f2f7f5", muted: "#afc1bc", hero: "#123c3b", quote: "#263238", outline: "#385057", accent: "#f6c76b" }
      : { background: "#f4f8f5", surface: "#ffffff", text: "#17352f", muted: "#667b73", hero: "#087c78", quote: "#fff5e6", outline: "#e4ebe7", accent: "#ef9b52" };
    return (
      <ThemeContext.Provider value={darkMode}>
      <SafeAreaView style={[styles.landingSafe, { backgroundColor: landingColors.background }]} edges={["top", "bottom"]}>
        <StatusBar style={darkMode ? "light" : "dark"} />
        <ScrollView contentContainerStyle={styles.landingContent} showsVerticalScrollIndicator={false}>
          <View style={styles.landingHeader}>
            <View style={styles.landingBrand}>
              <View style={styles.landingBrandMark}><Text style={styles.landingBrandMarkText}>C</Text></View>
              <View><Text style={[styles.landingBrandName, { color: landingColors.text }]}>{tx("app")}</Text><Text style={[styles.landingBrandSub, { color: landingColors.muted }]}>{tx("citizen")}</Text></View>
            </View>
            <View style={styles.landingToggles}>
              <Pressable accessibilityRole="button" accessibilityLabel={tx("language")} onPress={() => setLanguage(language === "en" ? "bn" : "en")} style={[styles.landingToggle, { backgroundColor: landingColors.surface, borderColor: landingColors.outline }]}><Text style={[styles.landingToggleText, { color: landingColors.text }]}>{tx("language")}</Text></Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={darkMode ? tx("landingThemeLight") : tx("landingThemeDark")} onPress={toggleDarkMode} style={[styles.landingThemeToggle, { backgroundColor: landingColors.surface, borderColor: landingColors.outline }]}><Text style={styles.landingThemeIcon}>{darkMode ? "☀" : "☾"}</Text></Pressable>
            </View>
          </View>

          <Animated.View style={[styles.landingHero, { backgroundColor: landingColors.hero, opacity: landingMotion, transform: [{ translateY: landingMotion.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }] }]}>
            <View style={styles.landingOrbOne} /><View style={styles.landingOrbTwo} /><View style={styles.landingOrbThree} />
            <View style={styles.landingEyebrowPill}><View style={styles.landingEyebrowDot} /><Text style={styles.landingEyebrow}>{tx("landingEyebrow")}</Text></View>
            <Text style={styles.landingTitle}>{tx("landingTitle")}</Text>
            <Text style={styles.landingCopy}>{tx("landingCopy")}</Text>
            <View style={styles.landingPills}><Text style={styles.landingPill}>📍  {language === "bn" ? "সমস্যা জানান" : "REPORT"}</Text><Text style={styles.landingPill}>🤝  {language === "bn" ? "একসাথে বদলাই" : "MAKE AN IMPACT"}</Text></View>
            <View style={styles.landingIllustration}><Text style={styles.landingIllustrationEmoji}>🏙️</Text><View style={styles.landingIllustrationDot} /></View>
          </Animated.View>

          <Animated.View style={[styles.landingQuoteCard, { backgroundColor: landingColors.quote, borderColor: landingColors.outline, opacity: landingMotion, transform: [{ translateY: landingMotion.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }] }]}>
            <View style={styles.landingQuoteMark}><Text style={styles.landingQuoteMarkText}>“</Text></View>
            <View style={styles.landingQuoteCopy}><Text style={[styles.landingQuoteText, { color: landingColors.text }]}>{tx("landingQuote")}</Text><Text style={[styles.landingQuoteBy, { color: landingColors.muted }]}>{tx("landingQuoteBy")}</Text></View>
            <View style={[styles.landingQuoteAccent, { backgroundColor: landingColors.accent }]} />
          </Animated.View>

          <View style={styles.landingActions}>
            <Pressable accessibilityRole="button" onPress={() => { setShowLanding(false); setAuthMode("login"); setNotice(""); }} style={({ pressed }) => [styles.landingPrimaryButton, pressed && styles.buttonPressed]}><Text style={styles.landingPrimaryText}>{tx("landingSignIn")}  →</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={() => { setShowLanding(false); setAuthMode("register"); setNotice(""); }} style={({ pressed }) => [styles.landingSecondaryButton, { backgroundColor: landingColors.surface, borderColor: landingColors.outline }, pressed && styles.buttonPressed]}><Text style={[styles.landingSecondaryText, { color: landingColors.text }]}>{tx("landingSignUp")}</Text></Pressable>
          </View>
          <Text style={[styles.landingFoot, { color: landingColors.muted }]}><Text style={styles.landingFootSpark}>✦  </Text>{tx("landingFoot")}</Text>
        </ScrollView>
      </SafeAreaView>
      </ThemeContext.Provider>
    );
  }
  if (!authenticated) {
    const isOtp = authMode === "otp";
    return (
      <ThemeContext.Provider value={darkMode}>
      <SafeAreaView style={[styles.authSafe, darkMode && { backgroundColor: darkColors.background }]} edges={["top", "bottom"]}>
        <StatusBar style={darkMode ? "light" : "dark"} />
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <ScrollView contentContainerStyle={styles.authScroll} keyboardShouldPersistTaps="handled">
            <View style={styles.brandRow}><View style={styles.brandMark}><Text style={styles.brandMarkText}>C</Text></View><View><Text style={styles.brandName}>{tx("app")}</Text><Text style={styles.brandSub}>{tx("citizen")}</Text></View><Pressable style={styles.langButton} onPress={() => setLanguage(language === "en" ? "bn" : "en")}><Text style={styles.langButtonText}>{tx("language")}</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel={darkMode ? tx("landingThemeLight") : tx("landingThemeDark")} style={styles.authThemeToggle} onPress={toggleDarkMode}><Text style={styles.landingThemeIcon}>{darkMode ? "☀" : "☾"}</Text></Pressable></View>
            <View style={styles.authHero}><View style={styles.eyebrow}><Text style={styles.eyebrowText}>✦ YOUR COMMUNITY, YOUR VOICE</Text></View><Text style={styles.authTitle}>{isOtp ? tx("otp") : authMode === "login" ? tx("welcome") : tx("register")}</Text><Text style={styles.authIntro}>{isOtp ? `${tx("emailOtpNote")} ${otpDestination}` : tx("forgot")}</Text></View>
            <View style={styles.authCard}>
              {!isOtp && <View style={styles.authTabs}><Pressable onPress={() => setAuthMode("login")} style={[styles.authTab, authMode === "login" && styles.authTabActive]}><Text style={[styles.authTabText, authMode === "login" && styles.authTabTextActive]}>{tx("login")}</Text></Pressable><Pressable onPress={() => setAuthMode("register")} style={[styles.authTab, authMode === "register" && styles.authTabActive]}><Text style={[styles.authTabText, authMode === "register" && styles.authTabTextActive]}>{tx("register")}</Text></Pressable></View>}
              {isOtp ? <>
                <Field label={tx("otp")} value={otp} onChangeText={setOtp} keyboardType="numeric" placeholder="000000" maxLength={6} />
                {notice ? <Text style={styles.inlineNotice}>{notice}</Text> : null}
                <ActionButton title={tx("verify")} onPress={verifyRegistration} busy={busy} />
                <Pressable style={styles.textButton} onPress={resendOtp}><Text style={styles.textButtonText}>{tx("resend")}</Text></Pressable>
                <Pressable style={styles.textButton} onPress={() => { setAuthMode("register"); setOtp(""); setNotice(""); }}><Text style={styles.textButtonText}>{tx("backToRegistration")}</Text></Pressable>
              </> : <>
                <View style={styles.methodSwitch}><Chip title={tx("email")} selected={method === "email"} onPress={() => setMethod("email")} /><Chip title={tx("phone")} selected={method === "phone"} onPress={() => setMethod("phone")} /></View>
                {authMode === "register" && <Field label={tx("fullName")} value={name} onChangeText={setName} autoCapitalize="words" />}
                <Field label={method === "email" ? tx("email") : tx("phone")} value={identifier} onChangeText={setIdentifier} keyboardType={method === "email" ? "email-address" : "phone-pad"} autoCapitalize="none" placeholder={method === "email" ? "name@example.com" : "+880 1XXXXXXXXX"} />
                <Field label={tx("password")} value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" placeholder={authMode === "register" ? tx("passwordHint") : tx("password")} />
                {authMode === "register" && <>
                  <Text style={styles.passwordHint}>{tx("passwordRule")}</Text>
                  <Field label={tx("confirmPassword")} value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry autoCapitalize="none" placeholder={tx("confirmPassword")} />
                </>}
                {notice ? <Text style={styles.inlineNotice}>{notice}</Text> : null}
                <ActionButton title={authMode === "login" ? tx("login") : tx("register")} onPress={authenticate} busy={busy} />
                <Text style={styles.authFootnote}>🔒 Secure citizen access · Your location is used only when you choose a location feature.</Text>
              </>}
            </View>
            <Pressable onPress={() => { setShowLanding(true); setNotice(""); }} style={styles.authBackHome}><Text style={styles.textButtonText}>←  {tx("backHome")}</Text></Pressable>
            <Text style={styles.authFooter}>Civic Fix · Make your neighborhood better, together.</Text>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
      </ThemeContext.Provider>
    );
  }

  function statusLabel(status: string) {
    const normalized = status.toLowerCase();
    if (normalized === "submitted" || normalized === "pending") return tx("pending");
    if (normalized === "resolved") return tx("resolved");
    if (normalized === "in_progress") return tx("inProgress");
    return status.replaceAll("_", " ");
  }

  function reportCard(report: Report, showComments = false, onMapPress?: () => void, selected = false) {
    const image = report.images?.[0]?.image_url || report.image_path;
    const expanded = commentsFor === report.report_id;
    const progress = reportTimelineStage(report.status);
    const timelineLabels = language === "bn" ? ["জমা", "পাঠানো", "কাজ চলছে", progress.rejected ? "বাতিল" : "সমাধান"] : ["Submitted", "Forwarded", "In progress", progress.rejected ? "Rejected" : "Resolved"];
    return (
      <Pressable key={report.report_id} accessibilityRole={onMapPress ? "button" : undefined} accessibilityHint={onMapPress ? (language === "bn" ? "মানচিত্রে প্রতিবেদনটি দেখুন" : "Show this report on the map") : undefined} disabled={!onMapPress} onPress={onMapPress} style={[styles.reportCard, { borderTopColor: statusColor(report.status) }, selected && styles.reportCardMapSelected]}>
        {image ? <Image source={{ uri: absoluteUrl(image) }} style={styles.reportImage} contentFit="cover" /> : <View style={styles.reportImagePlaceholder}><Text style={styles.reportImageIcon}>⌖</Text><Text style={styles.reportImagePlaceholderText}>COMMUNITY REPORT</Text></View>}
        <View style={styles.reportCardBody}>
          <View style={styles.reportMetaRow}><Text style={styles.reportCode}>{report.tracking_code || `CF-${report.report_id}`}</Text><View style={[styles.statusPill, { backgroundColor: `${statusColor(report.status)}15` }]}><Text style={[styles.statusText, { color: statusColor(report.status) }]}>{statusLabel(report.status)}</Text></View></View>
          <Text style={styles.reportTitle}>{report.title}</Text>
          <Text style={styles.reportDescription} numberOfLines={3}>{report.description || report.category_name || report.category || ""}</Text>
          <View accessibilityLabel={`${tx("reports")} progress: ${timelineLabels.slice(0, progress.stage + 1).join(", ")}`} style={styles.reportTimeline}>
            {timelineLabels.map((label, index) => <Fragment key={`${report.report_id}-stage-${index}`}>
              <View style={styles.timelineStep}>
                <View style={[styles.timelineDot, index <= progress.stage && (index < 3 || !progress.rejected) && styles.timelineDotComplete, index === 3 && progress.rejected && styles.timelineDotRejected, index === progress.stage && !progress.rejected && styles.timelineDotCurrent]} />
                <Text numberOfLines={1} style={[styles.timelineLabel, index <= progress.stage && (index < 3 || !progress.rejected) && styles.timelineLabelComplete, index === 3 && progress.rejected && styles.timelineLabelRejected]}>{label}</Text>
              </View>
              {index < timelineLabels.length - 1 && <View style={[styles.timelineConnector, index < progress.stage && styles.timelineConnectorComplete, index === 2 && progress.rejected && styles.timelineConnectorRejected]} />}
            </Fragment>)}
          </View>
          <Text style={styles.reportLocation}>⌖  {report.location_address || report.location || report.category_name || report.category || ""}{report.distance_km != null ? `  ·  ${Number(report.distance_km).toFixed(1)} km` : ""}</Text>
          <View style={styles.reportFooter}><Text style={styles.reportDate}>{displayDate(report.created_at)}</Text>{showComments && <Pressable onPress={event => { event.stopPropagation(); void openComments(report.report_id); }}><Text style={styles.commentToggle}>💬 {report.comment_count || 0} {tx("comments")}</Text></Pressable>}</View>
          {showComments && expanded && <View style={styles.commentsBox}>
            {(comments[report.report_id] || []).map(comment => <View key={comment.comment_id} style={styles.commentItem}><Text style={styles.commentAuthor}>{comment.author}</Text><Text style={styles.commentText}>{comment.comment_text}</Text><Text style={styles.commentDate}>{displayDate(comment.created_at)}</Text></View>)}
            {!(comments[report.report_id] || []).length && <Text style={styles.emptyComments}>Be the first to comment.</Text>}
            <View style={styles.commentComposer}><TextInput style={styles.commentInput} value={commentDraft} onChangeText={setCommentDraft} placeholder={tx("addComment")} placeholderTextColor="#93a29d" maxLength={1000} /><Pressable onPress={event => { event.stopPropagation(); void postComment(report.report_id); }} style={styles.sendComment}><Text style={styles.sendCommentText}>↑</Text></Pressable></View>
          </View>}
        </View>
      </Pressable>
    );
  }

  const statItems = [
    { label: tx("total"), value: stats.total_reports || 0, icon: "▤", color: C.green },
    { label: tx("inProgress"), value: stats.progress_reports || 0, icon: "◷", color: C.yellow },
    { label: tx("resolved"), value: stats.resolved_reports || 0, icon: "✓", color: "#27805d" }
  ];

  function pageTitle() {
    const labels: Record<Page, string> = { home: tx("home"), report: tx("report"), reports: tx("reports"), nearby: tx("nearby"), profile: tx("profile"), leaderboard: tx("leaderboard"), notifications: tx("notifications") };
    return labels[page];
  }

  function renderPage() {
    if (page === "notifications") return <>
      <View style={styles.notificationHeader}><View><Text style={styles.pageIntroEyebrow}>CIVIC FIX</Text><Text style={styles.pageIntroTitle}>{tx("notifications")}</Text></View>{notifications.some(item => !item.is_read) && <Pressable onPress={markAllNotificationsRead} style={styles.markAllButton}><Text style={styles.markAllText}>{tx("markAllRead")}</Text></Pressable>}</View>
      {notifications.length ? notifications.map(item => <Pressable key={item.notification_id} onPress={() => { if (!item.is_read) void markNotificationRead(item.notification_id); if (item.report_id) setPage("reports"); }} style={[styles.notificationCard, !item.is_read && styles.notificationCardUnread]}><View style={styles.notificationIcon}><Text style={styles.notificationIconText}>{item.event_type === "report_submitted" ? "✓" : item.event_type === "report_comment" ? "✎" : "↻"}</Text></View><View style={styles.notificationCopy}><View style={styles.notificationTitleRow}><Text style={styles.notificationTitle}>{item.title}</Text>{!item.is_read && <View style={styles.notificationUnreadDot} />}</View><Text style={styles.notificationBody}>{item.body}</Text><Text style={styles.notificationDate}>{displayDate(item.created_at)}</Text></View></Pressable>) : <View style={styles.emptyCard}><Text style={styles.emptyIcon}>♧</Text><Text style={styles.emptyTitle}>{tx("notificationsEmpty")}</Text></View>}
    </>;

    if (page === "home") return <>
      <View style={styles.welcomeCard}><View style={styles.welcomeIcon}><Text style={styles.welcomeIconText}>✦</Text></View><Text style={styles.welcomeEyebrow}>{tx("welcome").toUpperCase()}</Text><Text style={styles.welcomeTitle}>{profile?.full_name || user?.full_name || "Citizen"}</Text><Text style={styles.welcomeCopy}>{language === "bn" ? "একটি ছোট উদ্যোগ থেকেই সুন্দর এলাকার শুরু। আজ আপনি কী পরিবর্তন আনতে চান?" : "A better community starts with one small action. What would you like to improve today?"}</Text><View style={styles.welcomeHills}><View style={styles.hillOne} /><View style={styles.hillTwo} /></View></View>
      <Pressable accessibilityRole="button" accessibilityLabel={language === "bn" ? "প্রতিবেদন প্রক্রিয়া দেখুন" : "See how reporting works"} onPress={() => setPage("report")} style={styles.civicImageCard}>
        <Image source={require("../../assets/images/civic-fix-how-to.png")} style={styles.civicImage} contentFit="cover" accessibilityLabel="Residents report a street problem and city workers repair the road" />
      </Pressable>
      <ActionButton title={`＋  ${tx("report")}`} onPress={() => { setPage("report"); setNotice(""); }} />
      <View style={styles.sectionHead}><View><Text style={styles.sectionEyebrow}>YOUR IMPACT</Text><Text style={styles.sectionTitle}>{language === "bn" ? "আপনার কার্যক্রম" : "Your activity"}</Text></View><Pressable onPress={refreshPortal}><Text style={styles.refreshText}>↻</Text></Pressable></View>
      <View style={styles.statsRow}>{statItems.map((item, index) => <View key={item.label} style={[styles.statCard, index === 0 && styles.statCardFirst]}><View style={[styles.statIcon, { backgroundColor: `${item.color}18` }]}><Text style={{ color: item.color, fontWeight: "800" }}>{item.icon}</Text></View><Text style={styles.statNumber}>{item.value}</Text><Text style={styles.statLabel}>{item.label}</Text></View>)}</View>
      <View style={styles.sectionHead}><View><Text style={styles.sectionEyebrow}>KEEP TRACK</Text><Text style={styles.sectionTitle}>{tx("recent")}</Text></View><Pressable onPress={() => { setPage("reports"); void refreshPortal(); }}><Text style={styles.linkText}>{tx("viewAll")} →</Text></Pressable></View>
      {reports.slice(0, 3).length ? reports.slice(0, 3).map(r => reportCard(r)) : <View style={styles.emptyCard}><Text style={styles.emptyIcon}>✦</Text><Text style={styles.emptyTitle}>{tx("emptyReports")}</Text><Text style={styles.emptyCopy}>Report a local issue and follow its progress here.</Text></View>}
      <View style={styles.tipCard}><Text style={styles.tipIcon}>💡</Text><View style={styles.tipCopy}><Text style={styles.tipTitle}>Small action, big change</Text><Text style={styles.tipText}>Clear details and a nearby photo help the right team respond faster.</Text></View></View>
    </>;

    if (page === "report") return <>
      <View style={styles.pageIntro}><Text style={styles.pageIntroEyebrow}>MAKE A DIFFERENCE</Text><Text style={styles.pageIntroTitle}>{language === "bn" ? "সমস্যাটি জানান" : "Report a local issue"}</Text><Text style={styles.pageIntroCopy}>Share a community problem so it can reach the right people.</Text></View>
      <View style={styles.formCard}>
        <Field label={`${tx("title")} *`} value={reportTitle} onChangeText={setReportTitle} placeholder="e.g. Pothole near the school gate" maxLength={200} />
        <Text style={styles.fieldLabel}>{tx("category")} *</Text><View style={styles.categoryGrid}>{CATEGORIES.map(item => <Chip key={item} title={item} selected={category === item} onPress={() => setCategory(item)} />)}</View>
        <Field label={`${tx("description")} *`} value={description} onChangeText={setDescription} multiline maxLength={2000} placeholder="Explain what happened and how it affects people…" />
        <Field label={`${tx("location")} *`} value={address} onChangeText={value => { setAddress(value); setCoordinates(null); }} placeholder="Street, neighborhood, landmark" />
        <View style={styles.inlineActions}><ActionButton title="⌖  Find address" onPress={searchAddress} secondary small busy={busy} /><ActionButton title="◎  GPS" onPress={() => getCurrentLocation("report")} secondary small busy={busy} /></View>
        {coordinates && <Text style={styles.coordinateText}>Coordinates saved · {coordinates.latitude.toFixed(5)}, {coordinates.longitude.toFixed(5)}</Text>}
        <View style={styles.formSectionHead}><View style={styles.formSectionNumber}><Text style={styles.formSectionNumberText}>04</Text></View><View><Text style={styles.formSectionTitle}>{tx("addPhotos")}</Text><Text style={styles.formSectionHint}>Add up to 3 JPG, PNG, or WebP images (5 MB each).</Text></View></View>
        <View style={styles.photoRow}>{photos.map((photo, index) => <View key={`${photo.uri}-${index}`} style={styles.photoPreviewWrap}><Image source={{ uri: photo.uri }} style={styles.photoPreview} contentFit="cover" /><Pressable onPress={() => setPhotos(items => items.filter((_, i) => i !== index))} style={styles.removePhoto}><Text style={styles.removePhotoText}>×</Text></Pressable></View>)}{photos.length < 3 && <Pressable onPress={pickPhotos} style={styles.addPhoto}><Text style={styles.addPhotoIcon}>＋</Text><Text style={styles.addPhotoText}>{tx("addPhotos")}</Text></Pressable>}</View>
        {notice ? <Text style={styles.inlineNotice}>{notice}</Text> : null}
        <ActionButton title={tx("submit")} onPress={submitReport} busy={busy} />
        <Text style={styles.privacyNote}>Please avoid sharing personal or sensitive information.</Text>
      </View>
    </>;

    if (page === "reports") return <>
      <View style={styles.pageIntro}><Text style={styles.pageIntroEyebrow}>YOUR COMMUNITY WORK</Text><Text style={styles.pageIntroTitle}>{tx("reports")}</Text><Text style={styles.pageIntroCopy}>Follow the progress of issues you have reported.</Text></View>
      <View style={styles.reportSummaryRow}>
        {[{ label: "All reports", value: reports.length, icon: "▤", color: "#087c78", background: "#e5f4ef" }, { label: "In progress", value: reports.filter(r => ACTIVE_REPORT_STATUSES.has(r.status.toLowerCase())).length, icon: "◷", color: "#3979b8", background: "#eaf2ff" }, { label: "Resolved", value: reports.filter(r => RESOLVED_REPORT_STATUSES.has(r.status.toLowerCase())).length, icon: "✓", color: "#2b875e", background: "#e8f7ed" }].map(item => <View key={item.label} style={[styles.reportSummaryCard, { backgroundColor: item.background }]}><Text style={[styles.reportSummaryIcon, { color: item.color }]}>{item.icon}</Text><Text style={[styles.reportSummaryValue, { color: item.color }]}>{item.value}</Text><Text style={styles.reportSummaryLabel}>{item.label}</Text></View>)}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterScroll} contentContainerStyle={styles.filterRow}>{[["all", "All"], ["submitted", "Submitted"], ["in_progress", "In progress"], ["resolved", "Resolved"], ["rejected", "Rejected"]].map(([key, label]) => {
        const palette = key === "resolved" ? ["#e8f7ed", "#2b875e"] : key === "in_progress" ? ["#eaf2ff", "#3979b8"] : key === "rejected" ? ["#fff0ed", "#c34c45"] : key === "submitted" ? ["#fff5e6", "#b9791e"] : ["#e5f4ef", "#087c78"];
        const selected = reportFilter === key;
        return <Pressable key={key} onPress={() => setReportFilter(key)} style={[styles.reportFilterChip, { backgroundColor: selected ? palette[0] : C.white, borderColor: selected ? palette[1] : C.line }]}><View style={[styles.reportFilterDot, { backgroundColor: palette[1] }]} /><Text style={[styles.reportFilterText, { color: selected ? palette[1] : C.muted }]}>{label}</Text></Pressable>;
      })}</ScrollView>
      {filteredReports.length ? filteredReports.map(r => reportCard(r)) : <View style={styles.emptyCard}><Text style={styles.emptyIcon}>▤</Text><Text style={styles.emptyTitle}>{tx("emptyReports")}</Text><Text style={styles.emptyCopy}>Your submitted reports will appear here.</Text><ActionButton title={tx("report")} onPress={() => setPage("report")} secondary small /></View>}
      <ActionButton title={tx("refresh")} onPress={refreshPortal} secondary busy={busy} />
    </>;

    if (page === "nearby") return <>
      <View style={styles.pageIntro}><Text style={styles.pageIntroEyebrow}>COMMUNITY AROUND YOU</Text><Text style={styles.pageIntroTitle}>{tx("nearby")}</Text><Text style={styles.pageIntroCopy}>See what neighbors have reported nearby and add a helpful comment.</Text></View>
      <View style={styles.nearbyControls}><View style={styles.nearbyControlHead}><Text style={styles.fieldLabel}>{tx("radius")}</Text><ActionButton title="⌖  Locate me" onPress={() => getCurrentLocation("nearby")} secondary small busy={busy} /></View><View style={styles.chipRow}>{RADII.map(r => <Chip key={r} title={`${r} km`} selected={radiusKm === r} onPress={() => { setRadiusKm(r); if (nearbyCenter) loadNearby(nearbyCenter, r); }} />)}</View></View>
      {nearbyCenter && nearbyMapSource && <View style={styles.mapShell} onLayout={event => setNearbyMapY(event.nativeEvent.layout.y)}><WebViewCompat ref={nearbyMapRef} originWhitelist={["*"]} source={nearbyMapSource} javaScriptEnabled domStorageEnabled onLoadEnd={() => { if (focusedNearbyReportId != null) nearbyMapRef.current?.injectJavaScript(`window.focusCivicReport && window.focusCivicReport(${JSON.stringify(String(focusedNearbyReportId))}); true;`); }} onMessage={(event: any) => { try { const data = JSON.parse(event.nativeEvent.data); const reportId = Number(data.reportId); if (Number.isSafeInteger(reportId) && reportId > 0) setFocusedNearbyReportId(reportId); } catch { /* Ignore messages that are not map selections. */ } }} style={styles.mapView} /></View>}
      <View style={styles.nearbyResultHead}><Text style={styles.sectionTitle}>{nearby.length} reports nearby</Text><Pressable onPress={() => loadNearby()}><Text style={styles.linkText}>↻</Text></Pressable></View>
      {!nearbyCenter && <View style={styles.emptyCard}><Text style={styles.emptyIcon}>⌖</Text><Text style={styles.emptyTitle}>Find community reports</Text><Text style={styles.emptyCopy}>Your location is only used when you tap Locate me.</Text><ActionButton title="⌖  Locate me" onPress={() => getCurrentLocation("nearby")} secondary busy={busy} /></View>}
      {nearbyCenter && nearby.length === 0 && <View style={styles.emptyCard}><Text style={styles.emptyTitle}>{tx("noNearby")}</Text></View>}
      {nearby.map(r => reportCard(r, true, () => focusNearbyReport(r.report_id), focusedNearbyReportId === r.report_id))}
    </>;

    if (page === "profile") return <>
      <View style={styles.pageIntro}><Text style={styles.pageIntroEyebrow}>YOUR ACCOUNT</Text><Text style={styles.pageIntroTitle}>{tx("profile")}</Text><Text style={styles.pageIntroCopy}>Keep your contact details up to date.</Text></View>
      <View style={styles.profileHero}><View style={styles.avatarLarge}>{profile?.profile_image ? <Image source={{ uri: absoluteUrl(profile.profile_image) }} style={styles.avatarImage} contentFit="cover" /> : <Text style={styles.avatarText}>{(profile?.full_name || user?.full_name || "C").slice(0, 1).toUpperCase()}</Text>}</View><View style={styles.profileHeroCopy}><Text style={styles.profileHeroName}>{profile?.full_name || user?.full_name}</Text><Text style={styles.profileHeroRole}>Civic Fix citizen</Text></View><Pressable onPress={async () => { const p = await ImagePicker.requestMediaLibraryPermissionsAsync(); if (!p.granted) return handleError(new Error("Allow photo access to select a profile image.")); const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 }); if (!r.canceled) setProfilePhoto(r.assets[0]); }}><Text style={styles.textButtonText}>Edit photo</Text></Pressable></View>
      <View style={styles.formCard}><Field label={tx("fullName")} value={profileDraft.full_name} onChangeText={v => setProfileDraft(d => ({ ...d, full_name: v }))} autoCapitalize="words" /><Field label={tx("email")} value={profileDraft.email} onChangeText={v => setProfileDraft(d => ({ ...d, email: v }))} keyboardType="email-address" autoCapitalize="none" /><Field label={tx("phone")} value={profileDraft.phone} onChangeText={v => setProfileDraft(d => ({ ...d, phone: v }))} keyboardType="phone-pad" /><Field label={tx("city")} value={profileDraft.city} onChangeText={v => setProfileDraft(d => ({ ...d, city: v }))} autoCapitalize="words" />{notice ? <Text style={styles.inlineNotice}>{notice}</Text> : null}<ActionButton title={tx("save")} onPress={saveProfile} busy={busy} /></View>
      <View style={styles.profileActionCard}><Text style={styles.profileActionTitle}>{tx("leaderboard")}</Text><Text style={styles.profileActionCopy}>{tx("leaderboardIntro")}</Text><ActionButton title={`✦  ${tx("leaderboard")}`} onPress={loadLeaderboard} secondary busy={busy} /></View>
      <ActionButton title={tx("signOut")} onPress={signOut} secondary />
    </>;

    return <>
      <View style={styles.pageIntro}><Text style={styles.pageIntroEyebrow}>COMMUNITY CONTRIBUTIONS</Text><Text style={styles.pageIntroTitle}>{tx("leaderboard")}</Text><Text style={styles.pageIntroCopy}>{tx("leaderboardIntro")}</Text></View>
      {leaders.map(entry => <View key={`${entry.rank}-${entry.name}`} style={[styles.leaderRow, entry.isCurrentUser && styles.leaderRowCurrent]}><View style={[styles.leaderRank, entry.rank <= 3 && styles.leaderRankTop]}><Text style={[styles.leaderRankText, entry.rank <= 3 && styles.leaderRankTextTop]}>{entry.rank}</Text></View><View style={styles.leaderNameWrap}><Text style={styles.leaderName}>{entry.name}{entry.isCurrentUser ? "  ·  You" : ""}</Text><Text style={styles.leaderMeta}>{entry.legitimateReports} accepted reports</Text></View><View style={styles.leaderPoints}><Text style={styles.leaderPointsNumber}>{entry.points}</Text><Text style={styles.leaderPointsLabel}>{tx("points")}</Text></View></View>)}
      {!leaders.length && <View style={styles.emptyCard}><Text style={styles.emptyTitle}>No leaderboard entries yet</Text></View>}
      <ActionButton title="←  Profile" onPress={() => setPage("profile")} secondary />
    </>;
  }

  const tabItems: { key: Page; icon: string; label: string }[] = [
    { key: "home", icon: "⌂", label: tx("home") },
    { key: "report", icon: "＋", label: tx("report") },
    { key: "reports", icon: "▤", label: tx("reports") },
    { key: "nearby", icon: "⌖", label: tx("nearby") },
    { key: "profile", icon: "◉", label: tx("profile") }
  ];

  const unreadNotificationCount = notifications.filter(item => !item.is_read).length;

  return (
    <ThemeContext.Provider value={darkMode}>
    <SafeAreaView style={[styles.appSafe, darkMode && { backgroundColor: darkColors.background }]} edges={["top"]}>
      <StatusBar style={darkMode ? "light" : "dark"} />
      <View style={styles.topBar}><View style={styles.topBrand}><View style={styles.topBrandMark}><Text style={styles.topBrandMarkText}>C</Text></View><View><Text style={styles.topBrandName}>{tx("app")}</Text><Text style={styles.topBrandSub}>{pageTitle()}</Text></View></View><View style={styles.topActions}><Pressable onPress={() => setLanguage(language === "en" ? "bn" : "en")} style={styles.topLang}><Text style={styles.topLangText}>{tx("language")}</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel={darkMode ? tx("landingThemeLight") : tx("landingThemeDark")} onPress={toggleDarkMode} style={styles.topRefresh}><Text style={styles.topRefreshText}>{darkMode ? "☀" : "☾"}</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel={tx("notifications")} onPress={() => { setPage("notifications"); void loadNotifications().catch(handleError); }} style={styles.notificationBell}><Text style={styles.notificationBellText}>♧</Text>{unreadNotificationCount > 0 && <View style={styles.notificationBadge}><Text style={styles.notificationBadgeText}>{unreadNotificationCount > 9 ? "9+" : unreadNotificationCount}</Text></View>}</Pressable><Pressable onPress={refreshPortal} style={styles.topRefresh}><Text style={styles.topRefreshText}>↻</Text></Pressable></View></View>
      {notice ? <Pressable onPress={() => setNotice("")} style={styles.noticeBanner}><Text style={styles.noticeBannerText}>{notice}</Text><Text style={styles.noticeClose}>×</Text></Pressable> : null}
      {activityToast ? <Pressable accessibilityRole="button" accessibilityLabel={`${activityToast.title}. ${activityToast.body}`} onPress={() => { setActivityToast(null); setPage("notifications"); void loadNotifications().catch(handleError); }} style={styles.activityToast}>
        <View style={styles.activityToastIcon}><Text style={styles.activityToastIconText}>✓</Text></View>
        <View style={styles.activityToastCopy}><Text style={styles.activityToastEyebrow}>{language === "bn" ? "রিপোর্ট আপডেট" : "REPORT UPDATE"}</Text><Text style={styles.activityToastTitle} numberOfLines={1}>{activityToast.title}</Text><Text style={styles.activityToastBody} numberOfLines={2}>{activityToast.body}</Text></View>
        <Pressable accessibilityRole="button" accessibilityLabel={language === "bn" ? "বন্ধ করুন" : "Dismiss notification"} hitSlop={10} onPress={event => { event.stopPropagation(); if (toastTimer.current) clearTimeout(toastTimer.current); setActivityToast(null); }}><Text style={styles.activityToastClose}>×</Text></Pressable>
      </Pressable> : null}
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView ref={portalScrollRef} contentContainerStyle={[styles.content, { paddingBottom: 30 + insets.bottom }]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Animated.View style={{ opacity: pageMotion, transform: [{ translateY: pageMotion.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }], gap: 14 }}>
            {renderPage()}
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
      <SafeAreaView edges={["bottom"]} style={[styles.bottomSafe, darkMode && { backgroundColor: darkColors.surface, borderTopColor: darkColors.line }]}>
        <View style={styles.bottomBar}>{tabItems.map(item => <Pressable key={item.key} onPress={() => { setPage(item.key); setNotice(""); if (item.key === "reports") void refreshPortal(); }} style={styles.tabItem}><Text style={[styles.tabIcon, page === item.key && styles.tabIconActive]}>{item.icon}</Text><Text style={[styles.tabLabel, page === item.key && styles.tabLabelActive]} numberOfLines={1}>{item.label}</Text>{page === item.key && <View style={styles.tabIndicator} />}</Pressable>)}</View>
      </SafeAreaView>
    </SafeAreaView>
    </ThemeContext.Provider>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 }, loadingScreen: { flex: 1, backgroundColor: C.bg, alignItems: "center", justifyContent: "center", gap: 12 }, loadingText: { color: C.muted, fontSize: 14 },
  landingSafe: { flex: 1 }, landingContent: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 22, gap: 18 }, landingHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 52 }, landingBrand: { flexDirection: "row", alignItems: "center", gap: 10 }, landingBrandMark: { width: 43, height: 43, borderRadius: 15, backgroundColor: C.green, alignItems: "center", justifyContent: "center" }, landingBrandMarkText: { color: C.white, fontWeight: "900", fontSize: 24 }, landingBrandName: { fontWeight: "900", fontSize: 16, letterSpacing: -0.2 }, landingBrandSub: { fontSize: 10, marginTop: 1 }, landingToggles: { flexDirection: "row", gap: 8 }, landingToggle: { minHeight: 38, paddingHorizontal: 12, borderRadius: 13, borderWidth: 1, alignItems: "center", justifyContent: "center" }, landingToggleText: { fontWeight: "800", fontSize: 11 }, landingThemeToggle: { width: 40, height: 38, borderRadius: 13, borderWidth: 1, alignItems: "center", justifyContent: "center" }, landingThemeIcon: { color: C.green, fontSize: 20, fontWeight: "800" },
  landingHero: { minHeight: 340, borderRadius: 28, padding: 23, overflow: "hidden", justifyContent: "center" }, landingOrbOne: { position: "absolute", width: 210, height: 210, borderRadius: 105, right: -65, top: -72, backgroundColor: "rgba(255,255,255,0.08)" }, landingOrbTwo: { position: "absolute", width: 155, height: 155, borderRadius: 78, right: 8, bottom: -85, backgroundColor: "rgba(255,255,255,0.08)" }, landingOrbThree: { position: "absolute", width: 48, height: 48, borderRadius: 24, right: 28, top: 104, backgroundColor: "rgba(245,186,91,0.9)" }, landingEyebrowPill: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", backgroundColor: "rgba(255,255,255,0.14)", borderRadius: 30, paddingHorizontal: 10, paddingVertical: 7, gap: 6 }, landingEyebrowDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: "#ffd27b" }, landingEyebrow: { color: "#e4fff5", fontWeight: "900", fontSize: 9, letterSpacing: 0.8 }, landingTitle: { color: C.white, fontSize: 39, lineHeight: 47, fontWeight: "900", letterSpacing: -0.8, marginTop: 17 }, landingCopy: { color: "#e1f2ed", fontSize: 13, lineHeight: 20, maxWidth: 285, marginTop: 10 }, landingPills: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 21, paddingRight: 48 }, landingPill: { color: C.white, backgroundColor: "rgba(255,255,255,0.15)", paddingHorizontal: 10, paddingVertical: 7, borderRadius: 20, overflow: "hidden", fontSize: 9, fontWeight: "800" }, landingIllustration: { position: "absolute", right: 16, bottom: 2 }, landingIllustrationEmoji: { fontSize: 54 }, landingIllustrationDot: { position: "absolute", width: 11, height: 11, borderRadius: 6, backgroundColor: "#f5a66b", right: -1, top: 7 },
  landingQuoteCard: { minHeight: 94, borderRadius: 20, borderWidth: 1, paddingVertical: 15, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", gap: 12, overflow: "hidden" }, landingQuoteMark: { width: 42, height: 42, borderRadius: 15, backgroundColor: "#f2b94b", alignItems: "center", justifyContent: "center" }, landingQuoteMarkText: { color: "#563b16", fontSize: 34, lineHeight: 40, fontWeight: "900" }, landingQuoteCopy: { flex: 1 }, landingQuoteText: { fontSize: 13, lineHeight: 19, fontWeight: "800" }, landingQuoteBy: { fontSize: 10, marginTop: 4 }, landingQuoteAccent: { width: 5, alignSelf: "stretch", borderRadius: 4, marginVertical: 1 }, landingActions: { gap: 10, marginTop: 1 }, landingPrimaryButton: { minHeight: 55, borderRadius: 17, backgroundColor: C.green, alignItems: "center", justifyContent: "center", shadowColor: C.green, shadowOpacity: 0.2, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 3 }, landingPrimaryText: { color: C.white, fontSize: 15, fontWeight: "900" }, landingSecondaryButton: { minHeight: 53, borderRadius: 17, borderWidth: 1, alignItems: "center", justifyContent: "center" }, landingSecondaryText: { fontSize: 14, fontWeight: "800" }, landingFoot: { textAlign: "center", fontSize: 10, fontWeight: "700", marginTop: 0 }, landingFootSpark: { color: "#f0a24e" }, authBackHome: { paddingVertical: 8, alignItems: "center" }, authThemeToggle: { width: 36, height: 36, borderRadius: 12, backgroundColor: C.pale, alignItems: "center", justifyContent: "center" },
  activityToast: { marginHorizontal: 13, marginVertical: 8, padding: 13, borderRadius: 18, borderWidth: 1, borderColor: "#a8d8c8", backgroundColor: C.white, flexDirection: "row", alignItems: "center", gap: 11, shadowColor: "#17352f", shadowOpacity: 0.16, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 6 }, activityToastIcon: { width: 40, height: 40, borderRadius: 14, backgroundColor: "#fff2df", alignItems: "center", justifyContent: "center" }, activityToastIconText: { color: "#df873d", fontSize: 18, fontWeight: "900" }, activityToastCopy: { flex: 1 }, activityToastEyebrow: { color: "#df873d", fontSize: 8, fontWeight: "900", letterSpacing: 1.1 }, activityToastTitle: { color: C.greenDark, fontSize: 13, fontWeight: "900", marginTop: 3 }, activityToastBody: { color: C.muted, fontSize: 11, lineHeight: 15, marginTop: 2 }, activityToastClose: { color: C.muted, fontSize: 22, paddingHorizontal: 2 },
  notificationBell: { width: 35, height: 35, borderRadius: 11, backgroundColor: C.pale, alignItems: "center", justifyContent: "center", position: "relative" }, notificationBellText: { color: C.green, fontSize: 19, fontWeight: "900" }, notificationBadge: { position: "absolute", right: -5, top: -5, minWidth: 16, height: 16, borderRadius: 8, paddingHorizontal: 3, backgroundColor: C.red, alignItems: "center", justifyContent: "center" }, notificationBadgeText: { color: C.white, fontSize: 8, fontWeight: "900" }, notificationHeader: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", marginBottom: 4 }, markAllButton: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: 12, backgroundColor: C.pale }, markAllText: { color: C.green, fontSize: 10, fontWeight: "800" }, notificationCard: { flexDirection: "row", alignItems: "flex-start", gap: 11, padding: 14, borderRadius: 18, borderWidth: 1, borderColor: C.line, backgroundColor: C.white }, notificationCardUnread: { borderColor: "#a7dcca", backgroundColor: "#f0faf5" }, notificationIcon: { width: 37, height: 37, borderRadius: 13, backgroundColor: C.pale, alignItems: "center", justifyContent: "center" }, notificationIconText: { color: C.green, fontSize: 17, fontWeight: "900" }, notificationCopy: { flex: 1 }, notificationTitleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }, notificationTitle: { color: C.ink, fontSize: 12, fontWeight: "800", flex: 1 }, notificationUnreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.green }, notificationBody: { color: C.muted, fontSize: 11, lineHeight: 16, marginTop: 4 }, notificationDate: { color: C.muted, fontSize: 9, marginTop: 7 },
  authSafe: { flex: 1, backgroundColor: C.bg }, authScroll: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 24, paddingBottom: 30, justifyContent: "center" },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 35 }, brandMark: { width: 48, height: 48, borderRadius: 16, backgroundColor: C.green, alignItems: "center", justifyContent: "center" }, brandMarkText: { color: C.white, fontSize: 27, fontWeight: "900" }, brandName: { color: C.ink, fontSize: 19, fontWeight: "800" }, brandSub: { color: C.muted, fontSize: 12, marginTop: 1 }, langButton: { marginLeft: "auto", padding: 10 }, langButtonText: { color: C.green, fontWeight: "700" },
  authHero: { marginBottom: 20 }, eyebrow: { alignSelf: "flex-start", backgroundColor: C.pale, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 20, marginBottom: 13 }, eyebrowText: { color: C.green, fontSize: 10, fontWeight: "800", letterSpacing: 1 }, authTitle: { color: C.ink, fontSize: 32, fontWeight: "800", letterSpacing: -0.8 }, authIntro: { color: C.muted, fontSize: 14, lineHeight: 21, marginTop: 8 },
  authCard: { backgroundColor: C.white, borderRadius: 24, borderWidth: 1, borderColor: C.line, padding: 20, shadowColor: "#193b31", shadowOpacity: 0.05, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 2 }, authTabs: { flexDirection: "row", padding: 4, backgroundColor: "#f0f5f2", borderRadius: 14, marginBottom: 18 }, authTab: { flex: 1, borderRadius: 11, paddingVertical: 11, alignItems: "center" }, authTabActive: { backgroundColor: C.white, shadowColor: "#13352b", shadowOpacity: 0.08, shadowRadius: 8, elevation: 1 }, authTabText: { color: C.muted, fontSize: 13, fontWeight: "700" }, authTabTextActive: { color: C.green }, methodSwitch: { flexDirection: "row", gap: 8, marginBottom: 12 }, authFootnote: { color: C.muted, fontSize: 11, lineHeight: 16, marginTop: 16, textAlign: "center" }, authFooter: { textAlign: "center", color: C.muted, fontSize: 11, marginTop: 24 },
  fieldWrap: { marginBottom: 15 }, fieldLabel: { color: C.ink, fontWeight: "700", fontSize: 12, marginBottom: 7 }, input: { borderWidth: 1, borderColor: C.line, backgroundColor: "#fbfcfb", borderRadius: 13, paddingHorizontal: 14, minHeight: 49, color: C.ink, fontSize: 14 }, inputMultiline: { minHeight: 112, paddingTop: 12 }, passwordHint: { color: C.muted, fontSize: 11, marginTop: -10, marginBottom: 14 },
  button: { backgroundColor: C.green, borderRadius: 14, minHeight: 50, paddingHorizontal: 16, alignItems: "center", justifyContent: "center", marginTop: 4 }, buttonSecondary: { backgroundColor: C.pale, borderWidth: 1, borderColor: "#d1e9df" }, buttonSmall: { minHeight: 39, borderRadius: 12, paddingHorizontal: 13, marginTop: 0 }, buttonPressed: { opacity: 0.72 }, buttonText: { color: C.white, fontWeight: "800", fontSize: 14 }, buttonSecondaryText: { color: C.green }, buttonSmallText: { fontSize: 12 }, textButton: { padding: 13, alignItems: "center" }, textButtonText: { color: C.green, fontSize: 13, fontWeight: "700" }, inlineNotice: { color: C.greenDark, fontSize: 12, lineHeight: 18, marginVertical: 10 },
  chip: { paddingVertical: 9, paddingHorizontal: 13, borderRadius: 99, backgroundColor: "#f2f6f4", borderWidth: 1, borderColor: C.line }, chipSelected: { backgroundColor: C.pale, borderColor: "#a8d8c8" }, chipText: { color: C.muted, fontSize: 12, fontWeight: "700" }, chipTextSelected: { color: C.green },
  appSafe: { flex: 1, backgroundColor: C.bg }, topBar: { paddingHorizontal: 18, paddingVertical: 11, minHeight: 65, backgroundColor: C.white, borderBottomWidth: 1, borderBottomColor: C.line, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, topBrand: { flexDirection: "row", alignItems: "center", gap: 10 }, topBrandMark: { width: 38, height: 38, borderRadius: 13, backgroundColor: C.green, alignItems: "center", justifyContent: "center" }, topBrandMarkText: { color: C.white, fontSize: 21, fontWeight: "900" }, topBrandName: { color: C.ink, fontSize: 15, fontWeight: "800" }, topBrandSub: { color: C.muted, fontSize: 10, marginTop: 1 }, topActions: { flexDirection: "row", alignItems: "center", gap: 8 }, topLang: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: 10, backgroundColor: C.pale }, topLangText: { color: C.green, fontWeight: "700", fontSize: 11 }, topRefresh: { width: 35, height: 35, borderRadius: 11, backgroundColor: "#f3f7f5", alignItems: "center", justifyContent: "center" }, topRefreshText: { fontSize: 20, color: C.green },
  content: { padding: 17, gap: 14 }, noticeBanner: { backgroundColor: "#e5f4ef", paddingVertical: 10, paddingHorizontal: 16, flexDirection: "row", justifyContent: "space-between", alignItems: "center" }, noticeBannerText: { color: C.greenDark, fontSize: 12, flex: 1 }, noticeClose: { color: C.green, fontSize: 20, paddingHorizontal: 4 },
  welcomeCard: { backgroundColor: "#e5f4ef", borderRadius: 23, minHeight: 200, overflow: "hidden", padding: 21, justifyContent: "center" }, welcomeIcon: { width: 34, height: 34, borderRadius: 12, backgroundColor: C.white, alignItems: "center", justifyContent: "center", marginBottom: 10 }, welcomeIconText: { color: "#e28b3b", fontSize: 18 }, welcomeEyebrow: { color: "#e28b3b", fontSize: 9, fontWeight: "900", letterSpacing: 1.2 }, welcomeTitle: { color: C.greenDark, fontSize: 27, lineHeight: 34, fontWeight: "900", maxWidth: "78%", marginTop: 5 }, welcomeCopy: { color: "#536b62", maxWidth: "78%", lineHeight: 18, fontSize: 12, marginTop: 7 }, welcomeHills: { position: "absolute", right: -4, bottom: -1, width: 114, height: 96 }, hillOne: { position: "absolute", right: -7, bottom: -17, width: 102, height: 85, borderTopLeftRadius: 80, backgroundColor: "#b6dfcf", transform: [{ rotate: "-20deg" }] }, hillTwo: { position: "absolute", right: 38, bottom: -28, width: 84, height: 74, borderTopLeftRadius: 75, backgroundColor: "#92cbb5", transform: [{ rotate: "18deg" }] }, civicImageCard: { borderRadius: 18, overflow: "hidden", backgroundColor: C.white, borderWidth: 1, borderColor: C.line, shadowColor: "#17352f", shadowOpacity: 0.09, shadowRadius: 12, shadowOffset: { width: 0, height: 5 }, elevation: 2 }, civicImage: { width: "100%", aspectRatio: 1672 / 960 },
  sectionHead: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", marginTop: 7, marginBottom: 1 }, sectionEyebrow: { color: "#df873d", fontSize: 9, fontWeight: "900", letterSpacing: 1.2, marginBottom: 4 }, sectionTitle: { color: C.greenDark, fontSize: 18, fontWeight: "900" }, linkText: { color: C.green, fontSize: 12, fontWeight: "700", padding: 6 }, refreshText: { color: C.green, fontSize: 21, padding: 5 },
  statsRow: { flexDirection: "row", gap: 9 }, statCard: { backgroundColor: C.white, borderWidth: 1, borderColor: C.line, borderRadius: 17, flex: 1, padding: 12, minHeight: 113 }, statCardFirst: { backgroundColor: "#fbfefd" }, statIcon: { width: 28, height: 28, borderRadius: 9, alignItems: "center", justifyContent: "center" }, statNumber: { color: C.ink, fontSize: 24, fontWeight: "800", marginTop: 6 }, statLabel: { color: C.muted, fontSize: 10, lineHeight: 13, marginTop: 2 }, reportSummaryRow: { flexDirection: "row", gap: 9 }, reportSummaryCard: { flex: 1, minHeight: 104, padding: 12, borderRadius: 17, justifyContent: "center" }, reportSummaryIcon: { fontSize: 17, fontWeight: "900" }, reportSummaryValue: { fontSize: 25, fontWeight: "900", marginTop: 3 }, reportSummaryLabel: { color: "#63766f", fontSize: 9, fontWeight: "800", marginTop: 1 },
  emptyCard: { backgroundColor: C.white, borderWidth: 1, borderColor: C.line, borderRadius: 19, padding: 23, alignItems: "center", marginVertical: 2 }, emptyIcon: { fontSize: 27, color: C.green, marginBottom: 5 }, emptyTitle: { color: C.ink, fontSize: 15, fontWeight: "800", textAlign: "center" }, emptyCopy: { color: C.muted, fontSize: 12, lineHeight: 18, textAlign: "center", marginTop: 5, marginBottom: 12 }, tipCard: { borderRadius: 17, backgroundColor: "#fff7e9", padding: 15, flexDirection: "row", gap: 12, marginTop: 3 }, tipIcon: { fontSize: 20 }, tipCopy: { flex: 1 }, tipTitle: { color: C.ink, fontWeight: "800", fontSize: 12 }, tipText: { color: C.muted, fontSize: 11, lineHeight: 16, marginTop: 3 },
  pageIntro: { marginBottom: 4 }, pageIntroEyebrow: { color: "#df873d", fontWeight: "900", fontSize: 9, letterSpacing: 1.2, marginBottom: 6 }, pageIntroTitle: { color: C.greenDark, fontWeight: "900", fontSize: 27, letterSpacing: -0.5 }, pageIntroCopy: { color: C.muted, fontSize: 12, lineHeight: 18, marginTop: 5 }, formCard: { backgroundColor: C.white, borderWidth: 1, borderColor: C.line, padding: 16, borderRadius: 20 }, categoryGrid: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginBottom: 15 }, inlineActions: { flexDirection: "row", gap: 8, marginBottom: 8 }, coordinateText: { color: C.greenDark, fontSize: 11, marginBottom: 15 }, formSectionHead: { flexDirection: "row", alignItems: "center", gap: 10, marginVertical: 13 }, formSectionNumber: { width: 33, height: 33, borderRadius: 11, backgroundColor: C.pale, alignItems: "center", justifyContent: "center" }, formSectionNumberText: { color: C.green, fontSize: 11, fontWeight: "900" }, formSectionTitle: { color: C.ink, fontSize: 13, fontWeight: "800" }, formSectionHint: { color: C.muted, fontSize: 10, marginTop: 3 }, photoRow: { flexDirection: "row", gap: 9, marginBottom: 16 }, photoPreviewWrap: { position: "relative" }, photoPreview: { width: 76, height: 76, borderRadius: 12 }, removePhoto: { position: "absolute", top: -6, right: -6, backgroundColor: C.red, width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center" }, removePhotoText: { color: C.white, fontWeight: "800", fontSize: 16, lineHeight: 20 }, addPhoto: { width: 88, height: 76, borderRadius: 12, borderWidth: 1, borderStyle: "dashed", borderColor: "#a7cfc0", backgroundColor: "#f7fbf9", alignItems: "center", justifyContent: "center" }, addPhotoIcon: { color: C.green, fontSize: 20 }, addPhotoText: { color: C.green, fontSize: 9, fontWeight: "700", marginTop: 3 }, privacyNote: { color: C.muted, fontSize: 10, textAlign: "center", marginTop: 12 },
  filterScroll: { flexGrow: 0 }, filterRow: { gap: 7, paddingRight: 10 }, reportFilterChip: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 9, paddingHorizontal: 12, borderRadius: 99, borderWidth: 1 }, reportFilterDot: { width: 7, height: 7, borderRadius: 4 }, reportFilterText: { fontSize: 11, fontWeight: "800" }, reportCard: { backgroundColor: C.white, borderWidth: 1, borderTopWidth: 4, borderColor: C.line, borderRadius: 19, overflow: "hidden", marginBottom: 2 }, reportCardMapSelected: { borderColor: "#168751", shadowColor: "#168751", shadowOpacity: 0.2, shadowRadius: 10, elevation: 4 }, reportImage: { height: 165, width: "100%" }, reportImagePlaceholder: { height: 82, backgroundColor: "#edf6f2", alignItems: "center", justifyContent: "center" }, reportImageIcon: { color: C.green, fontSize: 23 }, reportImagePlaceholderText: { color: "#77a596", fontWeight: "800", fontSize: 8, letterSpacing: 1.2, marginTop: 3 }, reportCardBody: { padding: 14 }, reportMetaRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, reportCode: { color: C.green, fontSize: 10, fontWeight: "800", letterSpacing: 0.4 }, statusPill: { borderRadius: 99, paddingHorizontal: 9, paddingVertical: 5 }, statusText: { fontWeight: "800", fontSize: 9, textTransform: "capitalize" }, reportTitle: { color: C.ink, fontSize: 16, fontWeight: "800", marginTop: 9 }, reportDescription: { color: "#62746e", fontSize: 12, lineHeight: 18, marginTop: 5 }, reportTimeline: { flexDirection: "row", alignItems: "flex-start", marginTop: 14, marginBottom: 5 }, timelineStep: { width: 59, alignItems: "center" }, timelineDot: { width: 11, height: 11, borderRadius: 6, backgroundColor: "#d8e2dd", borderWidth: 2, borderColor: "#d8e2dd" }, timelineDotComplete: { backgroundColor: "#25a56f", borderColor: "#25a56f" }, timelineDotCurrent: { width: 15, height: 15, borderRadius: 8, borderWidth: 3, borderColor: "#b7e8cf", backgroundColor: "#168751" }, timelineDotRejected: { backgroundColor: "#c34c45", borderColor: "#f4c8c4" }, timelineLabel: { color: "#9aa9a3", fontSize: 8, fontWeight: "700", marginTop: 5, textAlign: "center" }, timelineLabelComplete: { color: "#168751", fontWeight: "900" }, timelineLabelRejected: { color: "#c34c45", fontWeight: "900" }, timelineConnector: { flex: 1, borderTopWidth: 2, borderStyle: "dotted", borderTopColor: "#d8e2dd", marginTop: 5 }, timelineConnectorComplete: { borderTopColor: "#25a56f" }, timelineConnectorRejected: { borderTopColor: "#c34c45" }, reportLocation: { color: C.muted, fontSize: 10, marginTop: 9 }, reportFooter: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 11, paddingTop: 10, borderTopWidth: 1, borderTopColor: "#edf1ef" }, reportDate: { color: C.muted, fontSize: 10 }, commentToggle: { color: C.green, fontSize: 11, fontWeight: "700" }, commentsBox: { marginTop: 11, paddingTop: 11, borderTopWidth: 1, borderTopColor: C.line }, commentItem: { backgroundColor: "#f6f9f7", borderRadius: 11, padding: 9, marginBottom: 7 }, commentAuthor: { color: C.ink, fontWeight: "800", fontSize: 10 }, commentText: { color: "#53665f", fontSize: 11, lineHeight: 16, marginTop: 3 }, commentDate: { color: C.muted, fontSize: 9, marginTop: 4 }, emptyComments: { color: C.muted, fontSize: 11, marginBottom: 8 }, commentComposer: { flexDirection: "row", alignItems: "center", gap: 7, marginTop: 4 }, commentInput: { flex: 1, minHeight: 40, borderRadius: 12, borderWidth: 1, borderColor: C.line, paddingHorizontal: 11, color: C.ink, fontSize: 11 }, sendComment: { width: 37, height: 37, backgroundColor: C.green, borderRadius: 12, alignItems: "center", justifyContent: "center" }, sendCommentText: { color: C.white, fontWeight: "900", fontSize: 18 },
  nearbyControls: { backgroundColor: C.white, borderWidth: 1, borderColor: C.line, borderRadius: 17, padding: 13 }, nearbyControlHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }, chipRow: { flexDirection: "row", gap: 7 }, mapShell: { height: 230, borderRadius: 18, overflow: "hidden", backgroundColor: "#e7f0ec", borderWidth: 1, borderColor: C.line }, mapView: { flex: 1, backgroundColor: "#e7f0ec" }, nearbyResultHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 3 },
  profileHero: { backgroundColor: C.white, borderWidth: 1, borderColor: C.line, borderRadius: 18, padding: 15, flexDirection: "row", alignItems: "center", gap: 12 }, avatarLarge: { width: 54, height: 54, borderRadius: 19, backgroundColor: C.pale, alignItems: "center", justifyContent: "center", overflow: "hidden" }, avatarImage: { width: "100%", height: "100%" }, avatarText: { color: C.green, fontWeight: "900", fontSize: 22 }, profileHeroCopy: { flex: 1 }, profileHeroName: { color: C.ink, fontWeight: "800", fontSize: 14 }, profileHeroRole: { color: C.muted, fontSize: 11, marginTop: 4 }, profileActionCard: { backgroundColor: C.white, borderWidth: 1, borderColor: C.line, padding: 16, borderRadius: 18, gap: 8 }, profileActionTitle: { color: C.ink, fontSize: 15, fontWeight: "800" }, profileActionCopy: { color: C.muted, fontSize: 11, lineHeight: 17 },
  leaderRow: { backgroundColor: C.white, borderWidth: 1, borderColor: C.line, borderRadius: 16, padding: 12, flexDirection: "row", alignItems: "center", gap: 11 }, leaderRowCurrent: { borderColor: "#8bc8b2", backgroundColor: "#f0faf5" }, leaderRank: { width: 35, height: 35, borderRadius: 12, backgroundColor: "#f1f5f3", alignItems: "center", justifyContent: "center" }, leaderRankTop: { backgroundColor: C.pale }, leaderRankText: { color: C.muted, fontWeight: "900" }, leaderRankTextTop: { color: C.green }, leaderNameWrap: { flex: 1 }, leaderName: { color: C.ink, fontSize: 12, fontWeight: "800" }, leaderMeta: { color: C.muted, fontSize: 10, marginTop: 3 }, leaderPoints: { alignItems: "flex-end" }, leaderPointsNumber: { color: C.green, fontWeight: "900", fontSize: 16 }, leaderPointsLabel: { color: C.muted, fontSize: 9 },
  bottomSafe: { backgroundColor: C.white, borderTopWidth: 1, borderTopColor: C.line }, bottomBar: { minHeight: 57, flexDirection: "row", justifyContent: "space-around", paddingTop: 6 }, tabItem: { flex: 1, alignItems: "center", justifyContent: "center", position: "relative", paddingHorizontal: 2 }, tabIcon: { color: "#92a29c", fontSize: 19, lineHeight: 22 }, tabIconActive: { color: C.green, fontWeight: "900" }, tabLabel: { color: C.muted, fontSize: 8, fontWeight: "600", marginTop: 1 }, tabLabelActive: { color: C.green, fontWeight: "800" }, tabIndicator: { position: "absolute", top: -6, height: 2, width: 22, borderRadius: 2, backgroundColor: C.green }
});
