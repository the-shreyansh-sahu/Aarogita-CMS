import { useEffect, useState } from "react";
import {
  Alert,
  Linking,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { BRAND_CONFIG, patientSchema } from "@aarogita/shared";
import { mobileSupabase } from "../lib/supabase";

/**
 * Native Patient Google Sign-In + Manual Profile Completion.
 * No SMS or custom SMTP required.
 */
export default function OnboardingScreen() {
  const [user, setUser] = useState<{ id: string; email?: string; name?: string } | null>(null);
  const [patientDone, setPatientDone] = useState(false);

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [dob, setDob] = useState("1995-01-01");
  const [gender, setGender] = useState<"male" | "female" | "other">("male");
  const [allergies, setAllergies] = useState("");
  const [clinicalConsent, setClinicalConsent] = useState(true);
  const [whatsappConsent, setWhatsappConsent] = useState(false);

  const checkSession = async () => {
    const {
      data: { user: u },
    } = await mobileSupabase.auth.getUser();
    if (!u) {
      setUser(null);
      return;
    }
    const name = (u.user_metadata?.full_name as string) ?? "";
    setUser({ id: u.id, email: u.email, name });
    setFullName((p) => p || name);

    const { data: pat } = await mobileSupabase
      .from("patients")
      .select("id")
      .eq("auth_user_id", u.id)
      .maybeSingle();
    setPatientDone(Boolean(pat));
  };

  useEffect(() => {
    void checkSession();
  }, []);

  const signInWithGoogle = async () => {
    const { data, error } = await mobileSupabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: "aarogita://auth/callback",
        skipBrowserRedirect: true,
      },
    });
    if (error) return Alert.alert("Error", error.message);
    if (data?.url) {
      await Linking.openURL(data.url);
    }
  };

  const saveProfile = async () => {
    if (!user) return;
    const parsed = patientSchema.safeParse({
      full_name: fullName,
      phone,
      email: user.email ?? "",
      dob,
      gender,
      allergies,
      clinical_care_consent: clinicalConsent,
      whatsapp_comms_consent: whatsappConsent,
    });
    if (!parsed.success) {
      return Alert.alert("Check details", parsed.error.issues[0]?.message ?? "Invalid input");
    }

    const { data: created, error } = await mobileSupabase
      .from("patients")
      .insert({
        auth_user_id: user.id,
        full_name: parsed.data.full_name,
        phone: parsed.data.phone,
        email: user.email ?? null,
        dob: parsed.data.dob,
        gender: parsed.data.gender,
        allergies: parsed.data.allergies || null,
      })
      .select("id")
      .single();

    if (error || !created) {
      return Alert.alert("Could not save", error?.message ?? "Please try again");
    }

    await mobileSupabase.from("patient_consents").insert({
      patient_id: created.id,
      clinical_care: parsed.data.clinical_care_consent,
      whatsapp_comms: parsed.data.whatsapp_comms_consent,
      captured_via: "google_mobile",
      captured_by: user.id,
      notes: "Completed onboarding in Aarogita mobile app.",
    });

    setPatientDone(true);
    Alert.alert("Welcome to Aarogita", "Your patient profile is ready.");
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.card}>
          <Text style={styles.brand}>{BRAND_CONFIG.name.toUpperCase()}</Text>
          {!user ? (
            <>
              <Text style={styles.title}>Your care, calmly connected.</Text>
              <Text style={styles.sub}>
                Sign in with Google to book visits, track package credits, and access your
                Treatment Suggested PDFs and GST invoices.
              </Text>
              <Pressable style={styles.btn} onPress={() => void signInWithGoogle()}>
                <Text style={styles.btnText}>Continue with Google</Text>
              </Pressable>
            </>
          ) : !patientDone ? (
            <>
              <Text style={styles.title}>Complete your details</Text>
              <Text style={styles.sub}>Signed in as {user.email}</Text>

              <TextInput
                style={styles.input}
                placeholder="Full Name"
                value={fullName}
                onChangeText={setFullName}
              />
              <TextInput
                style={styles.input}
                placeholder="Mobile (+91 98XXXXXXXX)"
                keyboardType="phone-pad"
                value={phone}
                onChangeText={setPhone}
              />
              <TextInput
                style={styles.input}
                placeholder="DOB (YYYY-MM-DD, 18+)"
                value={dob}
                onChangeText={setDob}
              />
              <TextInput
                style={styles.input}
                placeholder="Known Allergies (optional)"
                value={allergies}
                onChangeText={setAllergies}
              />

              <View style={styles.toggleRow}>
                <Text style={styles.toggleLabel}>Clinical Care Consent (Required)</Text>
                <Switch value={clinicalConsent} onValueChange={setClinicalConsent} />
              </View>
              <View style={styles.toggleRow}>
                <Text style={styles.toggleLabel}>WhatsApp & Reminders (Optional)</Text>
                <Switch value={whatsappConsent} onValueChange={setWhatsappConsent} />
              </View>

              <Pressable style={styles.btn} onPress={() => void saveProfile()}>
                <Text style={styles.btnText}>Save & Continue</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text style={styles.title}>Welcome back</Text>
              <Text style={styles.sub}>Your Aarogita patient profile is linked and active.</Text>
              <Pressable
                style={[styles.btn, styles.outlineBtn]}
                onPress={async () => {
                  await mobileSupabase.auth.signOut();
                  setUser(null);
                  setPatientDone(false);
                }}
              >
                <Text style={styles.outlineText}>Sign Out</Text>
              </Pressable>
            </>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#ECEEE9" },
  scroll: { flexGrow: 1, justifyContent: "center", padding: 20 },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    padding: 24,
    borderWidth: 1,
    borderColor: "#E4E7E2",
  },
  brand: { fontSize: 13, fontWeight: "700", letterSpacing: 2, color: "#0C4452", marginBottom: 14 },
  title: { fontSize: 26, fontWeight: "700", color: "#141A19" },
  sub: { fontSize: 14, color: "#46504E", marginTop: 6, marginBottom: 18, lineHeight: 20 },
  input: {
    borderWidth: 1,
    borderColor: "#E4E7E2",
    borderRadius: 12,
    padding: 13,
    fontSize: 15,
    marginBottom: 12,
  },
  toggleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 8,
  },
  toggleLabel: { fontSize: 13, color: "#141A19", flex: 1, paddingRight: 10 },
  btn: {
    backgroundColor: "#0C4452",
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: 12,
  },
  btnText: { color: "#FFFFFF", fontWeight: "600", fontSize: 15 },
  outlineBtn: { backgroundColor: "transparent", borderWidth: 1, borderColor: "#E4E7E2" },
  outlineText: { color: "#141A19", fontWeight: "600", fontSize: 15 },
});
