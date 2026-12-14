import { useState, type FormEvent } from "react";
import { ShieldCheck } from "lucide-react";
import { useSignIn } from "@clerk/clerk-react";
import { API_URL, api } from "../api";
import { isClerkEnabled, useFarmerAuth } from "./authContext";
import { useLanguage, type LanguageCode } from "../i18n";
import {
  AuthCardTopbar,
  AuthDivider,
  AuthErrorBanner,
  AuthFooterSwitch,
  AuthSelectField,
  GoogleAuthButton,
  PhoneInputField,
  PinInputField,
  RegistrationStepBar,
} from "./AuthFormFields";

function ClerkGoogleAction({
  label,
  onError,
}: {
  label: string;
  onError: (msg: string) => void;
}) {
  const { isLoaded, signIn } = useSignIn();
  const [busy, setBusy] = useState(false);

  const handleClick = async () => {
    if (!isLoaded || !signIn) return;
    setBusy(true);
    try {
      await signIn.authenticateWithRedirect({
        strategy: "oauth_google",
        redirectUrl: `${window.location.origin}/#/sso-callback`,
        redirectUrlComplete: `${window.location.origin}/#/dashboard`,
      });
    } catch (err: any) {
      setBusy(false);
      onError(err?.errors?.[0]?.message || err?.message || "Google sign-in failed.");
    }
  };

  return <GoogleAuthButton label={busy ? "Connecting to Google..." : label} disabled={busy || !isLoaded} onClick={() => void handleClick()} />;
}

function GoogleLoginAction({
  label,
  onError,
}: {
  label: string;
  onError: (msg: string) => void;
}) {
  const [busy, setBusy] = useState(false);

  if (isClerkEnabled) {
    return <ClerkGoogleAction label={label} onError={onError} />;
  }

  const handleDirectGoogle = async () => {
    setBusy(true);
    try {
      const status = await api.auth.googleStatus();
      if (!status.configured) {
        onError("Google Sign-In is not configured on the backend yet (set GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET or Clerk keys).");
        setBusy(false);
        return;
      }
      const redirect = encodeURIComponent(window.location.origin);
      window.location.href = `${API_URL}/auth/google?redirect=${redirect}`;
    } catch {
      onError("Unable to reach authentication server for Google Sign-In.");
      setBusy(false);
    }
  };

  return <GoogleAuthButton label={busy ? "Connecting to Google..." : label} disabled={busy} onClick={() => void handleDirectGoogle()} />;
}

export function LoginPage({
  onSwitchToRegister,
}: {
  onSwitchToRegister: () => void;
}) {
  const { login, farmer } = useFarmerAuth();
  const { language, setLanguage } = useLanguage();

  const [phone, setPhone] = useState(farmer.phone || "");
  const [password, setPassword] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [loading, setLoading] = useState(false);

  const isEn = language === "en";

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    const cleanPhone = phone.replace(/\D/g, "");
    if (cleanPhone.length < 10) {
      setErrorMsg(
        isEn
          ? "Please enter a valid 10-digit mobile number."
          : "कृपया मान्य 10-अंकों का मोबाइल नंबर दर्ज करें।"
      );
      return;
    }

    if (!/^\d{4,8}$/.test(password)) {
      setErrorMsg(
        isEn ? "PIN must be 4 to 8 digits." : "पिन 4 से 8 अंकों का होना चाहिए।"
      );
      return;
    }

    setLoading(true);
    const res = await login(cleanPhone, password);
    setLoading(false);
    if (!res.ok) {
      setErrorMsg(
        res.error ||
          (isEn
            ? "Invalid mobile number or PIN."
            : "अमान्य मोबाइल नंबर या पिन। कृपया पुनः प्रयास करें।")
      );
    }
  };

  return (
    <div className="auth-fullpage-container">
      <div className="auth-card-wrapper">
        <AuthCardTopbar
          tagline="Smart Agricultural Intelligence"
          language={language}
          onLanguageChange={setLanguage}
        />

        <div className="auth-hero-header">
          <h2>{isEn ? "Farmer Sign In" : "किसान लॉगिन"}</h2>
        </div>

        <AuthErrorBanner message={errorMsg} />

        <form onSubmit={handleSubmit} className="form-grid auth-form">
          <PhoneInputField
            label={isEn ? "Mobile Number" : "मोबाइल नंबर"}
            value={phone}
            onChange={setPhone}
          />

          <PinInputField
            label={isEn ? "PIN" : "पिन"}
            value={password}
            onChange={setPassword}
            hint={isEn ? "4 to 8 digits" : "4 से 8 अंक"}
            autoComplete="current-password"
          />

          <button
            type="submit"
            className="primary-button full-button"
            disabled={loading}
            style={{ marginTop: "6px", height: "44px", fontSize: "14.5px" }}
          >
            {loading
              ? isEn
                ? "Signing In..."
                : "लॉगिन हो रहा है..."
              : isEn
              ? "Sign In with Mobile →"
              : "मोबाइल से लॉगिन करें →"}
          </button>
        </form>

        <AuthDivider label={isEn ? "or" : "या"} />

        <GoogleLoginAction
          label={isEn ? "Continue with Google" : "Google से जारी रखें"}
          onError={setErrorMsg}
        />

        <AuthFooterSwitch
          prompt={isEn ? "New farmer on this device?" : "नया किसान खाता बनाना चाहते हैं?"}
          actionLabel={isEn ? "Create an account →" : "नया खाता बनाएं →"}
          onAction={onSwitchToRegister}
          marginTop="20px"
          linkStyle={{ fontWeight: "700", color: "#16a34a" }}
        />

        <div
          style={{
            marginTop: "16px",
            textAlign: "center",
            fontSize: "11px",
            color: "#94a3b8",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "5px",
          }}
        >
          <ShieldCheck size={13} />
          <span>
            {isEn
              ? "Secure farmer portal. All farm records and recommendations are private to your account."
              : "सुरक्षित किसान पोर्टल। सभी खेत रिकॉर्ड और सिफारिशें आपके खाते के लिए सुरक्षित हैं।"}
          </span>
        </div>
      </div>
    </div>
  );
}

