import React, { useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { signup, saveSession } from "../services/authService";
import {
  AuthLink, ButtonLink, Field, FormError, looksLikeEmail, Spread, SubmitButton, useShowPassword,
} from "../components/auth/AuthParts";
import VerifyAccountDialog from "../components/auth/VerifyAccountDialog";
import VerifyEmailForm from "../components/auth/VerifyEmailForm";
import zxcvbn from "zxcvbn";

const PAGE = {
  1: { title: "Create your account", intro: "Start a fresh page with your classmates." },
  2: { title: "Check your email", intro: "One last step and you're in." },
  3: { title: "You're all set", intro: "Your account is created and your email is verified." },
};
const STRENGTH = ["Very weak", "Weak", "Fair", "Strong", "Very strong"];

function SignUp() {
  const [passwordType, showToggle] = useShowPassword();
  const [step, setStep] = useState(1);

  // State variables for form inputs
  const [username, setUsername] = useState("");
  const location = useLocation();
  const navigate = useNavigate();
  const [email, setEmail] = useState(location.state?.email || "");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showVerifyDialog, setShowVerifyDialog] = useState(false);
  const [passwordStrength, setPasswordStrength] = useState(0);

  // Error handling
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    setError("");
  }, [step, username, email, password, confirmPassword]);

  useEffect(() => {
    setPasswordStrength(zxcvbn(password).score);
  }, [password]);

  const done = {
    username: /^[a-zA-Z0-9_]{3,20}$/.test(username), // the server's rule
    email: looksLikeEmail(email),
    password: passwordStrength >= 3,
    confirm: passwordStrength >= 3 && confirmPassword === password,
  };

  // Handle submit
  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);

    setError("");

    // Validate password
    if (password !== confirmPassword) {
      setError("Passwords do not match");
      setIsLoading(false);
      return;
    }

    if (passwordStrength < 3) {
      setError("Password is not strong enough");
      setIsLoading(false);
      return;
    }

    // User data
    const userData = {
      username,
      email,
      password,
    };

    try {
      // Call the signup API
      const data = await signup(userData);
      if (data?.jwt_token) {
        // They already had a verified account with this password. PrivateRoute
        // sends them to profile setup first if that isn't finished.
        saveSession(data);
        navigate("/home", { replace: true });
        return;
      }
      setStep(2);
    } catch (err) {
      if (err.code === "email_not_verified") {
        setShowVerifyDialog(true);
      } else {
        setError(err.message || "Signup failed");
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Spread number={3} {...PAGE[step]}>
      <VerifyAccountDialog
        open={showVerifyDialog}
        onOpenChange={setShowVerifyDialog}
        email={email}
        password={password}
        onCodeSent={() => setStep(2)}
      />

      {step === 1 && (
        <form className="space-y-6" onSubmit={handleSubmit}>
          <Field
            id="username"
            name="username"
            type="text"
            label="Username"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            done={done.username}
            hint={username && !done.username ? "3 to 20 letters, numbers or underscores" : ""}
            required
          />
          <Field
            id="email-address"
            name="email"
            type="email"
            label="Email"
            autoComplete="username"
            placeholder="you@school.edu"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            done={done.email}
            required
          />
          <Field
            id="password"
            name="password"
            type={passwordType}
            label="Password"
            action={showToggle}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            done={done.password}
            hint={
              password &&
              `${STRENGTH[passwordStrength]}${done.password ? "" : ". A few random words together work well."}`
            }
            required
          />
          <Field
            id="confirm-password"
            name="confirm-password"
            type={passwordType}
            label="Confirm password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            done={done.confirm}
            hint={confirmPassword && !password.startsWith(confirmPassword) ? "Doesn't match yet" : ""}
            required
          />
          <FormError>{error}</FormError>
          <SubmitButton busy={isLoading} busyText="Creating account...">
            Create account
          </SubmitButton>
          <p className="text-center text-sm text-gray-700">
            Already have an account? <AuthLink to="/signin">Log in</AuthLink>
          </p>
        </form>
      )}

      {step === 2 && (
        <VerifyEmailForm
          email={email}
          password={password}
          onSignInFailed={() => setStep(3)}
        />
      )}

      {step === 3 && <ButtonLink to="/signin">Go to log in</ButtonLink>}
    </Spread>
  );
}

export default SignUp;
