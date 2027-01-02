import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { signin, saveSession } from "../services/authService";
import {
  AuthLink, Field, FormError, Spread, SubmitButton, useShowPassword,
} from "../components/auth/AuthParts";
import VerifyAccountDialog from "../components/auth/VerifyAccountDialog";
import VerifyEmailForm from "../components/auth/VerifyEmailForm";

function SignIn() {
  const [formData, setFormData] = useState({
    email: "",
    password: "",
  });
  const [passwordType, showToggle] = useShowPassword();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [showVerifyDialog, setShowVerifyDialog] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const navigate = useNavigate();

  const { email, password } = formData;

  const handleChange = (e) => {
    setFormData((prevState) => ({
      ...prevState,
      [e.target.name]: e.target.value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setError("");
    try {
      const data = await signin(email, password);

      if (!data || !data.jwt_token) {
        setError("Failed to sign in: Invalid response from server");
        return;
      }

      saveSession(data);

      navigate("/home");
    } catch (err) {
      if (err.code === "email_not_verified") {
        setShowVerifyDialog(true);
        return;
      }
      console.error("Error during sign-in:", err);
      setError(err.message || "Signin failed");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Spread
      number={1}
      title={isVerifying ? "Check your email" : "Welcome back"}
      intro={isVerifying ? "One last step and you're in." : "Pick up where you left off."}
    >
      <VerifyAccountDialog
        open={showVerifyDialog}
        onOpenChange={setShowVerifyDialog}
        email={email}
        password={password}
        onCodeSent={() => setIsVerifying(true)}
      />

      {isVerifying ? (
        <VerifyEmailForm
          email={email}
          password={password}
          onSignInFailed={() => {
            setIsVerifying(false);
            setError("Your email is verified. Please sign in.");
          }}
        />
      ) : (
        <form className="space-y-7" onSubmit={handleSubmit}>
          <Field
            id="email"
            name="email"
            type="email"
            label="Email"
            autoComplete="username"
            placeholder="you@school.edu"
            value={email}
            onChange={handleChange}
            required
          />
          <Field
            id="password"
            name="password"
            type={passwordType}
            label="Password"
            action={showToggle}
            autoComplete="current-password"
            value={password}
            onChange={handleChange}
            required
          />
          <FormError>{error}</FormError>
          <SubmitButton busy={isLoading} busyText="Logging in...">
            Log in
          </SubmitButton>
          <div className="space-y-3 text-center text-sm text-gray-700">
            <p>
              New here? <AuthLink to="/signup">Create an account</AuthLink>
            </p>
            <p>
              <AuthLink to="/forgot-password">Forgot your password?</AuthLink>
            </p>
          </div>
        </form>
      )}
    </Spread>
  );
}

export default SignIn;