export function RegisterPage({
  onSwitchToLogin,
}: {
  onSwitchToLogin: () => void;
}) {
  const { farmer, register, updateProfile, completeOnboarding, onboardingPending } = useFarmerAuth();
  const { language, setLanguage } = useLanguage();

  const [step, setStep] = useState<1 | 2>(onboardingPending ? 2 : 1);
  const [phone, setPhone] = useState(farmer.phone || "");
  const [password, setPassword] = useState("");
  const [prefLang, setPrefLang] = useState<LanguageCode>(language);

  const [farmerName, setFarmerName] = useState("");

  const [errorMsg, setErrorMsg] = useState("");
  const [loading, setLoading] = useState(false);

  const isEn = language === "en";


  const handleStep1 = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    const cleanPhone = phone.replace(/\D/g, "");
    if (cleanPhone.length < 10) {
      setErrorMsg(
        isEn
          ? "Please enter a valid 10-digit mobile number."
          : "कृपया मान्य 10-अंकों का मोबाइल नंबर दर्ज करें।"
      );
      return;
    }

    if (!/^\d{4,8}$/.test(password)) {
      setErrorMsg(
        isEn
          ? "PIN must be 4 to 8 digits."
          : "पिन 4 से 8 अंकों का होना चाहिए।"
      );
      return;
    }

    setLoading(true);
    const res = await register(
      { phone: cleanPhone, pin: password, preferredLanguage: prefLang },
      { keepOnboardingOpen: true },
    );
    setLoading(false);

    if (!res.ok) {
      setErrorMsg(
        res.error ||
          (isEn
            ? "Could not register mobile number. Please sign in if already registered."
            : "मोबाइल नंबर पंजीकृत नहीं हो सका। यदि खाता पहले से है तो लॉगिन करें।"),
      );
      return;
    }

    setStep(2);
  };

  const handleCompleteRegistration = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    const cleanName = farmerName.trim();
    if (!cleanName) {
      setErrorMsg(isEn ? "Please enter your full name." : "कृपया अपना पूरा नाम दर्ज करें।");
      return;
    }
    setLoading(true);
    try {
      await updateProfile({
        name: cleanName,
        preferredLanguage: prefLang,
      });
      completeOnboarding?.();
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          (isEn ? "Failed to save profile. Please try again." : "प्रोफ़ाइल सहेजने में समस्या हुई।")
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-fullpage-container">
      <div
        className={`auth-card-wrapper ${step === 2 ? "auth-register-card" : ""}`}
        style={{ maxWidth: "480px" }}
      >
        <AuthCardTopbar
          tagline={
            step === 2
              ? isEn
                ? "Farmer Profile Setup"
                : "किसान प्रोफ़ाइल"
              : isEn
              ? "Farmer Registration"
              : "किसान पंजीकरण"
          }
          language={prefLang}
          onLanguageChange={(code) => {
            setPrefLang(code);
            setLanguage(code);
          }}
        />

        <RegistrationStepBar step={step} />

        <div className="auth-hero-header">
          <h2>
            {step === 1
              ? isEn
                ? "Create Farmer Account"
                : "नया किसान खाता बनाएं"
              : isEn
              ? "Complete Your Farmer Profile"
              : "अपनी किसान प्रोफ़ाइल पूरी करें"}
          </h2>
          <p>
            {step === 1
              ? isEn
                ? "Register directly with your mobile number and password or Google."
                : "अपने मोबाइल नंबर व पासवर्ड या Google से तुरंत खाता बनाएं।"
              : isEn
              ? "Your name is enough to start. You will add your farm on the dashboard."
              : "शुरू करने के लिए आपका नाम काफी है। अपना खेत डैशबोर्ड पर जोड़ेंगे।"}
          </p>
        </div>

        <AuthErrorBanner message={errorMsg} />

        {step === 1 && (
          <>
            <form onSubmit={handleStep1} className="form-grid auth-form">
              <PhoneInputField
                label={isEn ? "Mobile Number" : "मोबाइल नंबर"}
                value={phone}
                onChange={setPhone}
                autoFocus
              />

              <PinInputField
                label={isEn ? "Create PIN" : "पिन बनाएं"}
                value={password}
                onChange={setPassword}
                hint={isEn ? "4 to 8 digits" : "4 से 8 अंक"}
                autoComplete="new-password"
              />

              <button
                type="submit"
                className="primary-button full-button"
                disabled={loading}
                style={{ marginTop: "8px", height: "44px", fontSize: "14.5px" }}
              >
                {loading
                  ? isEn
                    ? "Verifying & Creating Account..."
                    : "खाता बनाया जा रहा है..."
                  : isEn
                  ? "Continue →"
                  : "आगे बढ़ें →"}
              </button>
            </form>

            <AuthDivider label={isEn ? "or" : "या"} />

            <GoogleLoginAction
              label={isEn ? "Continue with Google" : "Google से जारी रखें"}
              onError={setErrorMsg}
            />
          </>
        )}

        {step === 2 && (
          <form onSubmit={handleCompleteRegistration} className="form-grid auth-form">
            <label>
              <span>{isEn ? "Farmer Full Name" : "किसान का पूरा नाम"} *</span>
              <input
                type="text"
                required
                autoFocus
                value={farmerName}
                onChange={(e) => setFarmerName(e.target.value)}
                placeholder={isEn ? "e.g. Ramesh Kumar" : "जैसे: रामेश्वर सिंह"}
                className="auth-input"
              />
            </label>

            <p style={{ margin: 0, fontSize: "12.5px", lineHeight: 1.5, color: "var(--color-text-muted)" }}>
              {isEn
                ? "You will add your farm land and its exact location on the next screen, on your dashboard."
                : "आपकी खेत भूमि और उसका सही स्थान अगले पृष्ठ पर, आपके डैशबोर्ड पर जोड़ा जाएगा।"}
            </p>

            <button
              type="submit"
              className="primary-button full-button"
              disabled={loading}
              style={{ marginTop: "14px", height: "46px", fontSize: "15px", fontWeight: "700" }}
            >
              {loading
                ? isEn
                  ? "Saving Profile..."
                  : "सुरक्षित किया जा रहा है..."
                : isEn
                ? "Complete Setup & Open Dashboard \u2192"
                : "\u092a\u094d\u0930\u094b\u092b\u093e\u0907\u0932 \u092a\u0942\u0930\u094d\u0923 \u0915\u0930\u0947\u0902 \u0935 \u0936\u0941\u0930\u0942 \u0915\u0930\u0947\u0902 \u2192"}
            </button>

            <div style={{ textAlign: "center", marginTop: "10px" }}>
              <button
                type="button"
                onClick={() => completeOnboarding?.()}
                disabled={loading}
                style={{
                  background: "none",
                  border: "none",
                  color: "#6b7280",
                  fontSize: "12.5px",
                  cursor: "pointer",
                  textDecoration: "underline",
                }}
              >
                {isEn ? "Skip for now \u2192" : "\u092c\u093e\u0926 \u092e\u0947\u0902 \u092d\u0930\u0947\u0902 (Skip) \u2192"}
              </button>
            </div>
          </form>
        )}

        <AuthFooterSwitch
          prompt={isEn ? "Already have an account?" : "पहले से खाता बना हुआ है?"}
          actionLabel={isEn ? "Sign In Here →" : "लॉगिन करें →"}
          onAction={onSwitchToLogin}
          marginTop="16px"
          linkStyle={{ fontWeight: "700", color: "#15803d", position: "relative", zIndex: 2 }}
        />
      </div>
    </div>
  );
}
