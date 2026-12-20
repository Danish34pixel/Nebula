import React, { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Image,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as ImagePicker from "expo-image-picker";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { apiUrl, postForm } from "../../config/api";
import LegalConsent from "../../components/LegalConsent";

// Registry of rendered fields (key -> View ref) used to scroll to the first error.
const fieldRefs = {};
const ERROR_ORDER = [
  "medicalName",
  "ownerName",
  "address",
  "email",
  "contactNo",
  "drugLicenseNo",
  "drugLicenseImage",
  "password",
];

const InputField = ({
  fieldKey,
  error,
  icon,
  label,
  value,
  onChangeText,
  placeholder,
  secureTextEntry,
  keyboardType,
  showEye,
  onToggleEye,
}) => (
  <View
    style={styles.inputGroup}
    ref={(r) => {
      if (fieldKey) fieldRefs[fieldKey] = r;
    }}
  >
    <View style={styles.labelRow}>
      <Feather name={icon} size={16} color="#0891b2" style={styles.labelIcon} />
      <Text style={styles.label}>{label}</Text>
    </View>
    <View style={[styles.inputWrapper, error && styles.inputWrapperError]}>
      <TextInput
        style={[styles.input, showEye !== undefined && { paddingRight: 50 }]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#94a3b8"
        secureTextEntry={secureTextEntry}
        keyboardType={keyboardType}
        autoCapitalize="none"
      />
      {showEye !== undefined && (
        <TouchableOpacity style={styles.eyeBtn} onPress={onToggleEye}>
          <Feather
            name={secureTextEntry ? "eye" : "eye-off"}
            size={20}
            color="#64748b"
          />
        </TouchableOpacity>
      )}
    </View>
    {error ? <Text style={styles.fieldError}>{error}</Text> : null}
  </View>
);

export default function MedicalSignup() {
  const router = useRouter();
  const [form, setForm] = useState({
    medicalName: "",
    ownerName: "",
    address: "",
    email: "",
    contactNo: "",
    drugLicenseNo: "",
    password: "",
  });
  const [licenseImage, setLicenseImage] = useState(null);
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState("");
  const [agreed, setAgreed] = useState(false);
  const scrollRef = useRef(null);

  // Scroll to the first field that has an error.
  useEffect(() => {
    const key = ERROR_ORDER.find((k) => errors[k] && fieldRefs[k]);
    if (!key) return undefined;
    const t = setTimeout(() => {
      const node = fieldRefs[key];
      const inner = scrollRef.current?.getInnerViewRef?.();
      if (!node || !inner) return;
      node.measureLayout(
        inner,
        (_x, y) => scrollRef.current?.scrollTo({ y: Math.max(0, y - 24), animated: true }),
        () => {}
      );
    }, 60);
    return () => clearTimeout(t);
  }, [errors]);

  const setField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: undefined }));
    if (submitError) setSubmitError("");
  };

  const validate = () => {
    const e = {};
    const t = (v) => String(v || "").trim();
    if (t(form.medicalName).length < 2) e.medicalName = t(form.medicalName) ? "Store name is too short" : "Store name is required";
    if (t(form.ownerName).length < 2) e.ownerName = t(form.ownerName) ? "Owner name is too short" : "Owner name is required";
    if (t(form.address).length < 5) e.address = t(form.address) ? "Enter the complete address" : "Address is required";
    if (!t(form.email)) e.email = "Email is required";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t(form.email))) e.email = "Enter a valid email address";
    const phoneLen = t(form.contactNo).length;
    if (!phoneLen) e.contactNo = "Contact number is required";
    else if (phoneLen < 7 || phoneLen > 20) e.contactNo = "Enter a valid phone number (7-20 characters)";
    const lic = t(form.drugLicenseNo).length;
    if (!lic) e.drugLicenseNo = "Drug license number is required";
    else if (lic < 4) e.drugLicenseNo = "Enter a valid drug license number";
    if (!licenseImage) e.drugLicenseImage = "Drug license image is required";
    if (!form.password) e.password = "Password is required";
    else if (form.password.length < 8) e.password = "Password must be at least 8 characters";
    return e;
  };

  const pickImage = async () => {
    // Android uses the system photo picker (no storage permission needed).
    const status =
      Platform.OS === "android"
        ? "granted"
        : (await ImagePicker.requestMediaLibraryPermissionsAsync()).status;
    if (status !== "granted") {
      Alert.alert(
        "Permission Required",
        "We need camera roll access to upload your license.",
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: "images",
      allowsEditing: true,
      quality: 0.8,
    });

    if (!result.canceled) {
      setLicenseImage(result.assets[0]);
      setErrors((prev) => ({ ...prev, drugLicenseImage: undefined }));
    }
  };

  const handleSubmit = async () => {
    setSubmitError("");
    if (!agreed) { setSubmitError("Please accept the Terms & Privacy Policy to continue."); return; }
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setIsLoading(true);
    try {
      const formData = new FormData();

      // Append text fields
      Object.entries(form).forEach(([key, value]) => {
        formData.append(key, value);
      });

      // Append image
      if (licenseImage) {
        const uri = licenseImage.uri;
        let name = uri.split("/").pop();

        if (Platform.OS === "web") {
          const response = await fetch(uri);
          const blob = await response.blob();

          // Expo ImagePicker blob URIs on web lack extensions. Backend multer requires it.
          if (!name.includes(".")) {
            const mimeExt = (blob.type || "image/jpeg").split("/")[1];
            name = `upload.${mimeExt === "jpeg" ? "jpg" : mimeExt}`;
          }

          formData.append("drugLicenseImage", blob, name);
        } else {
          const match = /\.(\w+)$/.exec(name);
          const type = match ? `image/${match[1]}` : "image/jpeg";

          formData.append("drugLicenseImage", {
            uri: Platform.OS === "android" ? uri : uri.replace("file://", ""),
            name: name.includes(".") ? name : `${name}.jpg`,
            type,
          });
        }
      }

      const res = await postForm("/api/auth/signup", formData);

      if (res.success) {
        Alert.alert(
          "Success",
          "Registration successful! Your account is under review.",
        );

        // Store pending ID and credentials for auto-login if available
        const id = res.user?._id || res.user?.id;
        if (id) {
          await AsyncStorage.setItem("pendingUserId", String(id));
          await AsyncStorage.setItem(
            "pendingUserCreds",
            JSON.stringify({ email: form.email, password: form.password }),
          );
        }

        // Redirect
        setTimeout(() => router.replace("/MedicalOwner/MedicalMiddle"), 2000);
      } else {
        throw new Error(res.message || "Signup failed");
      }
    } catch (err) {
      const msg = String(err.message || "");
      const lower = msg.toLowerCase();
      const next = {};
      if (lower.includes("email") && (lower.includes("already") || lower.includes("registered"))) {
        next.email = "This email is already registered";
      } else if (lower.includes("license") && (lower.includes("already") || lower.includes("registered"))) {
        next.drugLicenseNo = "This drug license number is already registered";
      } else if (lower.includes("phone") || lower.includes("contact")) {
        if (lower.includes("already")) next.contactNo = "This contact number is already registered";
      }
      // Field messages from a 400 validation response, e.g. "Password must be at least 8 characters".
      const list = Array.isArray(err.body?.errors) ? err.body.errors : [];
      for (const item of list) {
        const text = typeof item === "string" ? item : item?.message;
        const key = typeof item === "object" ? item?.field : null;
        if (key && ERROR_ORDER.includes(key)) next[key] = text;
        else if (/password/i.test(text || "")) next.password = text;
        else if (/email/i.test(text || "")) next.email = text;
      }
      if (Object.keys(next).length > 0) setErrors((prev) => ({ ...prev, ...next }));
      else setSubmitError(msg || "Signup failed. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <LinearGradient colors={["#f0fdfa", "#ecfeff"]} style={styles.container}>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={styles.keyboardView}
        >
          <ScrollView
            ref={scrollRef}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Header */}
            <View style={styles.header}>
              <TouchableOpacity
                onPress={() =>
                  router.canGoBack() ? router.back() : router.replace("/")
                }
                style={styles.backBtn}
              >
                <Feather name="arrow-left" size={24} color="#0e7490" />
              </TouchableOpacity>
              <Text style={styles.title}>Create Account</Text>
              <Text style={styles.subtitle}>Register your medical store</Text>
            </View>

            {/* Form */}
            <View style={styles.formCard}>
              <InputField
                icon="home"
                label="Medical Store Name"
                value={form.medicalName}
                fieldKey="medicalName"
                error={errors.medicalName}
                onChangeText={(text) => setField("medicalName", text)}
                placeholder="Enter store name"
              />
              <InputField
                icon="user"
                label="Owner Name"
                value={form.ownerName}
                fieldKey="ownerName"
                error={errors.ownerName}
                onChangeText={(text) => setField("ownerName", text)}
                placeholder="Enter owner's name"
              />
              <InputField
                icon="map-pin"
                label="Address"
                value={form.address}
                fieldKey="address"
                error={errors.address}
                onChangeText={(text) => setField("address", text)}
                placeholder="Complete address"
              />
              <InputField
                icon="mail"
                label="Email Address"
                value={form.email}
                fieldKey="email"
                error={errors.email}
                onChangeText={(text) => setField("email", text)}
                placeholder="your@email.com"
                keyboardType="email-address"
              />
              <InputField
                icon="phone"
                label="Contact Number"
                value={form.contactNo}
                fieldKey="contactNo"
                error={errors.contactNo}
                onChangeText={(text) => setField("contactNo", text)}
                placeholder="Phone number"
                keyboardType="phone-pad"
              />
              <InputField
                icon="shield"
                label="Drug License Number"
                value={form.drugLicenseNo}
                fieldKey="drugLicenseNo"
                error={errors.drugLicenseNo}
                onChangeText={(text) => setField("drugLicenseNo", text)}
                placeholder="License number"
              />

              {/* Image Picker */}
              <View
                style={styles.imagePickerGroup}
                ref={(r) => {
                  fieldRefs.drugLicenseImage = r;
                }}
              >
                <Text style={styles.label}>Drug License Image</Text>
                <TouchableOpacity
                  style={styles.imagePicker}
                  onPress={pickImage}
                >
                  {licenseImage ? (
                    <View style={styles.previewContainer}>
                      <Image
                        source={{ uri: licenseImage.uri }}
                        style={styles.preview}
                      />
                      <View style={styles.previewOverlay}>
                        <Feather
                          name="check-circle"
                          size={24}
                          color="#10b981"
                        />
                        <Text style={styles.previewText}>License Selected</Text>
                      </View>
                    </View>
                  ) : (
                    <View style={styles.pickerPlaceholder}>
                      <Feather name="upload-cloud" size={32} color="#94a3b8" />
                      <Text style={styles.pickerText}>
                        Tap to upload license image
                      </Text>
                    </View>
                  )}
                </TouchableOpacity>
                {errors.drugLicenseImage ? (
                  <Text style={styles.fieldError}>{errors.drugLicenseImage}</Text>
                ) : null}
              </View>

              <InputField
                icon="lock"
                label="Password"
                value={form.password}
                fieldKey="password"
                error={errors.password}
                onChangeText={(text) => setField("password", text)}
                placeholder="Create password"
                secureTextEntry={!showPassword}
                showEye={showPassword}
                onToggleEye={() => setShowPassword(!showPassword)}
              />

              <LegalConsent agreed={agreed} onChange={setAgreed} />

              {submitError ? <Text style={styles.submitError}>{submitError}</Text> : null}

              {/* Submit Button */}
              <TouchableOpacity
                style={styles.submitBtn}
                onPress={handleSubmit}
                disabled={isLoading}
              >
                <LinearGradient
                  colors={["#0891b2", "#0e7490"]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.submitGradient}
                >
                  {isLoading ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={styles.submitBtnText}>Create Account</Text>
                  )}
                </LinearGradient>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => router.push("/login")}
                style={styles.loginLink}
              >
                <Text style={styles.loginLinkText}>
                  Already have an account?{" "}
                  <Text style={styles.loginLinkBold}>Sign in</Text>
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </LinearGradient>
    </SafeAreaView>
  );
}

const styles = {
  safeArea: { flex: 1, backgroundColor: "#f0fdfa" },
  container: { flex: 1 },
  keyboardView: { flex: 1 },
  scrollContent: { padding: 24, paddingBottom: 40 },
  header: { marginBottom: 32 },
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#fff",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 20,
    elevation: 2,
    shadowColor: "#000",
    shadowOpacity: 0.05,
  },
  title: { fontSize: 28, fontWeight: "800", color: "#1e293b", marginBottom: 8 },
  subtitle: { fontSize: 16, color: "#64748b" },
  formCard: {
    backgroundColor: "#fff",
    borderRadius: 32,
    padding: 24,
    elevation: 4,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 15,
  },
  inputGroup: { marginBottom: 20 },
  inputWrapperError: { borderColor: "#dc2626", backgroundColor: "#fef2f2" },
  fieldError: { color: "#dc2626", fontSize: 12, fontWeight: "700", marginTop: 6 },
  submitError: { color: "#dc2626", fontSize: 14, fontWeight: "700", textAlign: "center", marginBottom: 10 },
  labelRow: { flexDirection: "row", alignItems: "center", marginBottom: 8 },
  labelIcon: { marginRight: 8 },
  label: { fontSize: 14, fontWeight: "600", color: "#475569" },
  inputWrapper: {
    backgroundColor: "#f8fafc",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  input: {
    height: 52,
    paddingHorizontal: 16,
    fontSize: 15,
    color: "#1e293b",
  },
  eyeBtn: {
    position: "absolute",
    right: 0,
    top: 0,
    bottom: 0,
    width: 50,
    justifyContent: "center",
    alignItems: "center",
  },
  imagePickerGroup: { marginBottom: 20 },
  imagePicker: {
    marginTop: 8,
    height: 140,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: "#e2e8f0",
    borderStyle: "dashed",
    overflow: "hidden",
  },
  pickerPlaceholder: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#f8fafc",
  },
  pickerText: {
    marginTop: 8,
    fontSize: 14,
    color: "#94a3b8",
    textAlign: "center",
  },
  previewContainer: { flex: 1, position: "relative" },
  preview: { flex: 1 },
  previewOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(255, 255, 255, 0.8)",
    justifyContent: "center",
    alignItems: "center",
  },
  previewText: {
    marginTop: 8,
    fontSize: 14,
    fontWeight: "bold",
    color: "#10b981",
  },
  submitBtn: { marginTop: 10, borderRadius: 16, overflow: "hidden" },
  submitGradient: {
    height: 56,
    justifyContent: "center",
    alignItems: "center",
  },
  submitBtnText: { color: "#fff", fontSize: 16, fontWeight: "bold" },
  loginLink: { marginTop: 24, alignItems: "center" },
  loginLinkText: { fontSize: 14, color: "#64748b" },
  loginLinkBold: { color: "#0891b2", fontWeight: "bold" },
};
